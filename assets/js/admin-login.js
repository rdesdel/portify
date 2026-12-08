// admin-login.js — Admin login using Supabase admin table + Auth

document.getElementById("admin-form-input").addEventListener("submit", async function (event) {
    event.preventDefault();

    const adminID = document.getElementById("adminID").value.trim().toUpperCase();
    const pass    = document.getElementById("pass").value.trim();

    // ---------- OFFLINE FALLBACK ----------
    if (!navigator.onLine) {
        if (window.PortifyOfflineAuth) {
            const offlineResult = await window.PortifyOfflineAuth.offlineAdminLogin(adminID, pass);
            if (offlineResult.success) {
                _applyAdminSession(offlineResult.adminID || adminID, localStorage.getItem('adminUsername') || adminID);
                swal({ title: "Offline Login", text: offlineResult.message, icon: "success",
                    buttons: { confirm: { text: "OK", className: "swal-button swal-ok" } }
                }).then(() => { window.location.href = "/admin/dashboard"; });
            } else {
                swal({ title: "Offline", text: offlineResult.message, icon: "warning",
                    buttons: { confirm: { text: "OK", className: "swal-button swal-ok" } }
                });
            }
        } else {
            swal({ title: "No Connection", text: "Internet required.", icon: "warning",
                buttons: { confirm: { text: "OK", className: "swal-button swal-ok" } }
            });
        }
        return;
    }

    // ---------- ONLINE LOGIN via Supabase ----------
    try {
        if (!window.sb) throw new Error('Supabase client not initialized');

        // Look up admin email by adminID
        const { data: adminData, error: lookupError } = await window.sb
            .from('admin')
            .select('adminID, fName, mName, lName, email')
            .eq('adminID', adminID)
            .single();

        if (lookupError || !adminData) {
            swal({ title: "Try Again!", text: "Invalid Admin ID or password.", icon: "warning",
                buttons: { confirm: { text: "OK", className: "swal-button swal-ok" } }
            });
            return;
        }

        // Sign in with Supabase Auth
        const { data: authData, error: authError } = await window.sb.auth.signInWithPassword({
            email: adminData.email,
            password: pass
        });

        if (authError) {
            swal({ title: "Try Again!", text: "Invalid Admin ID or password.", icon: "warning",
                buttons: { confirm: { text: "OK", className: "swal-button swal-ok" } }
            });
            return;
        }

        const fullName = `${adminData.fName} ${adminData.mName ? adminData.mName + ' ' : ''}${adminData.lName}`.trim();
        _applyAdminSession(adminData.adminID, fullName);

        // Log successful login
        if (window.logAudit) window.logAudit('ADMIN_LOGIN', `Admin ${adminData.adminID} logged in successfully.`);

        // Cache for offline
        if (window.PortifyOfflineAuth) {
            window.PortifyOfflineAuth.cacheAdminCredentials(adminID, pass);
        }

        swal({ title: "Success!", text: "Login successful", icon: "success",
            buttons: { confirm: { text: "OK", className: "swal-button swal-ok" } }
        }).then(() => { window.location.href = "/admin/dashboard"; });

    } catch (error) {
        // Offline fallback on network failure
        if (window.PortifyOfflineAuth) {
            const offlineResult = await window.PortifyOfflineAuth.offlineAdminLogin(adminID, pass);
            if (offlineResult.success) {
                _applyAdminSession(offlineResult.adminID || adminID, localStorage.getItem('adminUsername') || adminID);
                swal({ title: "Offline Login", text: offlineResult.message, icon: "success",
                    buttons: { confirm: { text: "OK", className: "swal-button swal-ok" } }
                }).then(() => { window.location.href = "/admin/dashboard"; });
                return;
            }
        }
        swal({ title: "Error!", text: error.message, icon: "error",
            buttons: { confirm: { text: "Close", className: "swal-button swal-ok" } }
        });
    } finally {
        const passEl = document.getElementById("pass");
        if (passEl) passEl.value = "";
    }
});

function _applyAdminSession(adminID, fullName) {
    // Clear any stale student/organizer flags
    localStorage.removeItem('isLoggedIn');
    localStorage.removeItem('username');
    localStorage.removeItem('userData');
    localStorage.removeItem('isOrganizerLoggedIn');
    localStorage.removeItem('organizerID');
    localStorage.removeItem('organizerName');
    localStorage.removeItem('organization');
    sessionStorage.removeItem('isLoggedIn');
    sessionStorage.removeItem('username');
    sessionStorage.removeItem('userData');
    sessionStorage.removeItem('isOrganizerLoggedIn');
    sessionStorage.removeItem('organizerID');
    sessionStorage.removeItem('organizerName');
    sessionStorage.removeItem('organization');

    sessionStorage.setItem('isAdminLoggedIn', 'true');
    sessionStorage.setItem('adminUsername', fullName || adminID);
    localStorage.setItem('isAdminLoggedIn', 'true');
    localStorage.setItem('adminUsername', fullName || adminID);
}
