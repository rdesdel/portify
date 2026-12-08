package com.benrau.portify;

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.webkit.PermissionRequest;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;

public class MainActivity extends BridgeActivity {
    private static final int CAMERA_PERMISSION_REQUEST_CODE = 101;
    private PermissionRequest pendingPermissionRequest = null;

    // Network error codes that mean the device is offline
    private static final int[] OFFLINE_ERROR_CODES = {
        WebViewClient.ERROR_HOST_LOOKUP,   // -2: DNS failure
        WebViewClient.ERROR_CONNECT,       // -6: connection refused
        WebViewClient.ERROR_TIMEOUT,       // -8: request timed out
        WebViewClient.ERROR_IO,            // -7: I/O error
        WebViewClient.ERROR_UNKNOWN        // -1: catch-all
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestNativeCameraPermission();
    }

    private void requestNativeCameraPermission() {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
                != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(
                this,
                new String[]{Manifest.permission.CAMERA},
                CAMERA_PERMISSION_REQUEST_CODE
            );
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == CAMERA_PERMISSION_REQUEST_CODE) {
            if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                if (pendingPermissionRequest != null) {
                    runOnUiThread(() -> {
                        try {
                            pendingPermissionRequest.grant(pendingPermissionRequest.getResources());
                        } catch (Exception ignored) {}
                        pendingPermissionRequest = null;
                    });
                }
            } else {
                pendingPermissionRequest = null;
            }
        }
    }

    @Override
    public void onStart() {
        super.onStart();
        if (this.bridge == null || this.bridge.getWebView() == null) return;

        android.webkit.WebSettings webSettings = this.bridge.getWebView().getSettings();
        webSettings.setMixedContentMode(android.webkit.WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);

        android.webkit.CookieManager cookieManager = android.webkit.CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        cookieManager.setAcceptThirdPartyCookies(this.bridge.getWebView(), true);

        // Offline fallback: Capacitor replaces WebViewClient after onStart, so we
        // hook in via a post-delayed Runnable that runs after the bridge finishes
        // its own setup. This ensures our WebViewClient wraps Capacitor's default.
        this.bridge.getWebView().post(new Runnable() {
            @Override
            public void run() {
                WebView wv = bridge.getWebView();
                if (wv == null) return;

                // Wrap whatever WebViewClient Capacitor installed
                final WebViewClient existingClient = wv.getWebViewClient();

                wv.setWebViewClient(new WebViewClient() {
                    @Override
                    public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                        if (existingClient != null) {
                            return existingClient.shouldOverrideUrlLoading(view, request);
                        }
                        return false;
                    }

                    @Override
                    public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                        if (existingClient != null) existingClient.onPageStarted(view, url, favicon);
                    }

                    @Override
                    public void onPageFinished(WebView view, String url) {
                        if (existingClient != null) existingClient.onPageFinished(view, url);
                    }

                    @Override
                    public void onReceivedError(WebView view, WebResourceRequest request,
                                                WebResourceError error) {
                        // Only handle main-frame navigations, not sub-resource errors
                        if (!request.isForMainFrame()) {
                            if (existingClient != null)
                                existingClient.onReceivedError(view, request, error);
                            return;
                        }

                        int errorCode = error.getErrorCode();
                        boolean isOfflineError = false;
                        for (int code : OFFLINE_ERROR_CODES) {
                            if (errorCode == code) { isOfflineError = true; break; }
                        }

                        if (isOfflineError) {
                            // Load bundled offline page — does NOT require network
                            view.loadUrl("file:///android_asset/public/offline.html");
                        } else {
                            if (existingClient != null)
                                existingClient.onReceivedError(view, request, error);
                        }
                    }

                    @Override
                    public void onReceivedHttpError(WebView view, WebResourceRequest request,
                                                     android.webkit.WebResourceResponse errorResponse) {
                        if (existingClient != null)
                            existingClient.onReceivedHttpError(view, request, errorResponse);
                    }
                });
            }
        });

        final BridgeWebChromeClient defaultChromeClient = new BridgeWebChromeClient(this.bridge);
        this.bridge.getWebView().setWebChromeClient(new BridgeWebChromeClient(this.bridge) {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> {
                    if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.CAMERA)
                            == PackageManager.PERMISSION_GRANTED) {
                        try {
                            request.grant(request.getResources());
                        } catch (Exception e) {
                            defaultChromeClient.onPermissionRequest(request);
                        }
                    } else {
                        pendingPermissionRequest = request;
                        ActivityCompat.requestPermissions(
                            MainActivity.this,
                            new String[]{Manifest.permission.CAMERA},
                            CAMERA_PERMISSION_REQUEST_CODE
                        );
                    }
                });
            }
        });
    }
}
