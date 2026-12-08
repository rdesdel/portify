// admin_auth.js - Protect Admin Dashboard and Handle Universal Mobile Sidebar & Secure Logout

(function () {
    // 1. Guard page access — Fast-path: trust localStorage, verify in background
    async function verifyAdminSession() {
        // FAST PATH
        if (sessionStorage.getItem("isAdminLoggedIn") === "true") return;

        // RESTORE PATH
        if (localStorage.getItem("isAdminLoggedIn") === "true") {
            sessionStorage.setItem("isAdminLoggedIn", "true");
            sessionStorage.setItem("adminUsername", localStorage.getItem("adminUsername") || "");

            // Verify Supabase session in background
            if (navigator.onLine && window.sb) {
                window.sb.auth.getSession().then(({ data: { session } }) => {
                    if (session) {
                        const meta = session.user.user_metadata || {};
                        if (meta.adminID || meta.role === 'admin') {
                            const name = meta.adminName || localStorage.getItem("adminUsername") || '';
                            if (name) { sessionStorage.setItem("adminUsername", name); localStorage.setItem("adminUsername", name); }
                        }
                    }
                }).catch(() => {});
            }
            return;
        }

        // NO SESSION
        if (!navigator.onLine) { window.location.href = "/auth/admin-login"; return; }

        try {
            if (!window.sb) throw new Error('Supabase not loaded');
            const { data: { session } } = await window.sb.auth.getSession();

            if (!session || session.user.user_metadata?.role !== 'admin') {
                window.location.href = "/auth/admin-login";
                return;
            }

            const meta = session.user.user_metadata || {};
            const name = meta.adminName || meta.adminID || '';
            sessionStorage.setItem("isAdminLoggedIn", "true");
            sessionStorage.setItem("adminUsername", name);
            localStorage.setItem("isAdminLoggedIn", "true");
            localStorage.setItem("adminUsername", name);

        } catch (err) {
            console.warn("[AdminAuth] Session check failed:", err);
            if (localStorage.getItem("isAdminLoggedIn") !== "true") {
                window.location.href = "/auth/admin-login";
            }
        }
    }

    window.getCsrfToken = function() {
        return sessionStorage.getItem("csrf_token") || '';
    };

    verifyAdminSession();

    // 2. Global Sidebar Functions (Always defined immediately on window)
    window.openSidebar = function () {
        const sidebar = document.getElementById("sidebar");
        if (sidebar) {
            sidebar.classList.add("sidebar-responsive");
        }
        let overlay = document.getElementById("sidebar-overlay");
        if (!overlay) {
            overlay = document.createElement("div");
            overlay.id = "sidebar-overlay";
            overlay.style.cssText = `
                position: fixed;
                top: 0;
                left: 0;
                width: 100vw;
                height: 100vh;
                background-color: rgba(15, 23, 42, 0.55);
                backdrop-filter: blur(3px);
                -webkit-backdrop-filter: blur(3px);
                z-index: 1090;
                cursor: pointer;
            `;
            document.body.appendChild(overlay);
            overlay.onclick = window.closeSidebar;
        }
        overlay.style.display = "block";
        document.body.style.overflow = "hidden";
    };

    window.closeSidebar = function () {
        const sidebar = document.getElementById("sidebar");
        if (sidebar) {
            sidebar.classList.remove("sidebar-responsive");
        }
        const overlay = document.getElementById("sidebar-overlay");
        if (overlay) {
            overlay.style.display = "none";
        }
        document.body.style.overflow = "";
    };

    function setupMobileSidebar() {
        const sidebar = document.getElementById("sidebar");
        if (!sidebar) return;

        // Ensure clicking the close 'X' in sidebar closes it
        const closeIcon = sidebar.querySelector(".sidebar-title span");
        if (closeIcon) {
            closeIcon.onclick = window.closeSidebar;
        }

        // Attach event listener only to explicit menu icons (.menu-icon)
        const menuIcons = document.querySelectorAll(".menu-icon");
        menuIcons.forEach(el => {
            el.addEventListener("click", function (e) {
                e.stopPropagation();
                window.openSidebar();
            });
        });
    }

    // 3. Inject Admin Header Details (Admin ID badge)
    function setupHeaderIdentity() {
        const header = document.querySelector(".header");
        if (!header) return;

        let rightContainer = header.querySelector(".header-right");
        if (!rightContainer) {
            rightContainer = document.createElement("div");
            rightContainer.className = "header-right";
            rightContainer.style.cssText = "display: flex; align-items: center; gap: 12px; margin-left: auto;";
            header.appendChild(rightContainer);
        }

        const adminUser = sessionStorage.getItem("adminUsername") || "Admin";
        let badgeEl = rightContainer.querySelector(".admin-profile-pill");
        if (!badgeEl) {
            badgeEl = document.createElement("div");
            badgeEl.className = "admin-profile-pill";
        badgeEl.style.cssText = "display: flex; align-items: center; gap: 8px; font-size: 0.88rem; color: #1E3A5F; font-weight: 500; background: #f1f5f9; padding: 6px 14px; border-radius: 20px; border: 1px solid #e2e8f0; white-space: nowrap;";
            rightContainer.appendChild(badgeEl);
        }
        badgeEl.innerHTML = `
            <span class="material-icons-outlined" style="font-size: 18px; color: #1E3A5F; flex-shrink: 0;">account_circle</span>
            <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${adminUser}</span>
        `;
    }

    // 4. Inject & Handle Mobile Bottom Navigation & Bottom Sheet Drawer
    function setupAdminMobileNav() {
        if (document.querySelector(".admin_mobile_bottom_nav")) return;

        const path = window.location.pathname.toLowerCase();
        const isDashboard = path.includes("dashboard") || path.endsWith("/admin") || path.endsWith("/admin/");
        const isCerts = path.includes("certificate");
        const isAttendance = path.includes("attendance");
        const isEvents = path.includes("event-management") || path.includes("/admin/events");
        const isOrganizers = path.includes("organizer-management") || path.includes("/admin/organizers");
        const isUsers = path.includes("user-management") || path.includes("/admin/users");
        const isSettings = path.includes("settings");

        // Bottom Navigation Bar HTML
        const bottomNav = document.createElement("nav");
        bottomNav.className = "admin_mobile_bottom_nav";
        bottomNav.setAttribute("aria-label", "Admin Mobile Navigation");
        bottomNav.innerHTML = `
            <a href="/admin/dashboard" class="admin_nav_item ${isDashboard ? 'active' : ''}">
                <span class="material-icons-outlined">space_dashboard</span>
                <span class="admin_nav_label">Dashboard</span>
            </a>
            <a href="/admin/certificates" class="admin_nav_item ${isCerts ? 'active' : ''}">
                <span class="material-icons-outlined">description</span>
                <span class="admin_nav_label">Certificates</span>
            </a>
            <a href="/admin/events" class="admin_nav_item ${isEvents ? 'active' : ''}">
                <span class="material-icons-outlined">event</span>
                <span class="admin_nav_label">Events</span>
            </a>
            <a href="/admin/attendance" class="admin_nav_item ${isAttendance ? 'active' : ''}">
                <span class="material-icons-outlined">fact_check</span>
                <span class="admin_nav_label">Attendance</span>
            </a>
            <button type="button" class="admin_nav_item ${(isUsers || isOrganizers || isSettings) ? 'active' : ''}" id="adminMobileMoreBtn" aria-label="More Options">
                <span class="material-icons-outlined">widgets</span>
                <span class="admin_nav_label">More</span>
            </button>
        `;

        // Bottom Sheet Drawer HTML
        const backdrop = document.createElement("div");
        backdrop.className = "admin_bottom_sheet_backdrop";
        backdrop.id = "adminBottomSheetBackdrop";

        const bottomSheet = document.createElement("div");
        bottomSheet.className = "admin_bottom_sheet";
        bottomSheet.id = "adminBottomSheet";
        bottomSheet.innerHTML = `
            <div class="admin_sheet_handle_bar" id="adminSheetHandleBar">
                <div class="admin_sheet_handle"></div>
            </div>
            <div class="admin_sheet_header">
                <div class="admin_sheet_title">
                    <span>PORTIFY Admin</span>
                    <span class="brand-dot">•</span>
                    <span style="font-size: 13px; font-weight: 400; color: #94a3b8;">Controls</span>
                </div>
                <button type="button" class="admin_sheet_close" id="adminSheetCloseBtn" aria-label="Close Drawer">
                    <span class="material-icons-outlined" style="font-size: 18px;">close</span>
                </button>
            </div>
            <ul class="admin_sheet_menu">
                <li class="admin_sheet_item">
                    <a href="/admin/organizers" class="admin_sheet_link ${isOrganizers ? 'active' : ''}">
                        <span class="material-icons-outlined">badge</span>
                        <div class="admin_sheet_link_text">
                            <span>Organizer Management</span>
                            <span class="admin_sheet_link_desc">Create & manage event organizers</span>
                        </div>
                        <span class="material-icons-outlined sheet_chevron">chevron_right</span>
                    </a>
                </li>
                <li class="admin_sheet_item">
                    <a href="/admin/users" class="admin_sheet_link ${isUsers ? 'active' : ''}">
                        <span class="material-icons-outlined">people</span>
                        <div class="admin_sheet_link_text">
                            <span>User Management</span>
                            <span class="admin_sheet_link_desc">Student accounts & credentials</span>
                        </div>
                        <span class="material-icons-outlined sheet_chevron">chevron_right</span>
                    </a>
                </li>
                <li class="admin_sheet_item">
                    <a href="/admin/settings" class="admin_sheet_link ${isSettings ? 'active' : ''}">
                        <span class="material-icons-outlined">settings</span>
                        <div class="admin_sheet_link_text">
                            <span>Account Settings</span>
                            <span class="admin_sheet_link_desc">Credentials & admin security</span>
                        </div>
                        <span class="material-icons-outlined sheet_chevron">chevron_right</span>
                    </a>
                </li>
                <li class="admin_sheet_item">
                    <button type="button" class="admin_sheet_link logout-item" id="adminSheetLogoutBtn">
                        <span class="material-icons-outlined">logout</span>
                        <div class="admin_sheet_link_text">
                            <span>Sign Out</span>
                            <span class="admin_sheet_link_desc" style="color: #fca5a5;">End administrative session</span>
                        </div>
                    </button>
                </li>
            </ul>
        `;

        document.body.appendChild(bottomNav);

        // Subtle native haptic feedback on tab click
        bottomNav.addEventListener('click', function(e) {
            var btn = e.target.closest('a, button');
            if (btn && window.navigator && window.navigator.vibrate) {
                try { window.navigator.vibrate(8); } catch(err) {}
            }
        });
        document.body.appendChild(backdrop);
        document.body.appendChild(bottomSheet);

        // Drawer Toggle Handlers
        const moreBtn = document.getElementById("adminMobileMoreBtn");
        const closeBtn = document.getElementById("adminSheetCloseBtn");
        const handleBar = document.getElementById("adminSheetHandleBar");

        function openDrawer() {
            if (typeof window.closeScannerModal === 'function') {
                window.closeScannerModal();
            }
            backdrop.classList.add("open");
            bottomSheet.classList.add("open");
            document.body.style.overflow = "hidden";
        }

        function closeDrawer() {
            backdrop.classList.remove("open");
            bottomSheet.classList.remove("open");
            document.body.style.overflow = "";
        }

        if (moreBtn) moreBtn.addEventListener("click", openDrawer);
        if (closeBtn) closeBtn.addEventListener("click", closeDrawer);
        if (backdrop) backdrop.addEventListener("click", closeDrawer);
        if (handleBar) handleBar.addEventListener("click", closeDrawer);

        // Sheet Logout Handler
        const sheetLogout = document.getElementById("adminSheetLogoutBtn");
        if (sheetLogout) {
            sheetLogout.addEventListener("click", async function (e) {
                e.preventDefault();
                try {
                    sessionStorage.removeItem("isAdminLoggedIn");
                    sessionStorage.removeItem("adminUsername");
                    sessionStorage.removeItem("csrf_token");
                    localStorage.removeItem("isAdminLoggedIn");
                    localStorage.removeItem("adminUsername");
                    if (window.sb) await window.sb.auth.signOut();
                } catch (err) {
                    console.error("Logout request error:", err);
                } finally {
                    window.location.href = "/auth/admin-login";
                }
            });
        }
    }

    // 5. Session Idle Timeout & Idle Detection (25m warning, 30m auto-logout)
    const IDLE_WARN_TIME = 25 * 60 * 1000; // 25 minutes
    const IDLE_LOGOUT_TIME = 30 * 60 * 1000; // 30 minutes
    let idleWarnTimer = null;
    let idleLogoutTimer = null;
    let idleCountdownInterval = null;

    function resetIdleTimer() {
        if (idleCountdownInterval) {
            clearInterval(idleCountdownInterval);
            idleCountdownInterval = null;
        }
        hideIdleWarningModal();

        clearTimeout(idleWarnTimer);
        clearTimeout(idleLogoutTimer);

        // Only start timers if admin session is verified
        if (sessionStorage.getItem("isAdminLoggedIn") === "true" || localStorage.getItem("isAdminLoggedIn") === "true") {
            idleWarnTimer = setTimeout(showIdleWarningModal, IDLE_WARN_TIME);
            idleLogoutTimer = setTimeout(triggerIdleLogout, IDLE_LOGOUT_TIME);
        }
    }

    function createIdleModal() {
        if (document.getElementById("portifyIdleModal")) return;

        const modal = document.createElement("div");
        modal.id = "portifyIdleModal";
        modal.style.cssText = `
            display: none;
            position: fixed;
            top: 0;
            left: 0;
            width: 100vw;
            height: 100vh;
            background: rgba(15, 23, 42, 0.7);
            backdrop-filter: blur(4px);
            -webkit-backdrop-filter: blur(4px);
            z-index: 1000000;
            align-items: center;
            justify-content: center;
            font-family: 'Poppins', sans-serif;
            padding: 16px;
            box-sizing: border-box;
        `;

        modal.innerHTML = `
            <div style="
                background: #ffffff;
                border-radius: 14px;
                padding: 28px 24px;
                max-width: 420px;
                width: 100%;
                text-align: center;
                box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.25), 0 10px 10px -5px rgba(0, 0, 0, 0.1);
                animation: portifyModalPop 0.25s ease-out;
            ">
                <div style="
                    width: 56px;
                    height: 56px;
                    border-radius: 50%;
                    background: #fef3c7;
                    color: #d97706;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    margin-bottom: 16px;
                ">
                    <span class="material-icons-outlined" style="font-size: 32px;">timer</span>
                </div>
                <h3 style="margin: 0 0 8px 0; font-size: 18px; font-weight: 600; color: #111827;">Session Expiring Soon</h3>
                <p style="margin: 0 0 16px 0; font-size: 13.5px; color: #4b5563; line-height: 1.5;">
                    You have been inactive for a while. For security, your administrator session will expire in
                    <strong id="idleCountdownText" style="color: #d97706; font-size: 14px;">5:00</strong>.
                </p>
                <div style="display: flex; gap: 10px; justify-content: center;">
                    <button type="button" id="idleLogoutNowBtn" style="
                        flex: 1;
                        padding: 10px 16px;
                        border: 1px solid #d1d5db;
                        background: #ffffff;
                        color: #374151;
                        border-radius: 8px;
                        font-weight: 500;
                        font-size: 13.5px;
                        cursor: pointer;
                        min-height: 44px;
                    ">Sign Out</button>
                    <button type="button" id="idleStayLoggedInBtn" style="
                        flex: 1;
                        padding: 10px 16px;
                        border: none;
                        background: #1E3A5F;
                        color: #ffffff;
                        border-radius: 8px;
                        font-weight: 600;
                        font-size: 13.5px;
                        cursor: pointer;
                        min-height: 44px;
                    ">Stay Logged In</button>
                </div>
            </div>
            <style>
                @keyframes portifyModalPop {
                    0% { transform: scale(0.92); opacity: 0; }
                    100% { transform: scale(1); opacity: 1; }
                }
            </style>
        `;

        document.body.appendChild(modal);

        document.getElementById("idleStayLoggedInBtn").addEventListener("click", function () {
            // Ping server to keep session alive
            if (window.sb) window.sb.auth.refreshSession().catch(() => {});
            resetIdleTimer();
            if (window.showToast) {
                window.showToast("Your session has been extended.", "info", 3000);
            }
        });

        document.getElementById("idleLogoutNowBtn").addEventListener("click", function () {
            triggerIdleLogout();
        });
    }

    function showIdleWarningModal() {
        createIdleModal();
        const modal = document.getElementById("portifyIdleModal");
        if (!modal) return;
        modal.style.display = "flex";

        let remainingSec = Math.floor((IDLE_LOGOUT_TIME - IDLE_WARN_TIME) / 1000);
        const countdownEl = document.getElementById("idleCountdownText");

        if (idleCountdownInterval) clearInterval(idleCountdownInterval);
        idleCountdownInterval = setInterval(() => {
            remainingSec--;
            if (remainingSec <= 0) {
                clearInterval(idleCountdownInterval);
                idleCountdownInterval = null;
                triggerIdleLogout();
                return;
            }
            const mins = Math.floor(remainingSec / 60);
            const secs = remainingSec % 60;
            if (countdownEl) {
                countdownEl.textContent = `${mins}:${secs < 10 ? '0' : ''}${secs}`;
            }
        }, 1000);
    }

    function hideIdleWarningModal() {
        const modal = document.getElementById("portifyIdleModal");
        if (modal) {
            modal.style.display = "none";
        }
    }

    async function triggerIdleLogout() {
        clearTimeout(idleWarnTimer);
        clearTimeout(idleLogoutTimer);
        if (idleCountdownInterval) clearInterval(idleCountdownInterval);

        sessionStorage.removeItem("isAdminLoggedIn");
        sessionStorage.removeItem("adminUsername");
        localStorage.removeItem("isAdminLoggedIn");
        localStorage.removeItem("adminUsername");

        try {
            if (window.sb) await window.sb.auth.signOut();
        } catch (e) {
            console.error("Idle logout error:", e);
        } finally {
            window.location.href = "/auth/admin-login?timeout=1";
        }
    }

    function setupIdleDetection() {
        createIdleModal();
        resetIdleTimer();

        const activityEvents = ["mousedown", "mousemove", "keydown", "scroll", "touchstart", "click"];
        let throttleTimer = null;

        activityEvents.forEach(evt => {
            document.addEventListener(evt, () => {
                // Throttle listener to avoid resetting timers on every single pixel of mousemove
                if (!throttleTimer) {
                    throttleTimer = setTimeout(() => {
                        throttleTimer = null;
                        const modal = document.getElementById("portifyIdleModal");
                        // If warning modal is open, don't auto-dismiss by passive mouse movements;
                        // require explicit button click to stay logged in
                        if (!modal || modal.style.display !== "flex") {
                            resetIdleTimer();
                        }
                    }, 1000);
                }
            }, { passive: true });
        });
    }

    // 6. Attach secure logout handler to sidebar logout buttons
    function init() {
        setupMobileSidebar();
        setupHeaderIdentity();
        setupAdminMobileNav();
        setupIdleDetection();

        const logoutLinks = document.querySelectorAll('a[href*="admin-login"], a[href*="Admin-Login"]');
        logoutLinks.forEach((link) => {
            link.addEventListener("click", async function (e) {
                e.preventDefault();
                try {
                    sessionStorage.removeItem("isAdminLoggedIn");
                    sessionStorage.removeItem("adminUsername");
                    localStorage.removeItem("isAdminLoggedIn");
                    localStorage.removeItem("adminUsername");
                    if (window.sb) await window.sb.auth.signOut();
                } catch (err) {
                    console.error("Logout request error:", err);
                } finally {
                    window.location.href = "/auth/admin-login";
                }
            });
        });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }
})();

