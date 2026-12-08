// ScriptLanding.js - Shared Navigation, Auth State, and Animations

document.addEventListener("DOMContentLoaded", function () {
    // ==================== Modern Side Drawer Navigation ====================
    const menuBtn = document.getElementById("menu-btn");
    const navLinks = document.getElementById("nav-links");

    // Create backdrop overlay inside nav (must share stacking context with drawer)
    const navElement = document.querySelector("nav");
    let navBackdrop = document.querySelector(".nav_backdrop");
    if (!navBackdrop && navElement) {
        navBackdrop = document.createElement("div");
        navBackdrop.className = "nav_backdrop";
        navElement.appendChild(navBackdrop);
    }

    // Insert drawer header with brand & close icon inside nav_links
    if (navLinks && !navLinks.querySelector(".nav_drawer_header")) {
        const drawerHeader = document.createElement("div");
        drawerHeader.className = "nav_drawer_header";
        drawerHeader.innerHTML = `
            <span class="nav_drawer_title">PORTIFY•</span>
            <button class="nav_drawer_close" id="drawer-close-btn" aria-label="Close menu">
                <i class="ri-close-line"></i>
            </button>
        `;
        navLinks.prepend(drawerHeader);
    }

    // Decorate nav links with clean icon indicators
    if (navLinks) {
        const iconConfig = {
            home: "ri-home-4-line",
            upload: "ri-upload-cloud-2-line",
            portfolio: "ri-user-star-line",
            events: "ri-calendar-event-line",
            profile: "ri-user-settings-line"
        };

        navLinks.querySelectorAll("li:not(.mobile_auth_item) a").forEach((a) => {
            if (!a.querySelector(".nav_icon")) {
                const text = a.textContent.trim().toLowerCase();
                let iconClass = "ri-arrow-right-s-line";
                if (text.includes("home")) iconClass = iconConfig.home;
                else if (text.includes("upload")) iconClass = iconConfig.upload;
                else if (text.includes("portfolio")) iconClass = iconConfig.portfolio;
                else if (text.includes("event")) iconClass = iconConfig.events;
                else if (text.includes("profile")) iconClass = iconConfig.profile;

                const icon = document.createElement("i");
                icon.className = `${iconClass} nav_icon`;
                a.prepend(icon);
            }
        });
    }

    function openDrawer() {
        if (!navLinks) return;
        navLinks.classList.add("open");
        if (navBackdrop) navBackdrop.classList.add("active");
        document.body.style.overflow = "hidden"; // lock scroll when drawer open
    }

    function closeDrawer() {
        if (!navLinks) return;
        navLinks.classList.remove("open");
        if (navBackdrop) navBackdrop.classList.remove("active");
        document.body.style.overflow = "";
    }

    if (menuBtn) {
        menuBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            openDrawer();
        });
    }

    // Close button inside drawer
    const drawerCloseBtn = document.getElementById("drawer-close-btn");
    if (drawerCloseBtn) {
        drawerCloseBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            closeDrawer();
        });
    }

    // Click on blurred backdrop closes drawer
    if (navBackdrop) {
        navBackdrop.addEventListener("click", closeDrawer);
    }

    // Clicking a link closes drawer
    if (navLinks) {
        navLinks.querySelectorAll("a").forEach((link) => {
            link.addEventListener("click", () => {
                closeDrawer();
            });
        });
    }

    // Escape key closes drawer
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && navLinks && navLinks.classList.contains("open")) {
            closeDrawer();
        }
    });

    // ==================== Highlight Active Nav Link ====================
    const currentPath = window.location.pathname.toLowerCase();
    let hasActiveMatched = false;
    document.querySelectorAll(".nav_links a").forEach((link) => {
        link.classList.remove("active");
        const href = (link.getAttribute("href") || "").toLowerCase();
        if (
            (currentPath.includes("upload") && href.includes("upload")) ||
            (currentPath.includes("portfolio") && href.includes("portfolio")) ||
            (currentPath.includes("event") && href.includes("event")) ||
            (currentPath.includes("profile") && href.includes("profile"))
        ) {
            link.classList.add("active");
            hasActiveMatched = true;
        } else if (
            (currentPath.includes("landing") || currentPath.endsWith("/") || currentPath.endsWith("/portify") || currentPath === "/" || currentPath.endsWith("/index.html") || currentPath.endsWith("/index.php")) &&
            (href.includes("indexlanding") || href.includes("landing") || href === "/" || href === "/portify")
        ) {
            link.classList.add("active");
            hasActiveMatched = true;
        }
    });

    // Default to Home if on a landing/root variant and none matched yet
    if (!hasActiveMatched && !currentPath.includes("upload") && !currentPath.includes("portfolio") && !currentPath.includes("event") && !currentPath.includes("profile")) {
        const homeLink = document.querySelector('.nav_links a[href*="IndexLanding"], .nav_links a[href*="landing"], .nav_links li:first-child a');
        if (homeLink) {
            homeLink.classList.add("active");
        }
    }

    // ==================== Modern Mobile Bottom Navigation Bar ====================
    function setupMobileBottomNav() {
        let bottomNav = document.getElementById("mobile-bottom-nav");
        if (!bottomNav) {
            bottomNav = document.createElement("nav");
            bottomNav.className = "mobile_bottom_nav";
            bottomNav.id = "mobile-bottom-nav";
            bottomNav.setAttribute("aria-label", "Mobile Bottom Navigation");
            bottomNav.innerHTML = `
                <a href="/" class="bottom_nav_item" data-tab="home">
                    <i class="ri-home-5-line"></i>
                    <span>Home</span>
                </a>
                <a href="/events" class="bottom_nav_item" data-tab="events">
                    <i class="ri-calendar-event-line"></i>
                    <span>Events</span>
                </a>
                <a href="/upload" class="bottom_nav_action" data-tab="upload" aria-label="Upload Certificate">
                    <div class="action_circle">
                        <i class="ri-add-line"></i>
                    </div>
                    <span>Upload</span>
                </a>
                <a href="/portfolio" class="bottom_nav_item" data-tab="portfolio">
                    <i class="ri-folder-user-line"></i>
                    <span>Portfolio</span>
                </a>
                <a href="/profile" class="bottom_nav_item" data-tab="profile">
                    <i class="ri-user-3-line"></i>
                    <span>Profile</span>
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
        }

        // Highlight active tab
        const items = bottomNav.querySelectorAll(".bottom_nav_item, .bottom_nav_action");
        items.forEach(item => item.classList.remove("active"));

        if (currentPath.includes("upload")) {
            const el = bottomNav.querySelector('[data-tab="upload"]');
            if (el) el.classList.add("active");
        } else if (currentPath.includes("portfolio")) {
            const el = bottomNav.querySelector('[data-tab="portfolio"]');
            if (el) el.classList.add("active");
        } else if (currentPath.includes("event")) {
            const el = bottomNav.querySelector('[data-tab="events"]');
            if (el) el.classList.add("active");
        } else if (currentPath.includes("profile")) {
            const el = bottomNav.querySelector('[data-tab="profile"]');
            if (el) el.classList.add("active");
        } else {
            const el = bottomNav.querySelector('[data-tab="home"]');
            if (el) el.classList.add("active");
        }
    }

    setupMobileBottomNav();

    // ==================== Login State Management ====================
    function syncMobileAuth(isLoggedIn, username) {
        let mobileAuth = document.querySelector(".nav_links .mobile_auth_item");
        if (!mobileAuth) {
            mobileAuth = document.createElement("li");
            mobileAuth.className = "mobile_auth_item";
            const navLinksList = document.getElementById("nav-links");
            if (navLinksList) {
                navLinksList.appendChild(mobileAuth);
            }
        }

        if (isLoggedIn) {
            mobileAuth.innerHTML = `
                <a href="/profile" class="mobile-profile-link">
                    <i class="ri-user-3-line"></i>
                    <span>${username || 'Profile'}</span>
                </a>
            `;
        } else {
            // Determine relative login path
            const isInSubfolder = window.location.pathname.includes("/Landing_Page/") ||
                                  window.location.pathname.includes("/Upload_Page/") ||
                                  window.location.pathname.includes("/Portfolio_Page/") ||
                                  window.location.pathname.includes("/Events_Page/");
            mobileAuth.innerHTML = `
                <a href="/login" class="btn">LOGIN</a>
            `;
        }
    }

    function applyLoggedInUI(username) {
        document.body.classList.add("logged-in");

        // Hide login buttons
        document.querySelectorAll(".login-link, .login-btn").forEach((el) => {
            el.style.display = "none";
        });

        // Show user profile container
        const userProfile = document.querySelector(".user-profile");
        if (userProfile) {
            userProfile.style.display = "flex";
        }

        // Resolve robust student ID / username
        let effectiveUsername = username;
        if (!effectiveUsername) {
            effectiveUsername = sessionStorage.getItem("username") || localStorage.getItem("username") || "";
        }
        if (!effectiveUsername) {
            try {
                const rawUser = sessionStorage.getItem("userData") || localStorage.getItem("userData");
                if (rawUser) {
                    const parsed = JSON.parse(rawUser);
                    effectiveUsername = parsed.id || parsed.studentID || "";
                }
            } catch (e) {}
        }

        // Display username if available and link to profile page
        const userDisplay = document.getElementById("username-display");
        if (userDisplay && effectiveUsername) {
            userDisplay.textContent = effectiveUsername;
            const parentLink = userDisplay.closest("a");
            if (!parentLink && userDisplay.parentElement) {
                userDisplay.innerHTML = `<a href="/profile" style="color:inherit; text-decoration:none;">${effectiveUsername}</a>`;
            }
        }

        // Hide "Get Started" buttons
        document.querySelectorAll(".header_btns .btn, .showcase_btn .btn").forEach((btn) => {
            btn.style.display = "none";
        });

        // --- Mobile header: replace PORTIFY• with user's name ---
        const navLogo = document.querySelector(".nav_logo .logo");
        if (navLogo) {
            // Resolve display name: prefer full name from userData, fall back to username
            let displayName = username || 'Student';
            try {
                const raw = sessionStorage.getItem('userData');
                if (raw) {
                    const parsed = JSON.parse(raw);
                    if (parsed.name && parsed.name.trim()) displayName = parsed.name.trim();
                }
            } catch (e) {}

            // Inject a mobile-only name span alongside the logo text
            if (!document.getElementById('nav-user-name-mobile')) {
                const mobileNameEl = document.createElement('span');
                mobileNameEl.id = 'nav-user-name-mobile';
                mobileNameEl.style.cssText = `
                    display: none;
                    align-items: center;
                    gap: 6px;
                    font-size: 15px;
                    font-weight: 700;
                    color: #ffffff;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    max-width: 200px;
                `;
                mobileNameEl.innerHTML = `
                    <i class="ri-user-smile-line" style="font-size:18px; flex-shrink:0;"></i>
                    <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${displayName}</span>
                `;
                navLogo.parentElement.insertBefore(mobileNameEl, navLogo);
            } else {
                // Update if already exists
                const nameSpan = document.querySelector('#nav-user-name-mobile span:last-child');
                if (nameSpan) nameSpan.textContent = displayName;
            }

            // Inject CSS to swap logo/name on mobile
            if (!document.getElementById('nav-mobile-name-style')) {
                const style = document.createElement('style');
                style.id = 'nav-mobile-name-style';
                style.textContent = `
                    @media screen and (max-width: 900px) {
                        body.logged-in .nav_logo .logo { display: none !important; }
                        body.logged-in #nav-user-name-mobile { display: inline-flex !important; }
                    }
                    @media screen and (min-width: 901px) {
                        #nav-user-name-mobile { display: none !important; }
                        .nav_logo .logo { display: inline !important; }
                    }
                `;
                document.head.appendChild(style);
            }
        }

        // Update mobile drawer auth button
        syncMobileAuth(true, effectiveUsername || username);
    }

    function applyLoggedOutUI() {
        document.body.classList.remove("logged-in");
        const userProfile = document.querySelector(".user-profile");
        if (userProfile) userProfile.style.display = "none";
        document.querySelectorAll(".login-link, .login-btn").forEach((el) => {
            el.style.display = "";
        });
        syncMobileAuth(false);
    }

    // Immediate check from sessionStorage or localStorage for instant rendering
    const cachedLoggedIn = sessionStorage.getItem("isLoggedIn") || localStorage.getItem("isLoggedIn");
    let cachedUsername = sessionStorage.getItem("username") || localStorage.getItem("username") || "";
    if (!cachedUsername) {
        try {
            const rawUser = sessionStorage.getItem("userData") || localStorage.getItem("userData");
            if (rawUser) {
                const parsed = JSON.parse(rawUser);
                cachedUsername = parsed.id || parsed.studentID || "";
            }
        } catch (e) {}
    }

    if (cachedLoggedIn === "true") {
        applyLoggedInUI(cachedUsername);
    } else {
        syncMobileAuth(false);
    }

    // Verify session with server asynchronously (only when online)
    if (navigator.onLine && window.sb) {
        window.sb.auth.getSession()
            .then(async ({ data: { session } }) => {
                if (session) {
                    const meta = session.user.user_metadata || {};
                    let studentID = meta.studentID || sessionStorage.getItem("username") || localStorage.getItem("username") || '';

                    // If studentID is still empty, query student table or parse userData
                    if (!studentID) {
                        try {
                            const raw = sessionStorage.getItem("userData") || localStorage.getItem("userData");
                            if (raw) {
                                const parsed = JSON.parse(raw);
                                studentID = parsed.id || parsed.studentID || '';
                            }
                        } catch (e) {}
                    }

                    if (!studentID && session.user.email) {
                        try {
                            const { data: st } = await window.sb
                                .from('student')
                                .select('studentID, fName, lName')
                                .eq('email', session.user.email)
                                .maybeSingle();
                            if (st && st.studentID) {
                                studentID = st.studentID;
                                const uData = {
                                    id: st.studentID,
                                    name: `${st.fName || ''} ${st.lName || ''}`.trim()
                                };
                                sessionStorage.setItem("userData", JSON.stringify(uData));
                                localStorage.setItem("userData", JSON.stringify(uData));
                            }
                        } catch (err) {
                            console.warn("Could not query student record:", err);
                        }
                    }

                    sessionStorage.setItem("isLoggedIn", "true");
                    localStorage.setItem("isLoggedIn", "true");
                    if (studentID) {
                        sessionStorage.setItem("username", studentID);
                        localStorage.setItem("username", studentID);
                    }
                    applyLoggedInUI(studentID || cachedUsername);
                } else if (localStorage.getItem("isLoggedIn") === "true" || sessionStorage.getItem("isLoggedIn") === "true") {
                    const user = localStorage.getItem("username") || sessionStorage.getItem("username") || cachedUsername;
                    applyLoggedInUI(user);
                } else {
                    applyLoggedOutUI();
                }
            })
            .catch(() => {
                if (localStorage.getItem("isLoggedIn") === "true" || sessionStorage.getItem("isLoggedIn") === "true") {
                    applyLoggedInUI(localStorage.getItem("username") || sessionStorage.getItem("username") || cachedUsername);
                }
            });
    }

    async function handleLogout(e) {
        if (e) e.preventDefault();
        try {
            sessionStorage.removeItem("isLoggedIn");
            sessionStorage.removeItem("username");
            sessionStorage.removeItem("userData");
            sessionStorage.removeItem("portify_session_id");
            localStorage.removeItem("isLoggedIn");
            localStorage.removeItem("username");
            localStorage.removeItem("userData");
            localStorage.removeItem("portify_session_id");

            // Sign out from Supabase
            if (window.sb) await window.sb.auth.signOut();

            window.location.href = "/login";
        } catch (error) {
            console.error("Logout failed:", error);
            window.location.href = "/login";
        }
    }
    window.handlePortifyLogout = handleLogout;
    const logoutBtn = document.getElementById("logout-btn");
    if (logoutBtn) {
        logoutBtn.addEventListener("click", handleLogout);
    }

    // ==================== ScrollReveal Animations ====================
    if (typeof ScrollReveal !== "undefined") {
        try {
            const scrollRevealOption = {
                origin: "bottom",
                distance: "50px",
                duration: 1000,
            };

            ScrollReveal().reveal(".header_image img", { ...scrollRevealOption, origin: "right" });
            ScrollReveal().reveal(".header_content p", { ...scrollRevealOption, delay: 500 });
            ScrollReveal().reveal(".header_content h1", { ...scrollRevealOption, delay: 1000 });
            ScrollReveal().reveal(".header_btns", { ...scrollRevealOption, delay: 1500 });
            ScrollReveal().reveal(".destination_card", { ...scrollRevealOption, interval: 500 });
            ScrollReveal().reveal(".showcase_image img", { ...scrollRevealOption, origin: "left" });
            ScrollReveal().reveal(".showcase_content h4", { ...scrollRevealOption, delay: 500 });
            ScrollReveal().reveal(".showcase_content p", { ...scrollRevealOption, delay: 1000 });
            ScrollReveal().reveal(".showcase_btn", { ...scrollRevealOption, delay: 1500 });
            ScrollReveal().reveal(".banner_card", { ...scrollRevealOption, interval: 500 });
            ScrollReveal().reveal(".discover_card", { ...scrollRevealOption, interval: 500 });
        } catch (err) {
            console.warn("ScrollReveal init warning:", err);
        }
    }

    // ==================== Dynamic Featured Highlights Events ====================
    loadFeaturedEvents();

    async function loadFeaturedEvents() {
        const grid = document.getElementById("featured-events-grid");
        if (!grid) return; // Not on landing page — skip silently
        const defaultImgs = [
            "/assets/img/pic1.png",
            "/assets/img/pic2.png",
            "/assets/img/pic3.png"
        ];

        let eventsList = null;

        if (navigator.onLine && window.sb) {
            try {
                const { data: evData, error: evErr } = await window.sb
                    .from('event')
                    .select('eventID, eventName, dateEvent, venue, eventDescription, eventStatus, imagePath, hostOrg')
                    .order('dateEvent', { ascending: false })
                    .limit(20);

                if (!evErr && Array.isArray(evData)) {
                    eventsList = evData;
                    if (window.PortifyOffline && typeof window.PortifyOffline.cacheEvents === 'function') {
                        window.PortifyOffline.cacheEvents(eventsList);
                    }
                }
            } catch (fetchErr) {
                console.warn("Could not load dynamic events for landing page:", fetchErr);
            }
        }

        // Fallback to IndexedDB cache if offline or fetch failed
        if (!eventsList && window.PortifyOffline && typeof window.PortifyOffline.getCachedEvents === 'function') {
            try {
                const cached = await window.PortifyOffline.getCachedEvents();
                if (Array.isArray(cached) && cached.length > 0) {
                    eventsList = cached;
                }
            } catch (idbErr) {
                console.warn("Could not load events from IndexedDB:", idbErr);
            }
        }

        if (!eventsList || eventsList.length === 0) return;

        try {
            // Sort dynamically: Ongoing (active) first, then upcoming, then newest date
            const events = eventsList.slice().sort((a, b) => {
                const compA = window.getComputedEventStatus ? window.getComputedEventStatus(a) : { status: a.eventStatus };
                const compB = window.getComputedEventStatus ? window.getComputedEventStatus(b) : { status: b.eventStatus };
                const priority = { active: 1, upcoming: 2, inactive: 3 };
                const pA = priority[compA.status] || 4;
                const pB = priority[compB.status] || 4;
                if (pA !== pB) return pA - pB;
                return new Date(b.dateEvent) - new Date(a.dateEvent);
            }).slice(0, 3); // Take top 3

            if (events.length === 0) {
                grid.innerHTML = `
                    <div style="grid-column: 1 / -1; text-align: center; padding: 40px 20px; background: #f8fafc; border-radius: 1.5rem; border: 1px dashed #cbd5e1;">
                        <i class="ri-calendar-line" style="font-size: 40px; color: #94a3b8; display: block; margin-bottom: 10px;"></i>
                        <h4 style="color: #334155; font-size: 1.1rem; margin-bottom: 6px;">No Events Scheduled Yet</h4>
                        <p style="color: #64748b; font-size: 0.9rem; margin: 0;">Stay tuned! Upcoming workshops and campus events will be featured here.</p>
                    </div>
                `;
                return;
            }
            
            grid.innerHTML = events.map((ev, index) => {
                const fallbackImg = defaultImgs[index % defaultImgs.length];
                
                // Determine image source: use event's actual imagePath if available
                let imgSrc = fallbackImg;
                if (ev.imagePath && ev.imagePath.trim() !== '' && ev.imagePath !== 'Header.png') {
                    let cleaned = ev.imagePath.trim();
                    if (cleaned.startsWith('http')) {
                        imgSrc = cleaned;
                    } else if (cleaned.startsWith('/')) {
                        imgSrc = cleaned;
                    } else {
                        imgSrc = '/' + cleaned.replace(/^\.\.\//, '');
                    }
                }

                const comp = window.getComputedEventStatus ? window.getComputedEventStatus(ev) : { status: (ev.eventStatus || '').toLowerCase(), label: 'Upcoming' };
                let statusLabel = comp.label || 'Upcoming';
                let statusClass = 'status-upcoming';

                if (comp.status === 'active') {
                    statusLabel = 'Ongoing';
                    statusClass = 'status-ongoing';
                } else if (comp.status === 'inactive') {
                    statusLabel = 'Concluded';
                    statusClass = 'status-concluded';
                }

                // Format Event Date & Details
                let eventDateStr = '';
                if (ev.dateEvent) {
                    const d = new Date(ev.dateEvent);
                    if (!isNaN(d.getTime())) {
                        eventDateStr = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
                    }
                }

                const venue = ev.venue ? ` • ${ev.venue}` : '';
                const host = ev.hostOrg ? `Organized by ${ev.hostOrg}` : '';
                const desc = eventDateStr
                    ? `${eventDateStr}${venue}${host ? '. ' + host : ''}`
                    : (host || ev.venue || 'Campus Event');

                return `
                    <div class="destination_card">
                        <img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(ev.eventName || 'Event')}" onerror="this.onerror=null; this.src='${fallbackImg}';"/>
                        <div class="destination_card_details">
                            <div>
                                <h4>${escapeHtml(ev.eventName || 'Campus Event')}</h4>
                                <p>${escapeHtml(desc)}</p>
                            </div>
                            <div class="destination_rating ${statusClass}">
                                <span class="status-dot"></span>
                                ${statusLabel}
                            </div>
                        </div>
                    </div>
                `;
            }).join('');

        } catch (e) {
            console.warn("Could not render events for landing page:", e);
        }
    }

    function escapeHtml(text) {
        if (!text) return '';
        return String(text)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }
});

// ==================== Global Toast Notification System ====================
window.showToast = function (message, type = "info", duration = 4000) {
    let container = document.querySelector(".toast-container");
    if (!container) {
        container = document.createElement("div");
        container.className = "toast-container";
        document.body.appendChild(container);
    }

    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;

    const iconMap = {
        success: "ri-checkbox-circle-fill",
        error: "ri-error-warning-fill",
        warning: "ri-alert-fill",
        info: "ri-information-fill"
    };

    const iconClass = iconMap[type] || iconMap.info;

    toast.innerHTML = `
        <span class="toast-icon"><i class="${iconClass}"></i></span>
        <span class="toast-message">${message}</span>
        <button class="toast-close" aria-label="Close notification">&times;</button>
    `;

    const closeBtn = toast.querySelector(".toast-close");
    const removeToast = () => {
        toast.classList.remove("show");
        setTimeout(() => {
            if (toast.parentElement) {
                toast.remove();
            }
        }, 300);
    };

    if (closeBtn) {
        closeBtn.addEventListener("click", removeToast);
    }

    container.appendChild(toast);

    // Trigger enter animation
    requestAnimationFrame(() => {
        toast.classList.add("show");
    });

    if (duration > 0) {
        setTimeout(removeToast, duration);
    }
};

// ==================== Global Uppercase Inputs Handling ====================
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