// offline-auth.js - Portify Offline Authentication Support
// Caches login credentials (hashed) so previously-authenticated users
// can log in again when the device is offline.

(function () {
    const OFFLINE_CRED_KEY = 'portify_offline_cred';
    const OFFLINE_ADMIN_CRED_KEY = 'portify_offline_admin_cred';

    // ========== Hashing Utility (Web Crypto API) ==========

    /**
     * Hash a password using SHA-256 + salt for offline credential storage.
     * We never store the raw password — only a hash that can be compared.
     */
    async function hashPassword(password, salt) {
        const encoder = new TextEncoder();
        const data = encoder.encode(salt + ':' + password);
        const hashBuffer = await crypto.subtle.digest('SHA-256', data);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    }

    // ========== Student Offline Credentials ==========

    /**
     * Cache student credentials after a successful online login.
     * Called from login.js after server confirms authentication.
     */
    async function cacheStudentCredentials(studentID, password, userData) {
        try {
            const salt = studentID.toUpperCase();
            const hash = await hashPassword(password, salt);
            const cached = {
                studentID: studentID,
                hash: hash,
                salt: salt,
                userData: userData || null,
                cachedAt: new Date().toISOString()
            };
            localStorage.setItem(OFFLINE_CRED_KEY, JSON.stringify(cached));
            console.log('[OfflineAuth] Student credentials cached for offline use.');
        } catch (e) {
            console.warn('[OfflineAuth] Failed to cache student credentials:', e);
        }
    }

    /**
     * Attempt offline student login by comparing hashed password.
     * Returns { success: true, userData } or { success: false, message }.
     */
    async function offlineStudentLogin(studentID, password) {
        try {
            const raw = localStorage.getItem(OFFLINE_CRED_KEY);
            if (!raw) {
                return { success: false, message: 'Internet connection required for first login. Please connect to WiFi.' };
            }

            const cached = JSON.parse(raw);
            if (cached.studentID.toUpperCase() !== studentID.toUpperCase()) {
                return { success: false, message: 'Invalid credentials (offline).' };
            }

            const hash = await hashPassword(password, cached.salt);
            if (hash !== cached.hash) {
                return { success: false, message: 'Invalid credentials (offline).' };
            }

            // Success — restore session state from cached data
            return {
                success: true,
                message: 'Login successful (offline mode).',
                userData: cached.userData,
                studentID: cached.studentID
            };
        } catch (e) {
            console.error('[OfflineAuth] Offline student login error:', e);
            return { success: false, message: 'Offline login unavailable. Please connect to the internet.' };
        }
    }

    // ========== Admin Offline Credentials ==========

    async function cacheAdminCredentials(adminID, password) {
        try {
            const salt = adminID.toUpperCase();
            const hash = await hashPassword(password, salt);
            const cached = {
                adminID: adminID,
                hash: hash,
                salt: salt,
                cachedAt: new Date().toISOString()
            };
            localStorage.setItem(OFFLINE_ADMIN_CRED_KEY, JSON.stringify(cached));
            console.log('[OfflineAuth] Admin credentials cached for offline use.');
        } catch (e) {
            console.warn('[OfflineAuth] Failed to cache admin credentials:', e);
        }
    }

    async function offlineAdminLogin(adminID, password) {
        try {
            const raw = localStorage.getItem(OFFLINE_ADMIN_CRED_KEY);
            if (!raw) {
                return { success: false, message: 'Internet connection required for first login. Please connect to WiFi.' };
            }

            const cached = JSON.parse(raw);
            if (cached.adminID.toUpperCase() !== adminID.toUpperCase()) {
                return { success: false, message: 'Invalid credentials (offline).' };
            }

            const hash = await hashPassword(password, cached.salt);
            if (hash !== cached.hash) {
                return { success: false, message: 'Invalid credentials (offline).' };
            }

            return {
                success: true,
                message: 'Login successful (offline mode).',
                adminID: cached.adminID
            };
        } catch (e) {
            console.error('[OfflineAuth] Offline admin login error:', e);
            return { success: false, message: 'Offline login unavailable. Please connect to the internet.' };
        }
    }

    // ========== Organizer Offline Credentials ==========

    const OFFLINE_ORGANIZER_CRED_KEY = 'portify_offline_organizer_cred';

    async function cacheOrganizerCredentials(identifier, password, orgData) {
        try {
            const salt = identifier.toUpperCase();
            const hash = await hashPassword(password, salt);
            const cached = {
                identifier: identifier,
                hash: hash,
                salt: salt,
                orgData: orgData || null,
                cachedAt: new Date().toISOString()
            };
            localStorage.setItem(OFFLINE_ORGANIZER_CRED_KEY, JSON.stringify(cached));
            console.log('[OfflineAuth] Organizer credentials cached for offline use.');
        } catch (e) {
            console.warn('[OfflineAuth] Failed to cache organizer credentials:', e);
        }
    }

    async function offlineOrganizerLogin(identifier, password) {
        try {
            const raw = localStorage.getItem(OFFLINE_ORGANIZER_CRED_KEY);
            if (!raw) {
                return { success: false, message: 'Internet connection required for first login. Please connect to WiFi.' };
            }
            const cached = JSON.parse(raw);
            if (cached.identifier.toUpperCase() !== identifier.toUpperCase()) {
                return { success: false, message: 'Invalid credentials (offline).' };
            }
            const hash = await hashPassword(password, cached.salt);
            if (hash !== cached.hash) {
                return { success: false, message: 'Invalid credentials (offline).' };
            }
            return {
                success: true,
                message: 'Login successful (offline mode).',
                orgData: cached.orgData,
                organizerID: cached.orgData?.organizerID || identifier,
                organizerName: cached.orgData?.organizerName || '',
                organization: cached.orgData?.organization || ''
            };
        } catch (e) {
            console.error('[OfflineAuth] Offline organizer login error:', e);
            return { success: false, message: 'Offline login unavailable. Please connect to the internet.' };
        }
    }

    // ========== Export to global scope ==========
    window.PortifyOfflineAuth = {
        cacheStudentCredentials,
        offlineStudentLogin,
        cacheAdminCredentials,
        offlineAdminLogin,
        cacheOrganizerCredentials,
        offlineOrganizerLogin
    };
})();
