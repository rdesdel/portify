// cookie-banner.js — PORTIFY cookie/storage consent banner
// Injects a banner on first visit. Dismissed state stored in localStorage.

(function () {
    // Don't show on privacy/terms pages
    const path = window.location.pathname;
    if (path.includes('/privacy') || path.includes('/terms')) return;

    // Don't show if already accepted or dismissed
    if (localStorage.getItem('portify_cookie_consent')) return;

    function injectBanner() {
        const banner = document.createElement('div');
        banner.id = 'portifyCookieBanner';
        banner.setAttribute('role', 'dialog');
        banner.setAttribute('aria-label', 'Cookie and storage consent');
        banner.style.cssText = `
            position: fixed;
            bottom: 0;
            left: 0;
            right: 0;
            z-index: 999999;
            background: #1E3A5F;
            color: #f1f5f9;
            padding: 14px 20px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 16px;
            flex-wrap: wrap;
            font-family: 'Roboto', -apple-system, sans-serif;
            font-size: 13.5px;
            box-shadow: 0 -4px 16px rgba(0,0,0,0.2);
            animation: slideUp 0.3s ease-out;
        `;

        banner.innerHTML = `
            <style>
                @keyframes slideUp {
                    from { transform: translateY(100%); opacity: 0; }
                    to   { transform: translateY(0);    opacity: 1; }
                }
                #portifyCookieBanner a { color: #93c5fd; text-decoration: underline; }
                #portifyCookieAccept {
                    background: #6366f1;
                    color: #fff;
                    border: none;
                    border-radius: 6px;
                    padding: 8px 20px;
                    font-size: 13px;
                    font-weight: 600;
                    cursor: pointer;
                    white-space: nowrap;
                    min-height: 36px;
                }
                #portifyCookieAccept:hover { background: #4f46e5; }
                #portifyCookieDismiss {
                    background: none;
                    color: #94a3b8;
                    border: none;
                    font-size: 13px;
                    cursor: pointer;
                    padding: 8px 12px;
                    white-space: nowrap;
                }
            </style>
            <span>
                🍪 PORTIFY uses <strong>localStorage</strong> and <strong>IndexedDB</strong> to store your session and cache data for offline use.
                No third-party tracking cookies are used.
                <a href="/privacy" target="_blank">Privacy Policy</a>
            </span>
            <div style="display:flex;gap:8px;align-items:center;flex-shrink:0;">
                <button id="portifyCookieDismiss" aria-label="Dismiss">Dismiss</button>
                <button id="portifyCookieAccept" aria-label="Accept">Got it</button>
            </div>
        `;

        document.body.appendChild(banner);

        function dismiss() {
            localStorage.setItem('portify_cookie_consent', 'accepted');
            banner.style.animation = 'none';
            banner.style.transform = 'translateY(100%)';
            banner.style.transition = 'transform 0.3s ease-in';
            setTimeout(() => banner.remove(), 300);
        }

        document.getElementById('portifyCookieAccept').addEventListener('click', dismiss);
        document.getElementById('portifyCookieDismiss').addEventListener('click', dismiss);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', injectBanner);
    } else {
        injectBanner();
    }
})();
