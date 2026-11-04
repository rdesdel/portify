// supabase-config.js - Supabase client configuration
// Project URL and anon key from: Supabase Dashboard > Project Settings > API

var SUPABASE_URL  = 'https://vdjiydxuqybcodyfoskv.supabase.co';
var SUPABASE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZkaml5ZHh1cXliY29keWZvc2t2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM1MjI4ODMsImV4cCI6MjEwOTA5ODg4M30.935gd-tIa7fYcf8LnmsLJtchaYSHDaxQPHwuL71q1R4';

// Initialize Supabase client - no IIFE so it runs synchronously
if (typeof window.supabase !== 'undefined') {
    window.sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON, {
        auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: false,
            storage: window.localStorage
        }
    });
    console.log('[Supabase] Client initialized:', window.sb ? 'OK' : 'FAILED');
} else {
    // supabase-js CDN not loaded yet - retry after short delay
    window.addEventListener('load', function() {
        if (typeof window.supabase !== 'undefined' && !window.sb) {
            window.sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON, {
                auth: {
                    persistSession: true,
                    autoRefreshToken: true,
                    detectSessionInUrl: false,
                    storage: window.localStorage
                }
            });
            console.log('[Supabase] Client initialized on load:', window.sb ? 'OK' : 'FAILED');
        }
    });
    console.warn('[Supabase] CDN not ready yet - will retry on load');
}

// Helpers
window.getPortifyUser = async function() {
    if (!window.sb) return null;
    var result = await window.sb.auth.getSession();
    if (!result.data || !result.data.session) return null;
    return result.data.session.user.user_metadata || null;
};

window.getSbToken = async function() {
    if (!window.sb) return '';
    var result = await window.sb.auth.getSession();
    return (result.data && result.data.session) ? result.data.session.access_token : '';
};

// ── Audit Logging Helper ──────────────────────────────────────────────────────
// Call window.logAudit(action, description) from any admin JS file.
// actorID is read from sessionStorage (admin or organizer context).
window.logAudit = async function(action, description) {
    try {
        if (!window.sb) return;
        const actorID = sessionStorage.getItem('adminUsername')
                     || sessionStorage.getItem('organizerID')
                     || 'SYSTEM';
        const actorType = sessionStorage.getItem('isAdminLoggedIn') === 'true' ? 'admin'
                        : sessionStorage.getItem('organizerLoggedIn') === 'true' ? 'organizer'
                        : 'system';
        await window.sb.from('audit_trail').insert({
            actorID,
            actorType,
            action,
            description,
            ipAddress: 'client',
            created_at: new Date().toISOString()
        });
    } catch (e) {
        // Non-critical — never block the main action
        console.warn('[Audit] Failed to log:', e.message);
    }
};
