// CSRF token helper for student POST requests
function getStudentCsrfToken() {
    return window.PORTIFY_CSRF_TOKEN || sessionStorage.getItem('csrf_token') || '';
}

// profile.js - Student Profile Management Logic

document.addEventListener("DOMContentLoaded", function () {
    initProfileTabs();
    initAvatarUpload();
    initProfileForms();
    loadProfileData();
});

// Tab switching logic
function initProfileTabs() {
    const tabBtns = document.querySelectorAll(".tab_btn");
    const tabPanes = document.querySelectorAll(".tab_pane");

    tabBtns.forEach(btn => {
        btn.addEventListener("click", function () {
            const target = this.dataset.tab;
            tabBtns.forEach(b => b.classList.remove("active"));
            tabPanes.forEach(p => p.classList.remove("active"));

            this.classList.add("active");
            const targetPane = document.getElementById(target);
            if (targetPane) targetPane.classList.add("active");
        });
    });
}

// Fetch and display profile information
async function loadProfileData() {
    let studentID = sessionStorage.getItem('username') || localStorage.getItem('username');

    // If not in storage, look it up from the live Supabase session
    if (!studentID && window.sb) {
        try {
            const { data: { session } } = await window.sb.auth.getSession();
            if (session?.user?.email) {
                const { data: found } = await window.sb
                    .from('student')
                    .select('studentID')
                    .eq('email', session.user.email)
                    .maybeSingle();
                if (found) {
                    studentID = found.studentID;
                    sessionStorage.setItem('username', studentID);
                    localStorage.setItem('username', studentID);
                    sessionStorage.setItem('isLoggedIn', 'true');
                    localStorage.setItem('isLoggedIn', 'true');
                }
            }
        } catch(e) {}
    }

    if (!studentID) studentID = '_default';

    // If offline, try IndexedDB / localStorage cache first
    if (!navigator.onLine) {
        const cached = (window.PortifyOffline && await window.PortifyOffline.getCachedProfile(studentID))
            || JSON.parse(localStorage.getItem('portify_cached_profile_' + studentID) || 'null')
            || JSON.parse(localStorage.getItem('userData') || 'null');
        if (cached) {
            renderProfileData(cached);
            if (typeof window.showToast === "function") {
                window.showToast("Loaded profile in offline mode", "info");
            }
            return;
        }
    }

    try {
        if (!window.sb) throw new Error('Supabase not loaded');

        const { data: profile, error } = await window.sb
            .from('student')
            .select('studentID, fName, mName, lName, course, year, section, email, phone, avatar_url, bio, skills, github_url, linkedin_url, created_at')
            .eq('studentID', studentID)
            .maybeSingle();

        if (error) throw error;
        if (!profile) throw new Error('Student record not found');

        // Get stats
        const { count: totalCerts } = await window.sb.from('certificate').select('*', { count: 'exact', head: true }).eq('studentID', studentID);
        const { count: approvedCerts } = await window.sb.from('certificate').select('*', { count: 'exact', head: true }).eq('studentID', studentID).eq('status', 'approved');
        const { count: attendedEvts } = await window.sb.from('event_participation').select('*', { count: 'exact', head: true }).eq('studentID', studentID);

        const data = {
            ...profile,
            fullName: `${profile.fName || ''} ${profile.mName ? profile.mName + ' ' : ''}${profile.lName || ''}`.trim(),
            stats: {
                total_certificates: totalCerts || 0,
                approved_certificates: approvedCerts || 0,
                pending_certificates: (totalCerts || 0) - (approvedCerts || 0),
                attended_events: attendedEvts || 0
            }
        };

        if (window.PortifyOffline && typeof window.PortifyOffline.cacheProfileData === 'function') {
            window.PortifyOffline.cacheProfileData(studentID, data);
        }
        try { localStorage.setItem('portify_cached_profile_' + studentID, JSON.stringify(data)); } catch(e) {}

        renderProfileData(data);

    } catch (err) {
        console.error("Profile load error:", err.message);
        const cached = (window.PortifyOffline && await window.PortifyOffline.getCachedProfile(studentID))
            || JSON.parse(localStorage.getItem('portify_cached_profile_' + studentID) || 'null');

        // Last-resort: try sessionStorage userData (different shape — normalize it)
        let fallback = cached;
        if (!fallback) {
            try {
                const raw = JSON.parse(localStorage.getItem('userData') || sessionStorage.getItem('userData') || 'null');
                if (raw) {
                    fallback = {
                        fullName: raw.name || raw.fullName || '',
                        studentID: raw.id || raw.studentID || studentID,
                        stats: { total_certificates: 0, approved_certificates: 0, attended_events: 0 }
                    };
                }
            } catch (e) {}
        }

        if (fallback) {
            renderProfileData(fallback);
            // Only show toast when truly offline
            if (!navigator.onLine && typeof window.showToast === "function") {
                window.showToast("Showing cached offline profile", "info");
            }
            // If online but using cache, silently retry once after 3s
            if (navigator.onLine && window.sb) {
                setTimeout(async () => {
                    try {
                        const { data: profile } = await window.sb.from('student').select('*').eq('studentID', studentID).maybeSingle();
                        if (profile) renderProfileData({ ...profile, fullName: `${profile.fName||''} ${profile.lName||''}`.trim() });
                    } catch(e) {}
                }, 3000);
            }
        } else if (typeof window.showToast === "function") {
            window.showToast("Could not load profile data", "error");
        }
    }
}

