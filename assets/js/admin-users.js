document.addEventListener('DOMContentLoaded', function() {
    let allUsers = [];
    let currentFilteredUsers = [];
    let currentPage = 1;
    let pageSize = 25;

    function renderUsers() {
        const tableBody = document.querySelector('.user-table tbody');
        if (!tableBody) return;

        tableBody.innerHTML = '';

        const totalItems = currentFilteredUsers.length;
        const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
        if (currentPage > totalPages) currentPage = totalPages;
        if (currentPage < 1) currentPage = 1;

        // Update pagination indicators
        const rangeEl = document.getElementById('userPaginationRange');
        const totalEl = document.getElementById('userPaginationTotal');
        const indicatorEl = document.getElementById('userPageIndicator');
        const prevBtn = document.getElementById('userPrevPage');
        const nextBtn = document.getElementById('userNextPage');

        if (totalItems === 0) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="9" style="text-align: center; padding: 48px 16px;">
                        <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; color: var(--text-muted, #64748b);">
                            <span class="material-icons-outlined" style="font-size: 48px; opacity: 0.6; margin-bottom: 8px;">person_search</span>
                            <p style="margin: 0; font-size: 15px; font-weight: 500; color: var(--text-secondary, #475569);">No students found matching your criteria</p>
                            <p style="margin: 4px 0 0; font-size: 13px;">Try adjusting your search query or clear the active filters.</p>
                        </div>
                    </td>
                </tr>
            `;
            if (rangeEl) rangeEl.textContent = '0-0';
            if (totalEl) totalEl.textContent = '0';
            if (indicatorEl) indicatorEl.textContent = 'Page 1 of 1';
            if (prevBtn) prevBtn.disabled = true;
            if (nextBtn) nextBtn.disabled = true;
            return;
        }

        const startIndex = (currentPage - 1) * pageSize;
        const endIndex = Math.min(startIndex + pageSize, totalItems);
        const pagedUsers = currentFilteredUsers.slice(startIndex, endIndex);

        if (rangeEl) rangeEl.textContent = `${startIndex + 1}-${endIndex}`;
        if (totalEl) totalEl.textContent = totalItems.toLocaleString();
        if (indicatorEl) indicatorEl.textContent = `Page ${currentPage} of ${totalPages}`;
        if (prevBtn) prevBtn.disabled = (currentPage <= 1);
        if (nextBtn) nextBtn.disabled = (currentPage >= totalPages);

        pagedUsers.forEach(user => {
            const row = tableBody.insertRow();
            row.className = 'user-triage-row';

            const firstNameCell = row.insertCell();
            const middleNameCell = row.insertCell();
            const lastNameCell = row.insertCell();
            const courseCell = row.insertCell();
            const yearCell = row.insertCell();
            const sectionCell = row.insertCell();
            const idNumberCell = row.insertCell();
            const emailCell = row.insertCell();
            const actionsCell = row.insertCell();

            firstNameCell.className = 'cell-user-fname';
            firstNameCell.setAttribute('data-label', 'First Name');
            firstNameCell.textContent = user.fName;

            middleNameCell.className = 'cell-user-mname';
            middleNameCell.setAttribute('data-label', 'Middle Name');
            middleNameCell.textContent = user.mName || '';

            lastNameCell.className = 'cell-user-lname';
            lastNameCell.setAttribute('data-label', 'Last Name');
            lastNameCell.textContent = user.lName;

            courseCell.className = 'cell-user-course';
            courseCell.setAttribute('data-label', 'Course');
            courseCell.textContent = user.course;

            yearCell.className = 'cell-user-year';
            yearCell.setAttribute('data-label', 'Year');
            yearCell.textContent = user.year;

            sectionCell.className = 'cell-user-section';
            sectionCell.setAttribute('data-label', 'Section');
            sectionCell.textContent = user.section;

            idNumberCell.className = 'cell-user-id';
            idNumberCell.setAttribute('data-label', 'Student ID');
            idNumberCell.innerHTML = `<strong>${escapeHtml(user.studentID)}</strong>`;

            emailCell.className = 'cell-user-email';
            emailCell.setAttribute('data-label', 'Email');
            emailCell.textContent = user.email;

            // Action buttons
            actionsCell.className = 'cell-user-actions';
            actionsCell.setAttribute('data-label', 'Actions');

            const viewButton = document.createElement('button');
            viewButton.textContent = 'View';
            viewButton.className = 'action-btn view';
            viewButton.style.cssText = 'background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; margin-right: 4px;';
            viewButton.addEventListener('click', () => {
                openStudentViewModal(user);
            });

            const editButton = document.createElement('button');
            editButton.textContent = 'Edit';
            editButton.className = 'action-btn edit';
            editButton.addEventListener('click', () => {
                document.getElementById('edit-studentID').value = user.studentID;
                document.getElementById('edit-fName').value = user.fName;
                document.getElementById('edit-mName').value = user.mName || '';
                document.getElementById('edit-lName').value = user.lName;
                document.getElementById('edit-course').value = user.course;
                document.getElementById('edit-year').value = user.year;
                document.getElementById('edit-section').value = user.section;
                document.getElementById('edit-email').value = user.email;
                document.getElementById('edit-password').value = '';
                
                document.getElementById('editUserModal').style.display = 'block';
            });

            const deleteButton = document.createElement('button');
            deleteButton.textContent = 'Delete';
            deleteButton.className = 'action-btn delete';
            deleteButton.addEventListener('click', () => {
                document.getElementById('delete-studentID').value = user.studentID;
                document.getElementById('delete-userName').textContent = user.fName + ' ' + user.lName;
                document.getElementById('deleteUserModal').style.display = 'block';
            });

            actionsCell.appendChild(viewButton);
            actionsCell.appendChild(editButton);
            actionsCell.appendChild(deleteButton);
        });
    }

    function openStudentViewModal(user) {
        const modal = document.getElementById('viewStudentModal');
        if (!modal) return;

        const initials = ((user.fName ? user.fName[0] : '') + (user.lName ? user.lName[0] : '')).toUpperCase() || 'ST';
        const fullName = [user.fName, user.mName, user.lName].filter(Boolean).join(' ');

        const avatarEl = document.getElementById('viewStudentAvatar');
        const nameEl = document.getElementById('viewStudentFullName');
        const idBadgeEl = document.getElementById('viewStudentIDBadge');
        const emailEl = document.getElementById('viewStudentEmail');
        const courseEl = document.getElementById('viewStudentCourse');
        const yearSecEl = document.getElementById('viewStudentYearSec');
        const regDateEl = document.getElementById('viewStudentRegDate');

        if (avatarEl) avatarEl.textContent = initials;
        if (nameEl) nameEl.textContent = fullName;
        if (idBadgeEl) idBadgeEl.textContent = user.studentID || 'N/A';
        if (emailEl) emailEl.textContent = user.email || 'N/A';
        if (courseEl) courseEl.textContent = user.course || 'N/A';
        if (yearSecEl) yearSecEl.textContent = `${user.year ? 'Year ' + user.year : ''} - Section ${user.section || 'N/A'}`;
        if (regDateEl) regDateEl.textContent = user.created_at || 'Standard Student Account';

        modal.style.display = 'block';
    }

    function escapeHtml(str) {
        if (!str) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    const searchInput = document.querySelector('.user-search');
    const courseSelect = document.getElementById('filterCourse');
    const yearSelect = document.getElementById('filterYear');
    const sectionSelect = document.getElementById('filterSection');
    const resetFiltersBtn = document.getElementById('resetFiltersBtn');
    const exportCsvBtn = document.getElementById('exportCsvBtn');

    function populateFilterOptions(users) {
        if (!users || !users.length) return;

        const courses = [...new Set(users.map(u => (u.course || '').trim()).filter(Boolean))].sort();
        const years = [...new Set(users.map(u => (u.year || '').toString().trim()).filter(Boolean))].sort();
        const sections = [...new Set(users.map(u => (u.section || '').trim()).filter(Boolean))].sort();

        if (courseSelect) {
            courseSelect.innerHTML = '<option value="">All Courses</option>';
            courses.forEach(c => {
                const opt = document.createElement('option');
                opt.value = c;
                opt.textContent = c;
                courseSelect.appendChild(opt);
            });
        }

        if (yearSelect) {
            yearSelect.innerHTML = '<option value="">All Years</option>';
            years.forEach(y => {
                const opt = document.createElement('option');
                opt.value = y;
                opt.textContent = y.toLowerCase().includes('year') ? y : `Year ${y}`;
                yearSelect.appendChild(opt);
            });
        }

        if (sectionSelect) {
            sectionSelect.innerHTML = '<option value="">All Sections</option>';
            sections.forEach(s => {
                const opt = document.createElement('option');
                opt.value = s;
                opt.textContent = `Section ${s}`;
                sectionSelect.appendChild(opt);
            });
        }
    }

    function applyFilters() {
        const term = (searchInput ? searchInput.value.trim().toLowerCase() : '');
        const selectedCourse = courseSelect ? courseSelect.value : '';
        const selectedYear = yearSelect ? yearSelect.value : '';
        const selectedSection = sectionSelect ? sectionSelect.value : '';

        currentFilteredUsers = allUsers.filter(user => {
            // Search text match
            if (term) {
                const searchableText = [
                    user.fName,
                    user.mName,
                    user.lName,
                    user.course,
                    user.year,
                    user.section,
                    user.studentID,
                    user.email
                ].join(' ').toLowerCase();

                if (!searchableText.includes(term)) {
                    return false;
                }
            }

            // Course match
            if (selectedCourse && (user.course || '').trim() !== selectedCourse) {
                return false;
            }

            // Year match
            if (selectedYear && String(user.year || '').trim() !== selectedYear) {
                return false;
            }

            // Section match
            if (selectedSection && (user.section || '').trim() !== selectedSection) {
                return false;
            }

            return true;
        });

        currentPage = 1;
        renderUsers();
    }

    // Pagination Listeners
    const prevPageBtn = document.getElementById('userPrevPage');
    const nextPageBtn = document.getElementById('userNextPage');
    const pageSizeSelect = document.getElementById('userPageSize');

    if (prevPageBtn) {
        prevPageBtn.addEventListener('click', () => {
            if (currentPage > 1) {
                currentPage--;
                renderUsers();
            }
        });
    }

    if (nextPageBtn) {
        nextPageBtn.addEventListener('click', () => {
            const totalPages = Math.max(1, Math.ceil(currentFilteredUsers.length / pageSize));
            if (currentPage < totalPages) {
                currentPage++;
                renderUsers();
            }
        });
    }

    if (pageSizeSelect) {
        pageSizeSelect.addEventListener('change', (e) => {
            pageSize = parseInt(e.target.value, 10) || 25;
            currentPage = 1;
            renderUsers();
        });
    }

    function exportToCSV(users) {
        if (!users || !users.length) {
            if (window.showToast) {
                window.showToast('No student records to export matching your current filters.', 'warning');
            } else {
                alert('No student records to export matching your current filters.');
            }
            return;
        }

        // CSV Header
        const headers = ['Student ID', 'First Name', 'Middle Name', 'Last Name', 'Course', 'Year', 'Section', 'Email', 'Date Registered'];

        // Format CSV rows safely handling quotes and commas
        const formatField = (val) => {
            if (val === null || val === undefined) return '""';
            const str = String(val).replace(/"/g, '""');
            return `"${str}"`;
        };

        const rows = users.map(u => [
            formatField(u.studentID),
            formatField(u.fName),
            formatField(u.mName || ''),
            formatField(u.lName),
            formatField(u.course),
            formatField(u.year),
            formatField(u.section),
            formatField(u.email),
            formatField(u.created_at || '')
        ].join(','));

        const csvContent = '\uFEFF' + [headers.map(h => `"${h}"`).join(','), ...rows].join('\r\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        
        const timestamp = new Date().toISOString().slice(0, 10);
        const link = document.createElement('a');
        link.setAttribute('href', url);
        link.setAttribute('download', `portify_students_${timestamp}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    }

    if (searchInput) searchInput.addEventListener('input', applyFilters);
    if (courseSelect) courseSelect.addEventListener('change', applyFilters);
    if (yearSelect) yearSelect.addEventListener('change', applyFilters);
    if (sectionSelect) sectionSelect.addEventListener('change', applyFilters);

    if (resetFiltersBtn) {
        resetFiltersBtn.addEventListener('click', () => {
            if (searchInput) searchInput.value = '';
            if (courseSelect) courseSelect.value = '';
            if (yearSelect) yearSelect.value = '';
            if (sectionSelect) sectionSelect.value = '';
            applyFilters();
        });
    }

    if (exportCsvBtn) {
        exportCsvBtn.addEventListener('click', () => {
            exportToCSV(currentFilteredUsers.length || (searchInput && searchInput.value) || (courseSelect && courseSelect.value) ? currentFilteredUsers : allUsers);
        });
    }

    // Render skeleton rows initially
    const initialTbody = document.querySelector('.user-table tbody');
    if (initialTbody) {
        let skeletonHtml = '';
        for (let i = 0; i < 6; i++) {
            skeletonHtml += `
                <tr class="table-skeleton-row">
                    <td><div class="skeleton-pill w-sm"></div></td>
                    <td><div class="skeleton-pill w-xs"></div></td>
                    <td><div class="skeleton-pill w-sm"></div></td>
                    <td><div class="skeleton-pill w-md"></div></td>
                    <td><div class="skeleton-pill w-xs"></div></td>
                    <td><div class="skeleton-pill w-xs"></div></td>
                    <td><div class="skeleton-pill w-md"></div></td>
                    <td><div class="skeleton-pill w-lg"></div></td>
                    <td><div class="skeleton-pill w-sm"></div></td>
                </tr>
            `;
        }
        initialTbody.innerHTML = skeletonHtml;
    }

    if (!window.sb) { console.warn('Supabase not loaded'); return; }
    window.sb.from('student')
      .select('fName, mName, lName, course, year, section, studentID, email, created_at')
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) throw error;
        const users = data || [];
        allUsers = users;
        currentFilteredUsers = [...allUsers];
        currentPage = 1;
        populateFilterOptions(allUsers);
        renderUsers();
        try { localStorage.setItem('portify_admin_users_cache', JSON.stringify(users)); } catch(e) {}
      })
      .catch(error => {
        console.error('Error fetching users:', error);
        try {
            const cached = JSON.parse(localStorage.getItem('portify_admin_users_cache') || 'null');
            if (cached && cached.length > 0) {
                allUsers = cached; currentFilteredUsers = [...allUsers]; currentPage = 1;
                populateFilterOptions(allUsers); renderUsers();
                if (typeof window.PortifyOffline !== 'undefined') window.PortifyOffline.showOfflineBanner();
                return;
            }
        } catch(ce) {}
        const tableBody = document.querySelector('.user-table tbody');
        if (tableBody) tableBody.innerHTML = `<tr><td colspan="9" style="text-align:center;padding:32px;color:${navigator.onLine?'#ef4444':'#f59e0b'};">${navigator.onLine?'Failed to load user records.':'You are offline.'}</td></tr>`;
      });
      
    // Edit Form Submission
    document.getElementById('editUserForm').addEventListener('submit', function(e) {
        e.preventDefault();
        
        const submitBtn = this.querySelector('button[type="submit"]');
        const origText = submitBtn ? submitBtn.innerHTML : 'Save Changes';
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.innerHTML = '<span class="material-icons-outlined" style="font-size: 16px; vertical-align: middle; animation: spin 1s linear infinite;">refresh</span> Saving...';
        }

        if (!window.sb) { if (window.showToast) window.showToast('Supabase not loaded', 'error'); return; }
        const fd = new FormData(this);
        const updateData = {};
        ['fName','mName','lName','course','year','section','email'].forEach(k => { if (fd.get('edit-'+k)||fd.get(k)) updateData[k] = fd.get('edit-'+k)||fd.get(k); });
        const studentID = fd.get('edit-studentID') || fd.get('studentID');

        window.sb.from('student').update(updateData).eq('studentID', studentID)
        .then(({ error }) => {
            if (error) { if (window.showToast) window.showToast('Error: ' + error.message, 'error'); if (submitBtn) { submitBtn.disabled = false; submitBtn.innerHTML = origText; } }
            else {
                if (window.logAudit) window.logAudit('USER_UPDATED', `Updated student ${studentID}.`);
                if (window.showToast) window.showToast('User updated successfully!', 'success');
                document.getElementById('editUserModal').style.display = 'none';
                setTimeout(() => window.location.reload(), 1000);
            }
        })
        .catch(err => { if (window.showToast) window.showToast('An error occurred.', 'error'); if (submitBtn) { submitBtn.disabled = false; submitBtn.innerHTML = origText; } });
    });

    // Delete Form Submission
    document.getElementById('deleteUserForm').addEventListener('submit', function(e) {
        e.preventDefault();
        
        const submitBtn = document.getElementById('deleteUserSubmitBtn') || this.querySelector('button[type="submit"]');
        const origBtnText = submitBtn ? submitBtn.innerHTML : 'Delete';
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.innerHTML = '<span class="material-icons-outlined" style="font-size: 16px; vertical-align: middle; animation: spin 1s linear infinite;">refresh</span> Deleting...';
        }

        if (!window.sb) { if (window.showToast) window.showToast('Supabase not loaded', 'error'); return; }
        const fd = new FormData(this);
        const studentID = fd.get('delete-studentID') || fd.get('studentID');

        window.sb.from('certificate').delete().eq('studentID', studentID)
        .then(() => window.sb.from('event_participation').delete().eq('studentID', studentID))
        .then(() => window.sb.from('student').delete().eq('studentID', studentID))
        .then(({ error }) => {
            if (error) { if (window.showToast) window.showToast('Error: ' + error.message, 'error'); if (submitBtn) { submitBtn.disabled = false; submitBtn.innerHTML = origBtnText; } }
            else {
                if (window.logAudit) window.logAudit('USER_DELETED', `Deleted student ${studentID} and all associated records.`);
                if (window.showToast) window.showToast('User deleted successfully!', 'success');
                document.getElementById('deleteUserModal').style.display = 'none';
                setTimeout(() => window.location.reload(), 1000);
            }
        })
        .catch(err => { if (window.showToast) window.showToast('An error occurred.', 'error'); if (submitBtn) { submitBtn.disabled = false; submitBtn.innerHTML = origBtnText; } });
    });

    // Close Modals
    const modals = document.querySelectorAll('.modal');
    const closeBtns = document.querySelectorAll('.close-btn');

    closeBtns.forEach(btn => {
        btn.onclick = function() {
            this.closest('.modal').style.display = "none";
        }
    });

    window.onclick = function(event) {
        modals.forEach(modal => {
            if (event.target == modal) {
                modal.style.display = "none";
            }
        });
    }
  });

window.togglePasswordVisibility = function() {
    const passwordInput = document.getElementById('edit-password');
    const toggleIcon = document.querySelector('.toggle-password');
    
    if (passwordInput.type === 'password') {
        passwordInput.type = 'text';
        toggleIcon.textContent = 'visibility';
    } else {
        passwordInput.type = 'password';
        toggleIcon.textContent = 'visibility_off';
    }
}
