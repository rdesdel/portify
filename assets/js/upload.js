// upload.js - Interactive Certificate Upload with Drag & Drop & Live Previews

document.addEventListener("DOMContentLoaded", function () {
    const dropzone = document.getElementById("dropzone");
    const fileInput = document.getElementById("certificate_image");
    const previewCard = document.getElementById("file-preview-card");
    const previewThumb = document.getElementById("preview-thumbnail");
    const fileNameText = document.getElementById("file-name-text");
    const fileSizeText = document.getElementById("file-size-text");
    const removeFileBtn = document.getElementById("remove-file-btn");
    const promptBox = document.querySelector(".dropzone-prompt");
    const form = document.getElementById("certificate_form");
    const submitBtn = document.getElementById("upload-submit-btn");

    if (dropzone && fileInput) {
        // Drag over / leave effects
        ["dragenter", "dragover"].forEach((eventName) => {
            dropzone.addEventListener(eventName, (e) => {
                e.preventDefault();
                e.stopPropagation();
                dropzone.classList.add("dragover");
            });
        });

        ["dragleave", "drop"].forEach((eventName) => {
            dropzone.addEventListener(eventName, (e) => {
                e.preventDefault();
                e.stopPropagation();
                dropzone.classList.remove("dragover");
            });
        });

        // Drop event
        dropzone.addEventListener("drop", (e) => {
            const files = e.dataTransfer.files;
            if (files && files.length > 0) {
                fileInput.files = files;
                handleFileSelection(files[0]);
            }
        });

        // Change event from browse
        fileInput.addEventListener("change", (e) => {
            if (e.target.files && e.target.files[0]) {
                handleFileSelection(e.target.files[0]);
            }
        });

        // Remove selected file
        if (removeFileBtn) {
            removeFileBtn.addEventListener("click", (e) => {
                e.preventDefault();
                e.stopPropagation();
                clearFileSelection();
            });
        }
    }

    function formatBytes(bytes) {
        if (bytes === 0) return "0 Bytes";
        const k = 1024;
        const sizes = ["Bytes", "KB", "MB", "GB"];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
    }

    function handleFileSelection(file) {
        if (!file) return;

        // Valid extensions and MIME types
        const allowedExtensions = ["jpg", "jpeg", "png", "gif", "webp", "pdf", "doc", "docx"];
        const dangerousExtensions = ["php", "phtml", "php3", "php4", "php5", "exe", "sh", "bat", "js", "html", "py", "pl"];
        
        const fileName = file.name || "";
        const fileExt = fileName.split('.').pop().toLowerCase();

        // Check for double/malicious extensions
        const isDangerous = dangerousExtensions.some(ext => fileName.toLowerCase().includes(`.${ext}`));
        if (isDangerous || !allowedExtensions.includes(fileExt)) {
            if (typeof window.showToast === "function") {
                window.showToast("Unsupported file type. Only JPG, PNG, GIF, WEBP, PDF, and DOC/DOCX files are permitted.", "error");
            } else if (typeof swal === "function") {
                swal("Invalid File", "Only JPG, PNG, GIF, WEBP, PDF, and DOC/DOCX files are permitted.", "error");
            }
            clearFileSelection();
            return;
        }

        // Check file size (greater than 0, max 5MB)
        const maxSize = 5 * 1024 * 1024;
        if (file.size === 0) {
            if (typeof window.showToast === "function") {
                window.showToast("The selected file is empty.", "warning");
            }
            clearFileSelection();
            return;
        }

        if (file.size > maxSize) {
            if (typeof window.showToast === "function") {
                window.showToast("File size exceeds 5MB limit.", "error");
            } else if (typeof swal === "function") {
                swal("File Too Large", "Selected file exceeds the 5MB upload limit.", "warning");
            }
            clearFileSelection();
            return;
        }

        if (fileNameText) fileNameText.textContent = file.name;
        if (fileSizeText) fileSizeText.textContent = formatBytes(file.size);

        // Preview thumbnail for image files
        if (file.type.startsWith("image/")) {
            const reader = new FileReader();
            reader.onload = function (e) {
                if (previewThumb) previewThumb.src = e.target.result;
            };
            reader.readAsDataURL(file);
        } else if (fileExt === "pdf" || file.type === "application/pdf") {
            // Distinct PDF icon
            if (previewThumb) {
                previewThumb.src = "https://cdn-icons-png.flaticon.com/512/337/337946.png";
            }
        } else {
            // Word doc icon
            if (previewThumb) {
                previewThumb.src = "https://cdn-icons-png.flaticon.com/512/337/337932.png";
            }
        }

        if (promptBox) promptBox.style.display = "none";
        if (previewCard) previewCard.style.display = "flex";
    }

    function clearFileSelection() {
        if (fileInput) fileInput.value = "";
        if (previewCard) previewCard.style.display = "none";
        if (promptBox) promptBox.style.display = "flex";
        if (previewThumb) previewThumb.src = "";
    }

    // Form Submission
    if (form) {
        form.addEventListener("submit", async function (event) {
            event.preventDefault();

            const certificate_id = document.getElementById("certificate_id").value.trim() || (() => {
                const n = new Date();
                const dd = String(n.getDate()).padStart(2,'0');
                const mm = String(n.getMonth()+1).padStart(2,'0');
                const yyyy = n.getFullYear();
                const seq = String(Math.floor(Math.random()*90)+10);
                const id = `CERT${dd}${mm}${yyyy}${seq}`;
                document.getElementById("certificate_id").value = id;
                return id;
            })();
            const certificate_name = document.getElementById("certificate_name").value.trim();
            const issuing_organization = document.getElementById("issuing_organization").value.trim();
            const issued_date = document.getElementById("issued_date").value.trim();
            const certificate_file = fileInput ? fileInput.files[0] : null;

            if (!issuing_organization || !certificate_name || !issued_date) {
                if (typeof window.showToast === "function") {
                    window.showToast("Please fill in all required fields", "warning");
                }
                return;
            }

            if (!certificate_file) {
                if (typeof window.showToast === "function") {
                    window.showToast("Please choose or drop a certificate file", "warning");
                }
                return;
            }

            // Allowed file extensions & mime check
            const allowedExtensions = ["jpg", "jpeg", "png", "gif", "webp", "pdf", "doc", "docx"];
            const ext = (certificate_file.name || "").split('.').pop().toLowerCase();
            if (!allowedExtensions.includes(ext)) {
                if (typeof window.showToast === "function") {
                    window.showToast("Invalid file format. Upload JPG, PNG, PDF, or DOC.", "error");
                }
                return;
            }

            // Disable submit button while uploading
            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.innerHTML = `<span>Uploading...</span>`;
            }

            let formData = new FormData();
            formData.append("certificate_id", certificate_id);
            formData.append("certificate_name", certificate_name);
            formData.append("issuing_organization", issuing_organization);
            formData.append("issued_date", issued_date);
            formData.append("certificate_file", certificate_file);

            try {
                if (!window.sb) throw new Error('Supabase not loaded');

                let studentID = sessionStorage.getItem('username') || localStorage.getItem('username');
                if (!studentID) {
                    const { data: { session } } = await window.sb.auth.getSession();
                    if (session?.user?.email) {
                        const { data: found } = await window.sb
                            .from('student').select('studentID').eq('email', session.user.email).maybeSingle();
                        if (found) {
                            studentID = found.studentID;
                            sessionStorage.setItem('username', studentID);
                            localStorage.setItem('username', studentID);
                            sessionStorage.setItem('isLoggedIn', 'true');
                            localStorage.setItem('isLoggedIn', 'true');
                        }
                    }
                }
                if (!studentID) throw new Error('Please log in to upload certificates');

                // 1. Upload file to Supabase Storage
                const fileExt = certificate_file.name.split('.').pop().toLowerCase();
                const fileName = `${studentID}/${certificate_id}_${Date.now()}.${fileExt}`;

                const { data: uploadData, error: uploadError } = await window.sb.storage
                    .from('certificates')
                    .upload(fileName, certificate_file, { upsert: false });

                if (uploadError) throw new Error(uploadError.message);

                const { data: { publicUrl } } = window.sb.storage
                    .from('certificates')
                    .getPublicUrl(fileName);

                // 2. Insert certificate record into database
                const { error: insertError } = await window.sb.from('certificate').insert({
                    studentID:          studentID,
                    certificateName:    certificate_name,
                    hostOrg:            issuing_organization,
                    issueDate:          issued_date,
                    certificateFile:    publicUrl,
                    submitted_at:       new Date().toISOString(),
                    status:             'pending'
                });

                if (insertError) throw new Error(insertError.message);

                if (typeof window.showToast === "function") {
                    window.showToast("Certificate submitted successfully!", "success");
                }
                swal({
                    title: "Success!",
                    text: "Certificate uploaded successfully!",
                    icon: "success",
                    buttons: { confirm: { text: "OK", className: "swal-button swal-ok" } }
                }).then(() => { window.location.href = "/upload"; });
            } catch (error) {
                if (typeof window.showToast === "function") {
                    window.showToast(error.message || "An unknown error occurred", "error");
                }
                swal({
                    title: "Error!",
                    text: error.message || "An unknown error occurred",
                    icon: "error",
                    buttons: { confirm: { text: "OK", className: "swal-button swal-ok" } }
                });
            } finally {
                if (submitBtn) {
                    submitBtn.disabled = false;
                    submitBtn.innerHTML = `<span>Upload Certificate</span>`;
                }
            }
        });
    }
});