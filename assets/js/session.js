// session.js — Student session guard using Supabase Auth

async function checkLogin() {
    // FAST PATH: sessionStorage already set this session
    if (sessionStorage.getItem('isLoggedIn') === 'true') return;

    // RESTORE PATH: localStorage has flag — restore sessionStorage immediately
    if (localStorage.getItem('isLoggedIn') === 'true') {
        sessionStorage.setItem('isLoggedIn', 'true');
        sessionStorage.setItem('username', localStorage.getItem('username') || '');
        const cached = localStorage.getItem('userData');
        if (cached) sessionStorage.setItem('userData', cached);
        return;
    }

    // NO LOCAL SESSION — check live Supabase session
    if (!navigator.onLine) {
        redirectToLogin("No Connection", "Please connect to WiFi to log in.");
        return;
    }

    try {
        if (!window.sb) throw new Error('Supabase not loaded');

        const { data: { session } } = await window.sb.auth.getSession();

        if (session) {
            // Reject non-student sessions — admins/organizers have role metadata set
            const role = session.user.user_metadata?.role || '';
            if (role === 'admin' || role === 'organizer') {
                // Wrong role for student pages — sign out and redirect
                try { await window.sb.auth.signOut(); } catch(e) {}
                localStorage.removeItem('isLoggedIn');
                localStorage.removeItem('username');
                redirectToLogin("Wrong Account", "Please log in with your Student account.");
                return;
            }

            // Valid Supabase session — look up studentID by email
            const email = session.user.email || '';
            let studentID = '';

            if (email) {
                const { data: student } = await window.sb
                    .from('student')
                    .select('studentID, fName, lName')
                    .eq('email', email)
                    .maybeSingle();
                if (student) {
                    studentID = student.studentID;
                    const userData = {
                        id: studentID,
                        name: `${student.fName || ''} ${student.lName || ''}`.trim()
                    };
                    sessionStorage.setItem('userData', JSON.stringify(userData));
                    localStorage.setItem('userData', JSON.stringify(userData));
                }
            }

            sessionStorage.setItem('isLoggedIn', 'true');
            sessionStorage.setItem('username', studentID);
            localStorage.setItem('isLoggedIn', 'true');
            localStorage.setItem('username', studentID);
        } else {
            redirectToLogin("Session Expired", "Please log in to continue.");
        }
    } catch (error) {
        if (localStorage.getItem('isLoggedIn') === 'true') {
            sessionStorage.setItem('isLoggedIn', 'true');
            sessionStorage.setItem('username', localStorage.getItem('username') || '');
            return;
        }
        redirectToLogin("Session Error", "Please login again.");
    }
}

function redirectToLogin(title, message) {
    if (typeof swal === 'function') {
        swal({ title, text: message, icon: "warning",
            buttons: { confirm: { text: "OK", className: "swal-button swal-ok" } }
        }).then(() => { window.location.href = "/login"; });
    } else {
        alert(message);
        window.location.href = "/login";
    }
}

document.addEventListener('DOMContentLoaded', checkLogin);