function renderProfileData(data) {
    if (!data) return;

    // Render Hero Banner
    const heroName = document.getElementById("hero-name");
    const heroId = document.getElementById("hero-student-id");
    const heroCourse = document.getElementById("hero-course");
    const heroEmail = document.getElementById("hero-email");
    const avatarImg = document.getElementById("profile-avatar-img");

    if (heroName) heroName.textContent = data.fullName || "Student";
    if (heroId) heroId.textContent = data.studentID || "";
    const yearLabels = { "1": "1st Year", "2": "2nd Year", "3": "3rd Year", "4": "4th Year" };
    const yearDisplay = yearLabels[String(data.year)] || data.year || "";
    if (heroCourse) heroCourse.textContent = `${data.course || ""}${yearDisplay ? " - " + yearDisplay : ""}${data.section ? " " + data.section : ""}`;
    if (heroEmail) heroEmail.textContent = data.email || "";

    // Avatar
    const defaultAvatar = "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80";
    if (avatarImg) {
        avatarImg.src = data.avatar_url || defaultAvatar;
        avatarImg.onerror = () => { avatarImg.src = defaultAvatar; };
    }

    // Stats
    const statCerts = document.getElementById("stat-certs");
    const statApproved = document.getElementById("stat-approved");
    const statEvents = document.getElementById("stat-events");

    if (data.stats) {
        if (statCerts) statCerts.textContent = data.stats.total_certificates || 0;
        if (statApproved) statApproved.textContent = data.stats.approved_certificates || 0;
        if (statEvents) statEvents.textContent = data.stats.attended_events || 0;
    }

    // Sidebar Summary
    const sideBio = document.getElementById("sidebar-bio");
    const skillsContainer = document.getElementById("sidebar-skills");
    const sideGithub = document.getElementById("sidebar-github");
    const sideLinkedin = document.getElementById("sidebar-linkedin");
    const sidePhone = document.getElementById("sidebar-phone");

    if (sideBio) {
        sideBio.textContent = data.bio ? `"${data.bio}"` : "No bio added yet. Tell the world about your passions and aspirations!";
    }

    if (skillsContainer) {
        skillsContainer.innerHTML = "";
        if (data.skills && data.skills.trim()) {
            const skillsArray = data.skills.split(",").map(s => s.trim()).filter(Boolean);
            skillsArray.forEach(skill => {
                const badge = document.createElement("span");
                badge.className = "skill_badge";
                badge.textContent = skill;
                skillsContainer.appendChild(badge);
            });
        } else {
            skillsContainer.innerHTML = '<span style="font-size:0.85rem; color:#94a3b8;">No skills listed</span>';
        }
    }

    if (sideGithub) {
        if (data.github_url) {
            sideGithub.href = data.github_url.startsWith("http") ? data.github_url : `https://${data.github_url}`;
            sideGithub.style.display = "flex";
            const textEl = document.getElementById("sidebar-github-text");
            if (textEl) textEl.textContent = "GitHub Profile";
        } else {
            sideGithub.style.display = "none";
        }
    }

    if (sideLinkedin) {
        if (data.linkedin_url) {
            sideLinkedin.href = data.linkedin_url.startsWith("http") ? data.linkedin_url : `https://${data.linkedin_url}`;
            sideLinkedin.style.display = "flex";
            const textEl = document.getElementById("sidebar-linkedin-text");
            if (textEl) textEl.textContent = "LinkedIn Profile";
        } else {
            sideLinkedin.style.display = "none";
        }
    }

    if (sidePhone) {
        if (data.phone) {
            sidePhone.style.display = "flex";
            const textEl = document.getElementById("sidebar-phone-text");
            if (textEl) textEl.textContent = data.phone;
        } else {
            sidePhone.style.display = "none";
        }
    }

    // Fill Edit Form Fields
    setInputValue("student_id", data.studentID);
    setInputValue("fName", data.fName);
    setInputValue("mName", data.mName);
    setInputValue("lName", data.lName);
    setInputValue("course", data.course);
    setInputValue("year", data.year);
    setInputValue("section", data.section);
    setInputValue("email", data.email);
    setInputValue("phone", data.phone);
    setInputValue("bio", data.bio);
    setInputValue("skills", data.skills);
    setInputValue("github_url", data.github_url);
    setInputValue("linkedin_url", data.linkedin_url);
}

