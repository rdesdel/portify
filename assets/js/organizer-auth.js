/**
 * Portify — Organizer Authentication, Session Guard, Mobile Bottom Nav & Bottom Sheet
 * Mirrors the admin-auth.js pattern for the organizer portal.
 */
(function() {
    const apiBase = window.PORTIFY_API_BASE || '';

    // ============================
    // 1. SESSION VERIFICATION
    // ============================
    async function checkOrganizerSession() {
        // FAST PATH: sessionStorage already set this session
        if (sessionStorage.getItem('isOrganizerLoggedIn') === 'true') return;

        // RESTORE PATH: localStorage has flag — restore immediately
        if (localStorage.getItem('isOrganizerLoggedIn') === 'true') {
            sessionStorage.setItem('isOrganizerLoggedIn', 'true');
            sessionStorage.setItem('organizerID',   localStorage.getItem('organizerID') || '');
            sessionStorage.setItem('organizerName', localStorage.getItem('organizerName') || '');
            sessionStorage.setItem('organization',  localStorage.getItem('organization') || '');

            // Verify Supabase session in background
            if (navigator.onLine && window.sb) {
                window.sb.auth.getSession().then(({ data: { session } }) => {
                    if (session) {
                        const meta = session.user.user_metadata || {};
                        if (meta.organizerName) { sessionStorage.setItem('organizerName', meta.organizerName); localStorage.setItem('organizerName', meta.organizerName); }
                        if (meta.organization)  { sessionStorage.setItem('organization', meta.organization);   localStorage.setItem('organization', meta.organization); }
                    }
                }).catch(() => {});
            }
            return;
        }

        // NO SESSION — check Supabase
        if (!navigator.onLine) { redirectToLogin(); return; }

        try {
            if (!window.sb) throw new Error('Supabase not loaded');
            const { data: { session } } = await window.sb.auth.getSession();

            if (!session || session.user.user_metadata?.role !== 'organizer') {
                redirectToLogin();
                return;
            }

            const meta = session.user.user_metadata || {};
            sessionStorage.setItem('isOrganizerLoggedIn', 'true');
            sessionStorage.setItem('organizerID',   meta.organizerID   || '');
            sessionStorage.setItem('organizerName', meta.organizerName || '');
            sessionStorage.setItem('organization',  meta.organization  || '');
            localStorage.setItem('isOrganizerLoggedIn', 'true');
            localStorage.setItem('organizerID',   meta.organizerID   || '');
            localStorage.setItem('organizerName', meta.organizerName || '');
            localStorage.setItem('organization',  meta.organization  || '');

        } catch (e) {
            console.warn('[OrgAuth] Session check failed:', e);
            if (localStorage.getItem('isOrganizerLoggedIn') !== 'true') redirectToLogin();
        }
    }

    function redirectToLogin() {
        // Only clear localStorage flags if truly logging out
        // Do NOT clear here — PHP session expiry should not wipe the local flag
        // The login page will clear on explicit logout
        sessionStorage.removeItem('isOrganizerLoggedIn');
        window.location.href = `${apiBase}/auth/organizer-login`;
    }

    checkOrganizerSession();

    // ============================
    // 2. GLOBAL SIDEBAR FUNCTIONS
    // ============================
    window.openSidebar = function() {
        const sidebar = document.getElementById('sidebar');
        if (sidebar) sidebar.classList.add('sidebar-responsive');

        let overlay = document.getElementById('sidebar-overlay');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.id = 'sidebar-overlay';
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
        overlay.style.display = 'block';
        document.body.style.overflow = 'hidden';
    };

    window.closeSidebar = function() {
        const sidebar = document.getElementById('sidebar');
        if (sidebar) sidebar.classList.remove('sidebar-responsive');
        const overlay = document.getElementById('sidebar-overlay');
        if (overlay) overlay.style.display = 'none';
        document.body.style.overflow = '';
    };

    function setupMobileSidebar() {
        const sidebar = document.getElementById('sidebar');
        if (!sidebar) return;
        const closeIcon = sidebar.querySelector('.sidebar-title span');
        if (closeIcon) closeIcon.onclick = window.closeSidebar;
    }

    // ============================
    // 3. HEADER IDENTITY BADGE
    // ============================
    function setupHeaderIdentity() {
        const header = document.querySelector('.header');
        if (!header) return;

        let rightContainer = header.querySelector('.header-right');
        if (!rightContainer) {
            rightContainer = document.createElement('div');
            rightContainer.className = 'header-right';
            rightContainer.style.cssText = 'display: flex; align-items: center; gap: 12px; margin-left: auto;';
            header.appendChild(rightContainer);
        }

        const orgName = sessionStorage.getItem('organizerName') || 'Organizer';
        const orgOrg = sessionStorage.getItem('organization') || '';

        rightContainer.innerHTML = `
            <div class="organizer-header-badge" title="${orgName}${orgOrg ? ' · ' + orgOrg : ''}" style="display: flex; align-items: center; gap: 6px; font-size: 0.82rem; color: #1E3A5F; font-weight: 500; background: #f1f5f9; padding: 5px 10px; border-radius: 20px; border: 1px solid #e2e8f0; max-width: 100%; overflow: hidden; min-width: 0;">
                <span class="material-icons-outlined" style="font-size: 16px; color: #1E3A5F; flex-shrink: 0;">account_circle</span>
                <span class="badge-text" style="display: block; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; min-width: 0;">
                    <span class="badge-org-name" style="font-weight: 600;">${orgName}</span>${orgOrg ? `<span class="badge-org-unit" style="color: #64748b;"> · ${orgOrg}</span>` : ''}
                </span>
            </div>
        `;
    }

    // ============================
    // 4. GLOBAL LOGOUT HANDLER
    // ============================

    // CSRF token helper — used by all organizer POST fetch calls
    window.getOrganizerCsrfToken = function() {
        return window.PORTIFY_CSRF_TOKEN || sessionStorage.getItem('csrf_token') || '';
    };

    window.logoutOrganizer = async function() {
        try {
            if (window.sb) await window.sb.auth.signOut();
        } catch (e) {
            console.error('Logout request failed', e);
        } finally {
            sessionStorage.clear();
            localStorage.removeItem('isOrganizerLoggedIn');
            localStorage.removeItem('organizerID');
            localStorage.removeItem('organizerName');
            localStorage.removeItem('organization');
            window.location.href = `${apiBase}/auth/organizer-login`;
        }
    };

    // ============================
    // 5. MOBILE BOTTOM NAV + BOTTOM SHEET
    // ============================
    function setupOrganizerMobileNav() {
        if (document.querySelector('.admin_mobile_bottom_nav')) return;

        const path = window.location.pathname.toLowerCase();
        const isDashboard = path.includes('dashboard');
        const isEvents = path.includes('events') || path.includes('my-events');
        const isAttendance = path.includes('attendance');
        const isSettings = path.includes('settings');

        // Bottom Navigation Bar
        const bottomNav = document.createElement('nav');
        bottomNav.className = 'admin_mobile_bottom_nav organizer_mobile_bottom_nav';
        bottomNav.setAttribute('aria-label', 'Organizer Mobile Navigation');
        bottomNav.innerHTML = `
            <a href="${apiBase}/organizer/dashboard" class="admin_nav_item ${isDashboard ? 'active' : ''}">
                <span class="material-icons-outlined">space_dashboard</span>
                <span class="admin_nav_label">Dashboard</span>
            </a>
            <a href="${apiBase}/organizer/events" class="admin_nav_item ${isEvents ? 'active' : ''}">
                <span class="material-icons-outlined">event</span>
                <span class="admin_nav_label">Events</span>
            </a>
            <button type="button" class="admin_nav_action_slot" id="orgMobileScanBtn" aria-label="Open Attendance Scanner">
                <div class="admin_scanner_circle">
                    <span class="material-icons-outlined">qr_code_scanner</span>
                </div>
                <span class="admin_nav_action_label">Scan</span>
            </button>
            <a href="${apiBase}/organizer/attendance" class="admin_nav_item ${isAttendance ? 'active' : ''}">
                <span class="material-icons-outlined">fact_check</span>
                <span class="admin_nav_label">Attendance</span>
            </a>
            <a href="${apiBase}/organizer/settings" class="admin_nav_item ${isSettings ? 'active' : ''}" aria-label="Account Settings">
                <span class="material-icons-outlined">account_circle</span>
                <span class="admin_nav_label">Account</span>
            </a>
        `;

        document.body.appendChild(bottomNav);

        // Subtle native haptic feedback on tab click
        bottomNav.addEventListener('click', function(e) {
            var btn = e.target.closest('a, button');
            if (btn && window.navigator && window.navigator.vibrate) {
                try { window.navigator.vibrate(8); } catch(err) {}
            }
        });

        // ---- Center Quick Action: Scanner ----
        const scanBtn = document.getElementById('orgMobileScanBtn');
        if (scanBtn) {
            scanBtn.addEventListener('click', function(e) {
                e.preventDefault();
                // If already on attendance page, trigger the scanner modal
                const pageScannerBtn = document.getElementById('openScannerBtn');
                if (pageScannerBtn) {
                    pageScannerBtn.click();
                } else {
                    window.location.href = `${apiBase}/organizer/attendance?autoScan=1`;
                }
            });
        }

        // Close scanner on nav link click
        bottomNav.querySelectorAll('a.admin_nav_item').forEach(link => {
            link.addEventListener('click', function() {
                if (typeof window.closeScannerModal === 'function') {
                    window.closeScannerModal();
                }
            });
        });
    }

    // ============================
    // 6. IDENTITY BANNER (replaces header badge)
    // ============================
    function setupIdentityBanner() {
        // Inject banner CSS once
        if (!document.getElementById('org-identity-banner-style')) {
            const style = document.createElement('style');
            style.id = 'org-identity-banner-style';
            style.textContent = `
                #org-identity-banner {
                    margin-bottom: 20px;
                    width: 100%;
                    box-sizing: border-box;
                }
                #org-identity-banner-inner {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    background: linear-gradient(135deg, #1E3A5F 0%, #2b5a8f 100%);
                    border-radius: 14px;
                    padding: 14px 18px;
                    box-shadow: 0 4px 14px rgba(30, 58, 95, 0.18);
                    position: relative;
                    overflow: hidden;
                }
                #org-identity-banner-inner::after {
                    content: '';
                    position: absolute;
                    right: -20px;
                    top: -20px;
                    width: 100px;
                    height: 100px;
                    background: rgba(255,255,255,0.06);
                    border-radius: 50%;
                }
                .oib-avatar {
                    width: 44px;
                    height: 44px;
                    background: rgba(255,255,255,0.15);
                    border-radius: 50%;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    flex-shrink: 0;
                }
                .oib-avatar .material-icons-outlined {
                    font-size: 26px;
                    color: #ffffff;
                }
                .oib-info {
                    display: flex;
                    flex-direction: column;
                    gap: 3px;
                    min-width: 0;
                    flex: 1;
                }
                .oib-name {
                    font-size: 15px;
                    font-weight: 700;
                    color: #ffffff;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .oib-org {
                    display: flex;
                    align-items: center;
                    gap: 4px;
                    font-size: 12px;
                    color: rgba(255,255,255,0.75);
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .oib-org .material-icons-outlined {
                    font-size: 13px;
                    color: rgba(255,255,255,0.6);
                }
                .oib-id {
                    font-size: 11px;
                    font-weight: 600;
                    color: rgba(255,255,255,0.5);
                    background: rgba(255,255,255,0.1);
                    padding: 3px 8px;
                    border-radius: 20px;
                    white-space: nowrap;
                    flex-shrink: 0;
                }
            `;
            document.head.appendChild(style);
        }

        // Don't inject twice
        if (document.getElementById('org-identity-banner')) return;

        const mainContainer = document.querySelector('.main-container');
        if (!mainContainer) return;

        const orgName  = sessionStorage.getItem('organizerName') || 'Organizer';
        const orgOrg   = sessionStorage.getItem('organization')  || '';
        const orgID    = sessionStorage.getItem('organizerID')   || '';

        const banner = document.createElement('div');
        banner.id = 'org-identity-banner';
        banner.innerHTML = `
            <div id="org-identity-banner-inner">
                <div class="oib-avatar">
                    <span class="material-icons-outlined">account_circle</span>
                </div>
                <div class="oib-info">
                    <span class="oib-name">${orgName}</span>
                    ${orgOrg ? `<span class="oib-org"><span class="material-icons-outlined">corporate_fare</span>${orgOrg}</span>` : ''}
                </div>
                ${orgID ? `<span class="oib-id">${orgID}</span>` : ''}
            </div>
        `;

        // Insert as the very first child of main-container
        mainContainer.insertBefore(banner, mainContainer.firstChild);
    }

    // ============================
    // 7. IDLE SESSION DETECTION
    // Warns at 25min, auto-logs out at 30min — same as admin side
    // ============================
    const IDLE_WARN_MS   = 25 * 60 * 1000;
    const IDLE_LOGOUT_MS = 30 * 60 * 1000;
    let idleWarnTimer    = null;
    let idleLogoutTimer  = null;
    let idleCountdown    = null;

    function resetOrgIdleTimer() {
        clearTimeout(idleWarnTimer);
        clearTimeout(idleLogoutTimer);
        if (idleCountdown) { clearInterval(idleCountdown); idleCountdown = null; }
        hideOrgIdleModal();
        if (sessionStorage.getItem('isOrganizerLoggedIn') === 'true' || localStorage.getItem('isOrganizerLoggedIn') === 'true') {
            idleWarnTimer   = setTimeout(showOrgIdleModal,    IDLE_WARN_MS);
            idleLogoutTimer = setTimeout(triggerOrgIdleLogout, IDLE_LOGOUT_MS);
        }
    }

    function createOrgIdleModal() {
        if (document.getElementById('portifyOrgIdleModal')) return;
        const modal = document.createElement('div');
        modal.id = 'portifyOrgIdleModal';
        modal.style.cssText = 'display:none;position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,0.7);backdrop-filter:blur(4px);align-items:center;justify-content:center;';
        modal.innerHTML = `
            <div style="background:#fff;border-radius:16px;padding:28px 24px;max-width:360px;width:90%;text-align:center;box-shadow:0 20px 40px rgba(0,0,0,0.25);">
                <div style="width:56px;height:56px;background:#fef3c7;border-radius:50%;display:flex;align-items:center;justify-content:center;margin:0 auto 14px;">
                    <span class="material-icons-outlined" style="color:#d97706;font-size:28px;">schedule</span>
                </div>
                <h3 style="margin:0 0 8px;font-size:17px;color:#1e293b;">Session Expiring Soon</h3>
                <p style="margin:0 0 16px;font-size:13.5px;color:#4b5563;line-height:1.5;">
                    You have been inactive. Your organizer session will expire in
                    <strong id="orgIdleCountdown" style="color:#d97706;">5:00</strong>.
                </p>
                <div style="display:flex;gap:10px;">
                    <button id="orgIdleLogoutBtn" style="flex:1;padding:10px;background:#f1f5f9;border:1px solid #e2e8f0;border-radius:8px;font-weight:600;font-size:13px;cursor:pointer;min-height:44px;">Sign Out</button>
                    <button id="orgIdleStayBtn" style="flex:1;padding:10px;background:#1e3a5f;color:#fff;border:none;border-radius:8px;font-weight:600;font-size:13px;cursor:pointer;min-height:44px;">Stay Logged In</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
        document.getElementById('orgIdleStayBtn').addEventListener('click', () => {
            // Keep Supabase session alive
            if (window.sb) window.sb.auth.getSession().catch(() => {});
            resetOrgIdleTimer();
            if (window.showToast) window.showToast('Session extended.', 'info', 3000);
        });
        document.getElementById('orgIdleLogoutBtn').addEventListener('click', triggerOrgIdleLogout);
    }

    function showOrgIdleModal() {
        createOrgIdleModal();
        const modal = document.getElementById('portifyOrgIdleModal');
        if (!modal) return;
        modal.style.display = 'flex';
        let remaining = Math.floor((IDLE_LOGOUT_MS - IDLE_WARN_MS) / 1000);
        const el = document.getElementById('orgIdleCountdown');
        if (idleCountdown) clearInterval(idleCountdown);
        idleCountdown = setInterval(() => {
            remaining--;
            if (el) el.textContent = `${Math.floor(remaining/60)}:${String(remaining%60).padStart(2,'0')}`;
            if (remaining <= 0) { clearInterval(idleCountdown); triggerOrgIdleLogout(); }
        }, 1000);
    }

    function hideOrgIdleModal() {
        const modal = document.getElementById('portifyOrgIdleModal');
        if (modal) modal.style.display = 'none';
    }

    async function triggerOrgIdleLogout() {
        clearTimeout(idleWarnTimer);
        clearTimeout(idleLogoutTimer);
        if (idleCountdown) clearInterval(idleCountdown);
        sessionStorage.clear();
        localStorage.removeItem('isOrganizerLoggedIn');
        localStorage.removeItem('organizerID');
        localStorage.removeItem('organizerName');
        localStorage.removeItem('organization');
        try { if (window.sb) await window.sb.auth.signOut(); } catch(e) {}
        window.location.href = `${apiBase}/auth/organizer-login?timeout=1`;
    }

    function setupOrgIdleDetection() {
        createOrgIdleModal();
        resetOrgIdleTimer();
        const events = ['mousedown', 'mousemove', 'keydown', 'scroll', 'touchstart', 'click'];
        let throttle = null;
        events.forEach(evt => {
            document.addEventListener(evt, () => {
                if (!throttle) {
                    throttle = setTimeout(() => {
                        throttle = null;
                        const modal = document.getElementById('portifyOrgIdleModal');
                        if (!modal || modal.style.display !== 'flex') resetOrgIdleTimer();
                    }, 1000);
                }
            }, { passive: true });
        });
    }

    // ============================
    // 8. INITIALIZATION
    // ============================
    function init() {
        setupMobileSidebar();
        // setupHeaderIdentity(); // header removed
        setupIdentityBanner();
        setupOrganizerMobileNav();
        setupOrgIdleDetection();

        // Attach logout to sidebar logout links
        const logoutLinks = document.querySelectorAll('a[href*="organizer-login"]');
        logoutLinks.forEach(link => {
            link.addEventListener('click', function(e) {
                e.preventDefault();
                window.logoutOrganizer();
            });
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
