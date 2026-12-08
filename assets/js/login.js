// login.js — Student login using Supabase Auth

document.getElementById("form-input").addEventListener("submit", async function (event) {
    event.preventDefault();

    const idNum = document.getElementById("idNum").value.trim().toUpperCase();
    const pass  = document.getElementById("pass").value.trim();

    // ---------- OFFLINE FALLBACK ----------
    if (!navigator.onLine) {
        if (window.PortifyOfflineAuth) {
            const offlineResult = await window.PortifyOfflineAuth.offlineStudentLogin(idNum, pass);
            if (offlineResult.success) {
                _applyStudentSession(offlineResult.studentID || idNum, offlineResult.userData);
                swal({ title: "Offline Login", text: offlineResult.message, icon: "success",
                    buttons: { confirm: { text: "OK", className: "swal-button swal-ok" } }
                }).then(() => { window.location.href = "/"; });
            } else {
                swal({ title: "Offline", text: offlineResult.message, icon: "warning",
                    buttons: { confirm: { text: "OK", className: "swal-button swal-ok" } }
                });
            }
        } else {
            swal({ title: "No Connection", text: "Internet connection is required.", icon: "warning",
                buttons: { confirm: { text: "OK", className: "swal-button swal-ok" } }
            });
        }
        return;
    }

    // ---------- ONLINE LOGIN via Supabase ----------
    try {
        if (!window.sb) throw new Error('Supabase client not initialized');

        // Students use email = studentID@portify.student (internal convention)
        // First look up their email by studentID
        const { data: studentData, error: lookupError } = await window.sb
            .from('student')
            .select('email, fName, lName, studentID')
            .eq('studentID', idNum)
            .single();

        if (lookupError || !studentData) {
            swal({ title: "Try Again!", text: "Invalid Student ID or password.", icon: "warning",
                buttons: { confirm: { text: "OK", className: "swal-button swal-ok" } }
            });
            return;
        }

        // Sign in with Supabase Auth using their email
        const { data: authData, error: authError } = await window.sb.auth.signInWithPassword({
            email: studentData.email,
            password: pass
        });

        if (authError) {
            swal({ title: "Try Again!", text: "Invalid Student ID or password.", icon: "warning",
                buttons: { confirm: { text: "OK", className: "swal-button swal-ok" } }
            });
            return;
        }

        const userData = {
            id: studentData.studentID,
            name: `${studentData.fName} ${studentData.lName}`.trim()
        };

        _applyStudentSession(studentData.studentID, userData);

        // Log student login
        if (window.logAudit) window.logAudit('STUDENT_LOGIN', `Student ${studentData.studentID} logged in.`);

        // Cache credentials for offline login
        if (window.PortifyOfflineAuth) {
            window.PortifyOfflineAuth.cacheStudentCredentials(idNum, pass, userData);
        }

        swal({ title: "Success!", text: "Login successful", icon: "success",
            buttons: { confirm: { text: "OK", className: "swal-button swal-ok" } }
        }).then(() => { window.location.href = "/"; });

    } catch (error) {
        // Try offline fallback on network failure
        if (window.PortifyOfflineAuth) {
            const offlineResult = await window.PortifyOfflineAuth.offlineStudentLogin(idNum, pass);
            if (offlineResult.success) {
                _applyStudentSession(offlineResult.studentID || idNum, offlineResult.userData);
                swal({ title: "Offline Login", text: offlineResult.message, icon: "success",
                    buttons: { confirm: { text: "OK", className: "swal-button swal-ok" } }
                }).then(() => { window.location.href = "/"; });
                return;
            }
        }
        swal({ title: "Error!", text: error.message, icon: "error",
            buttons: { confirm: { text: "OK", className: "swal-button swal-ok" } }
        });
    } finally {
        const passEl = document.getElementById("pass");
        if (passEl) passEl.value = "";
    }
});

function _applyStudentSession(studentID, userData) {
    // Clear any stale admin/organizer flags so cross-role contamination can't happen
    localStorage.removeItem('isAdminLoggedIn');
    localStorage.removeItem('adminUsername');
    localStorage.removeItem('isOrganizerLoggedIn');
    localStorage.removeItem('organizerID');
    localStorage.removeItem('organizerName');
    localStorage.removeItem('organization');
    sessionStorage.removeItem('isAdminLoggedIn');
    sessionStorage.removeItem('adminUsername');
    sessionStorage.removeItem('isOrganizerLoggedIn');
    sessionStorage.removeItem('organizerID');
    sessionStorage.removeItem('organizerName');
    sessionStorage.removeItem('organization');

    sessionStorage.setItem('isLoggedIn', 'true');
    sessionStorage.setItem('username', studentID);
    localStorage.setItem('isLoggedIn', 'true');
    localStorage.setItem('username', studentID);
    if (userData) {
        sessionStorage.setItem('userData', JSON.stringify(userData));
        localStorage.setItem('userData', JSON.stringify(userData));
    }
}