function setInputValue(id, val) {
    const el = document.getElementById(id);
    if (el) el.value = val || "";
}

// Interactive Avatar Upload
function initAvatarUpload() {
    const fileInput = document.getElementById("avatar_file_input");
    const uploadBtn = document.getElementById("avatar_upload_trigger");
    const avatarImg = document.getElementById("profile-avatar-img");

    if (uploadBtn && fileInput) {
        uploadBtn.addEventListener("click", () => fileInput.click());
    }

    if (fileInput) {
        fileInput.addEventListener("change", async function () {
            if (!this.files || !this.files[0]) return;
            const file = this.files[0];
            const studentID = sessionStorage.getItem('username') || localStorage.getItem('username');
            if (!studentID) { window.showToast && window.showToast("Session lost. Please log in again.", "error"); return; }

            // Validation
            const validTypes = ["image/jpeg", "image/png", "image/gif", "image/webp"];
            if (!validTypes.includes(file.type)) {
                if (typeof window.showToast === "function") {
                    window.showToast("Please choose a JPG, PNG, GIF, or WebP image.", "error");
                }
                return;
            }

            if (file.size > 3 * 1024 * 1024) {
                if (typeof window.showToast === "function") {
                    window.showToast("Avatar image must be under 3MB.", "warning");
                }
                return;
            }

            // Quick instant client preview
            const reader = new FileReader();
            reader.onload = (e) => {
                if (avatarImg) avatarImg.src = e.target.result;
            };
            reader.readAsDataURL(file);

            // Upload via API
            const formData = new FormData();
            formData.append("avatar_file", file);

            try {
                if (typeof window.showToast === "function") {
                    window.showToast("Uploading new profile photo...", "info", 2000);
                }

                const avatarFile = formData.get('avatar_file');
                if (!avatarFile || avatarFile.size === 0) throw new Error('No file selected');

                const ext = avatarFile.name.split('.').pop().toLowerCase();
                const fileName = `${studentID}/avatar_${Date.now()}.${ext}`;
                const { error: upErr } = await window.sb.storage.from('avatars').upload(fileName, avatarFile, { upsert: true });
                if (upErr) throw new Error(upErr.message);

                const { data: { publicUrl } } = window.sb.storage.from('avatars').getPublicUrl(fileName);
                const { error: dbErr } = await window.sb.from('student').update({ avatar_url: publicUrl }).eq('studentID', studentID);
                if (dbErr) throw new Error(dbErr.message);

                if (typeof window.showToast === "function") window.showToast("Profile photo updated successfully!", "success");
                if (avatarImg) avatarImg.src = publicUrl;
            } catch (err) {
                console.error("Avatar upload failed:", err);
                if (typeof window.showToast === "function") {
                    window.showToast(err.message || "Upload failed", "error");
                }
            } finally {
                fileInput.value = "";
            }
        });
    }
}