// ==================== Global Admin Uppercase Inputs Handling ====================
// Automatically transforms all text/search/url/textarea inputs to uppercase,
// strictly excluding password, email, and non-text types.
(function () {
    function shouldTransform(el) {
        if (!el || !el.tagName) return false;
        var tag = el.tagName.toUpperCase();
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') return false;
        if (el.dataset && el.dataset.noUppercase !== undefined) return false;

        var type = (el.getAttribute('type') || (tag === 'INPUT' ? 'text' : '')).toLowerCase();
        var excludedTypes = [
            'password', 'email', 'file', 'date', 'datetime-local', 'time',
            'month', 'week', 'color', 'checkbox', 'radio', 'range', 'hidden',
            'submit', 'button', 'reset', 'image'
        ];
        if (excludedTypes.indexOf(type) !== -1) return false;

        var id = (el.id || '').toLowerCase();
        var name = (el.name || '').toLowerCase();
        if (id.indexOf('email') !== -1 || name.indexOf('email') !== -1) return false;
        if (id.indexOf('pass') !== -1 || name.indexOf('pass') !== -1) return false;

        return true;
    }

    document.addEventListener('input', function (e) {
        var el = e.target;
        if (!shouldTransform(el)) return;
        var val = el.value;
        if (typeof val === 'string') {
            var upper = val.toUpperCase();
            if (val !== upper) {
                var start = el.selectionStart;
                var end = el.selectionEnd;
                el.value = upper;
                if (start !== null && end !== null && typeof el.setSelectionRange === 'function') {
                    try { el.setSelectionRange(start, end); } catch (err) {}
                }
            }
        }
    }, true);

    function injectUppercaseStyles() {
        if (document.getElementById('portify-uppercase-styles')) return;
        var style = document.createElement('style');
        style.id = 'portify-uppercase-styles';
        style.textContent = `
            input:not([type="password"]):not([type="email"]):not([type="file"]):not([type="date"]):not([type="datetime-local"]):not([type="time"]):not([type="checkbox"]):not([type="radio"]):not([type="color"]):not([type="range"]):not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]):not([type="image"]):not([id*="email" i]):not([name*="email" i]):not([id*="pass" i]):not([name*="pass" i]):not([data-no-uppercase]),
            textarea:not([id*="email" i]):not([name*="email" i]):not([id*="pass" i]):not([name*="pass" i]):not([data-no-uppercase]) {
                text-transform: uppercase;
            }
            input[type="password"],
            input[type="email"],
            input[id*="email" i],
            input[name*="email" i],
            input[id*="pass" i],
            input[name*="pass" i],
            [data-no-uppercase] {
                text-transform: none !important;
            }
        `;
        (document.head || document.documentElement).appendChild(style);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', injectUppercaseStyles);
    } else {
        injectUppercaseStyles();
    }
})();
