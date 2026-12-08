// organizer-login.js — Organizer login using Supabase Auth + organizer table

document.getElementById("organizer-form-input").addEventListener("submit", async function (event) {
    event.preventDefault();

    const identifier = document.getElementById("identifier").value.trim();
    // If it looks like an organizer ID (not an email), uppercase it
    const normalizedIdentifier = identifier.includes('@') ? identifier : identifier.toUpperCase();
    const pass       = document.getElementById("pass").value.trim();

    if (!identifier || !pass) {
        swal({ title: "Required Fields", text: "Please provide both Email/ID and Password.", icon: "warning",
            buttons: { confirm: { text: "OK", className: "swal-button swal-ok" } }
        });
        return;
    }

    const submitBtn = document.getElementById("organizer-login-btn");
    submitBtn.disabled = true;
    submitBtn.innerHTML = `<span>Signing In...</span> <i class="ri-loader-4-line ri-spin"></i>`;

    // ---------- OFFLINE FALLBACK ----------
    if (!navigator.onLine) {
        if (window.PortifyOfflineAuth) {
            const offlineResult = await window.PortifyOfflineAuth.offlineOrganizerLogin(identifier, pass);
            if (offlineResult.success) {
                _applyOrganizerSession(offlineResult);
                swal({ title: "Offline Mode", text: offlineResult.message, icon: "success",
                    buttons: { confirm: { text: "Continue", className: "swal-button swal-ok" } }
                }).then(() => { window.location.href = "/organizer/dashboard"; });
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
        submitBtn.disabled = false;
        submitBtn.innerHTML = `<span>Sign In as Organizer</span> <i class="ri-login-circle-line"></i>`;
        return;
    }

    // ---------- ONLINE LOGIN via Supabase ----------
    try {
        if (!window.sb) throw new Error('Supabase client not initialized');

        // Look up organizer by email OR organizerID
        const { data: orgData, error: lookupError } = await window.sb
            .from('organizer')
            .select('organizerID, fName, lName, email, organization, status')
            .or(`email.eq.${normalizedIdentifier},organizerID.eq.${normalizedIdentifier}`)
            .single();

        if (lookupError || !orgData) {
            swal({ title: "Authentication Failed", text: "Invalid credentials.", icon: "warning",
                buttons: { confirm: { text: "OK", className: "swal-button swal-ok" } }
            });
            return;
        }

        if (orgData.status === 'suspended') {
            swal({ title: "Account Suspended", text: "Your account is suspended. Contact an administrator.", icon: "error",
                buttons: { confirm: { text: "OK", className: "swal-button swal-ok" } }
            });
            return;
        }

        // Sign in with Supabase Auth
        const { data: authData, error: authError } = await window.sb.auth.signInWithPassword({
            email: orgData.email,
            password: pass
        });

        if (authError) {
            swal({ title: "Authentication Failed", text: "Invalid credentials.", icon: "warning",
                buttons: { confirm: { text: "OK", className: "swal-button swal-ok" } }
            });
            return;
        }

        const sessionData = {
            organizerID:   orgData.organizerID,
            organizerName: `${orgData.fName} ${orgData.lName}`.trim(),
            organization:  orgData.organization
        };

        _applyOrganizerSession(sessionData);

        // Log organizer login
        if (window.logAudit) window.logAudit('ORGANIZER_LOGIN', `Organizer ${orgData.organizerID} (${orgData.organization}) logged in.`);

        // Cache credentials for offline
        if (window.PortifyOfflineAuth) {
            window.PortifyOfflineAuth.cacheOrganizerCredentials(identifier, pass, sessionData);
        }

        // Pre-warm cache in background
        _prewarmOrganizerCache();

        swal({ title: "Welcome Back!", text: "Login successful", icon: "success",
            buttons: { confirm: { text: "Continue to Portal", className: "swal-button swal-ok" } }
        }).then(() => { window.location.href = "/organizer/dashboard"; });

    } catch (err) {
        swal({ title: "Connection Error", text: err.message || "Unable to contact server.", icon: "error",
            buttons: { confirm: { text: "Close", className: "swal-button swal-ok" } }
        });
    } finally {
        submitBtn.disabled = false;
        submitBtn.innerHTML = `<span>Sign In as Organizer</span> <i class="ri-login-circle-line"></i>`;
        const passEl = document.getElementById("pass");
        if (passEl) passEl.value = "";
    }
});

function _applyOrganizerSession(data) {
    // Clear any stale admin/student flags
    localStorage.removeItem('isAdminLoggedIn');
    localStorage.removeItem('adminUsername');
    localStorage.removeItem('isLoggedIn');
    localStorage.removeItem('username');
    localStorage.removeItem('userData');
    sessionStorage.removeItem('isAdminLoggedIn');
    sessionStorage.removeItem('adminUsername');
    sessionStorage.removeItem('isLoggedIn');
    sessionStorage.removeItem('username');
    sessionStorage.removeItem('userData');

    sessionStorage.setItem('isOrganizerLoggedIn', 'true');
    sessionStorage.setItem('organizerID',   data.organizerID || '');
    sessionStorage.setItem('organizerName', data.organizerName || '');
    sessionStorage.setItem('organization',  data.organization || '');
    localStorage.setItem('isOrganizerLoggedIn', 'true');
    localStorage.setItem('organizerID',   data.organizerID || '');
    localStorage.setItem('organizerName', data.organizerName || '');
    localStorage.setItem('organization',  data.organization || '');
}

async function _prewarmOrganizerCache() {
    if (!window.sb) return;
    const orgID = localStorage.getItem('organizerID');
    if (!orgID) return;

    try {
        // Cache events
        const { data: events } = await window.sb
            .from('event')
            .select('*')
            .eq('organizerID', orgID)
            .order('dateEvent', { ascending: false });
        if (events) localStorage.setItem('portify_org_events_cache', JSON.stringify(events));

        // Cache attendance
        const { data: attendance } = await window.sb
            .from('event_participation')
            .select('*, event(eventName), student(fName, lName, course, year, section)')
            .in('eventID',
                (await window.sb.from('event').select('eventID').eq('organizerID', orgID)).data?.map(e => e.eventID) || []
            );
        if (attendance) {
            localStorage.setItem('portify_org_attendance_cache', JSON.stringify({
                stats: { totalRecords: attendance.length, totalStudents: new Set(attendance.map(a => a.studentID)).size, totalEvents: new Set(attendance.map(a => a.eventID)).size },
                records: attendance
            }));
        }
    } catch (e) {
        // silent — pre-warm is best-effort
    }
}
