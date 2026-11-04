// register.js — Student registration using Supabase Auth + student table

document.querySelector("form").addEventListener("submit", async function (event) {
    event.preventDefault();

    const fName       = document.getElementById("fName").value.trim();
    const mName       = document.getElementById("mName").value.trim();
    const lName       = document.getElementById("lName").value.trim();
    const course      = document.getElementById("course").value;
    const year        = document.getElementById("year").value;
    const section     = document.getElementById("section").value;
    const idNum       = document.getElementById("idNum").value.trim();
    const email       = document.getElementById("email").value.trim();
    const pass        = document.getElementById("pass").value.trim();
    const confirmPass = document.getElementById("confirmPass").value.trim();

    // Validation
    if (!fName || !lName || !course || !year || !section || !idNum || !email || !pass || !confirmPass) {
        swal({ title: "Error!", text: "Please fill in all required fields.", icon: "warning",
            buttons: { confirm: { text: "OK", className: "swal-button swal-ok" } }
        });
        return;
    }

    if (pass !== confirmPass) {
        swal({ title: "Error!", text: "Passwords do not match!", icon: "warning",
            buttons: { confirm: { text: "OK", className: "swal-button swal-ok" } }
        });
        return;
    }

    if (pass.length < 8) {
        swal({ title: "Error!", text: "Password must be at least 8 characters.", icon: "warning",
            buttons: { confirm: { text: "OK", className: "swal-button swal-ok" } }
        });
        return;
    }

    try {
        if (!window.sb) throw new Error('Supabase client not initialized');

        // Check if studentID already exists
        const { data: existing, error: existErr } = await window.sb
            .from('student')
            .select('studentID')
            .eq('studentID', idNum)
            .single();

        // PGRST116 = no rows found (expected "not exists" path)
        if (existErr && existErr.code !== 'PGRST116') throw existErr;
        if (existing) {
            swal({ title: "Error!", text: "Student ID already exists.", icon: "warning",
                buttons: { confirm: { text: "OK", className: "swal-button swal-ok" } }
            });
            return;
        }

        // Check if email already exists
        const { data: existingEmail, error: emailErr } = await window.sb
            .from('student')
            .select('email')
            .eq('email', email)
            .single();

        if (emailErr && emailErr.code !== 'PGRST116') throw emailErr;
        if (existingEmail) {
            swal({ title: "Error!", text: "Email address is already registered.", icon: "warning",
                buttons: { confirm: { text: "OK", className: "swal-button swal-ok" } }
            });
            return;
        }

        // 1. Create Supabase Auth user
        const { data: authData, error: authError } = await window.sb.auth.signUp({
            email: email,
            password: pass,
            options: {
                data: { role: 'student', studentID: idNum }
            }
        });

        if (authError) throw new Error(authError.message);

        // 2. Insert student record into student table
        const { error: insertError } = await window.sb.from('student').insert({
            studentID: idNum,
            fName:     fName,
            mName:     mName,
            lName:     lName,
            course:    course,
            year:      year,
            section:   section,
            email:     email,
            // password stored in Supabase Auth, not in table
            password:  'supabase_auth' // placeholder — actual auth is via Supabase Auth
        });

        if (insertError) throw new Error(insertError.message);

        const userData = { id: idNum, name: `${fName} ${lName}`.trim() };

        sessionStorage.setItem('isLoggedIn', 'true');
        sessionStorage.setItem('username', idNum);
        sessionStorage.setItem('userData', JSON.stringify(userData));
        localStorage.setItem('isLoggedIn', 'true');
        localStorage.setItem('username', idNum);
        localStorage.setItem('userData', JSON.stringify(userData));

        swal({ title: "Registration Success!", text: "Your account has been created!", icon: "success",
            buttons: { confirm: { text: "OK", className: "swal-button swal-ok" } }
        }).then(() => { window.location.href = "/"; });

    } catch (error) {
        swal({ title: "Error!", text: error.message, icon: "error",
            buttons: { confirm: { text: "OK", className: "swal-button swal-ok" } }
        });
    } finally {
        const passEl = document.getElementById("pass");
        const confirmEl = document.getElementById("confirmPass");
        if (passEl) passEl.value = "";
        if (confirmEl) confirmEl.value = "";
    }
});