// Profile and Password Form Submissions
function initProfileForms() {
    const profileForm = document.getElementById("general_profile_form");
    const passwordForm = document.getElementById("security_password_form");

    // Profile Info Update
    if (profileForm) {
        profileForm.addEventListener("submit", async function (e) {
            e.preventDefault();
            const submitBtn = profileForm.querySelector("button[type='submit']");
            const originalText = submitBtn ? submitBtn.innerHTML : "";

            const payload = {
                fName: document.getElementById("fName").value.trim(),
                mName: document.getElementById("mName").value.trim(),
                lName: document.getElementById("lName").value.trim(),
                course: document.getElementById("course").value.trim(),
                year: document.getElementById("year").value.trim(),
                section: document.getElementById("section").value.trim(),
                email: document.getElementById("email").value.trim(),
                phone: document.getElementById("phone").value.trim(),
                bio: document.getElementById("bio").value.trim(),
                skills: document.getElementById("skills").value.trim(),
                github_url: document.getElementById("github_url").value.trim(),
                linkedin_url: document.getElementById("linkedin_url").value.trim()
            };

            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.innerHTML = '<i class="ri-loader-4-line ri-spin"></i> Saving changes...';
            }

            try {
                if (!window.sb) throw new Error('Supabase not loaded');
                const studentID = sessionStorage.getItem('username') || localStorage.getItem('username');
                if (!studentID) throw new Error('Session expired. Please log in again.');
                const { error } = await window.sb.from('student').update(payload).eq('studentID', studentID);
                if (error) throw new Error(error.message);
                if (typeof window.showToast === "function") window.showToast("Profile updated!", "success");
                if (typeof swal === "function") swal({ title: "Saved!", text: "Profile updated successfully.", icon: "success", button: "Awesome" });
                loadProfileData();
            } catch (err) {
                if (typeof window.showToast === "function") {
                    window.showToast(err.message || "An error occurred", "error");
                }
                if (typeof swal === "function") {
                    swal("Update Error", err.message || "Could not save profile changes.", "error");
                }
            } finally {
                if (submitBtn) {
                    submitBtn.disabled = false;
                    submitBtn.innerHTML = originalText;
                }
            }
        });
    }

    // Security Password Change
    if (passwordForm) {
        passwordForm.addEventListener("submit", async function (e) {
            e.preventDefault();
            const submitBtn = passwordForm.querySelector("button[type='submit']");
            const originalText = submitBtn ? submitBtn.innerHTML : "";

            const current_password = document.getElementById("current_password").value;
            const new_password = document.getElementById("new_password").value;
            const confirm_password = document.getElementById("confirm_password").value;

            if (new_password.length < 8) {
                if (typeof window.showToast === "function") {
                    window.showToast("New password must be at least 8 characters long.", "warning");
                }
                return;
            }

            if (new_password !== confirm_password) {
                if (typeof window.showToast === "function") {
                    window.showToast("New passwords do not match.", "error");
                }
                return;
            }

            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.innerHTML = '<i class="ri-loader-4-line ri-spin"></i> Updating password...';
            }

            try {
                if (!window.sb) throw new Error('Supabase not loaded');
                // Supabase Auth handles password change
                const { error } = await window.sb.auth.updateUser({ password: new_password });
                if (error) throw new Error(error.message);
                passwordForm.reset();
                if (typeof window.showToast === "function") window.showToast("Password updated successfully!", "success");
                if (typeof swal === "function") swal({ title: "Password Updated", text: "Your security credentials have been refreshed.", icon: "success", button: "OK" });
            } catch (err) {
                if (typeof window.showToast === "function") {
                    window.showToast(err.message || "Password update error", "error");
                }
                if (typeof swal === "function") {
                    swal("Error", err.message || "Could not update password.", "error");
                }
            } finally {
                if (submitBtn) {
                    submitBtn.disabled = false;
                    submitBtn.innerHTML = originalText;
                }
            }
        });
    }
}
