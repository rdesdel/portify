document.addEventListener("DOMContentLoaded", function() {
    const apiBase = window.PORTIFY_API_BASE || '';
    let organizersList = [];
    let deleteOrgId = null;

    const tableBody = document.getElementById("organizerTableBody");
    const searchInput = document.getElementById("organizerSearchInput");
    const addModal = document.getElementById("addOrganizerModal");
    const editModal = document.getElementById("editOrganizerModal");
    const deleteModal = document.getElementById("deleteOrganizerModal");

    // Modal toggles
    document.getElementById("openAddOrganizerModalBtn").addEventListener("click", () => {
        document.getElementById("addOrganizerForm").reset();
        addModal.style.display = "block";
    });
    document.getElementById("closeAddOrganizerModal").addEventListener("click", () => addModal.style.display = "none");
    document.getElementById("closeEditOrganizerModal").addEventListener("click", () => editModal.style.display = "none");
    document.getElementById("closeDeleteOrganizerModal").addEventListener("click", () => deleteModal.style.display = "none");
    document.getElementById("cancelDeleteOrgBtn").addEventListener("click", () => deleteModal.style.display = "none");

    window.addEventListener("click", (e) => {
        if (e.target === addModal) addModal.style.display = "none";
        if (e.target === editModal) editModal.style.display = "none";
        if (e.target === deleteModal) deleteModal.style.display = "none";
    });

    let currentFilteredList = [];
    let orgCurrentPage = 1;
    let orgPageSize = 10;

    // Fetch organizers
    async function loadOrganizers() {
        if (tableBody) {
            let skeletonHtml = '';
            for (let i = 0; i < 5; i++) {
                skeletonHtml += `
                    <tr class="table-skeleton-row">
                        <td><div class="skeleton-pill w-sm"></div></td>
                        <td><div class="skeleton-pill w-md"></div></td>
                        <td><div class="skeleton-pill w-lg"></div></td>
                        <td><div class="skeleton-pill w-md"></div></td>
                        <td><div class="skeleton-pill w-xs"></div></td>
                        <td><div class="skeleton-pill w-xs"></div></td>
                        <td><div class="skeleton-pill w-sm"></div></td>
                    </tr>
                `;
            }
            tableBody.innerHTML = skeletonHtml;
        }

        try {
            if (!window.sb) throw new Error('Supabase not loaded');
            const { data, error } = await window.sb
                .from('organizer')
                .select('organizerID, fName, mName, lName, email, organization, status, date_created')
                .order('date_created', { ascending: false });

            if (error) throw error;
            organizersList = data || [];
            applyOrganizerFilter();
            try { localStorage.setItem('portify_admin_organizers_cache', JSON.stringify(organizersList)); } catch(e) {}
        } catch (e) {
            // Try cached data
            try {
                const cached = JSON.parse(localStorage.getItem('portify_admin_organizers_cache') || 'null');
                if (cached && cached.length > 0) {
                    organizersList = cached;
                    applyOrganizerFilter();
                    if (typeof window.PortifyOffline !== 'undefined') window.PortifyOffline.showOfflineBanner();
                    return;
                }
            } catch(ce) {}
            tableBody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: ${navigator.onLine ? 'red' : '#f59e0b'};">${navigator.onLine ? 'Network error loading organizers' : 'You are offline. No cached organizer data.'}</td></tr>`;
        }
    }

    function applyOrganizerFilter() {
        const q = searchInput ? searchInput.value.toLowerCase().trim() : '';
        const statusFilter = document.getElementById("filterOrgStatus") ? document.getElementById("filterOrgStatus").value.toLowerCase() : '';

        currentFilteredList = organizersList.filter(o => {
            if (q) {
                const matchSearch = (o.organizerID && o.organizerID.toLowerCase().includes(q)) ||
                    (o.fName && o.fName.toLowerCase().includes(q)) ||
                    (o.lName && o.lName.toLowerCase().includes(q)) ||
                    (o.email && o.email.toLowerCase().includes(q)) ||
                    (o.organization && o.organization.toLowerCase().includes(q));
                if (!matchSearch) return false;
            }

            if (statusFilter) {
                const orgStatus = (o.status || 'active').toLowerCase();
                if (orgStatus !== statusFilter) return false;
            }

            return true;
        });
        orgCurrentPage = 1;
        renderOrganizersPage();
    }

    function renderOrganizersPage() {
        const total = currentFilteredList.length;
        const totalPages = Math.max(1, Math.ceil(total / orgPageSize));
        if (orgCurrentPage > totalPages) orgCurrentPage = totalPages;

        const startIndex = (orgCurrentPage - 1) * orgPageSize;
        const endIndex = Math.min(startIndex + orgPageSize, total);
        const pageItems = currentFilteredList.slice(startIndex, endIndex);

        // Update pagination UI elements
        const rangeEl = document.getElementById("orgPaginationRange");
        const totalEl = document.getElementById("orgPaginationTotal");
        const indicatorEl = document.getElementById("orgPageIndicator");
        const prevBtn = document.getElementById("orgPrevPage");
        const nextBtn = document.getElementById("orgNextPage");

        if (rangeEl) rangeEl.textContent = total > 0 ? `${startIndex + 1}-${endIndex}` : '0-0';
        if (totalEl) totalEl.textContent = total;
        if (indicatorEl) indicatorEl.textContent = `Page ${orgCurrentPage} of ${totalPages}`;
        if (prevBtn) prevBtn.disabled = orgCurrentPage <= 1;
        if (nextBtn) nextBtn.disabled = orgCurrentPage >= totalPages;

        if (!pageItems || pageItems.length === 0) {
            tableBody.innerHTML = `
                <tr class="empty-state-row">
                    <td colspan="7" style="text-align: center; padding: 0;">
                        <div class="table-empty-state">
                            <span class="material-icons-outlined">groups</span>
                            <h4>No Organizers Found</h4>
                            <p>No organizer accounts match your query or filter criteria.</p>
                        </div>
                    </td>
                </tr>
            `;
            return;
        }

        tableBody.innerHTML = pageItems.map(org => {
            const fullName = `${org.fName} ${org.mName || ''} ${org.lName}`.replace(/\s+/g, ' ');
            const isSuspended = org.status === 'suspended';
            const statusBadge = isSuspended
                ? `<span class="badge" style="background:#fee2e2; color:#991b1b; padding:4px 8px; border-radius:4px; font-size:12px; font-weight:600;">Suspended</span>`
                : `<span class="badge" style="background:#dcfce7; color:#166534; padding:4px 8px; border-radius:4px; font-size:12px; font-weight:600;">Active</span>`;

            return `
                <tr class="org-triage-row">
                    <td class="cell-org-id" data-label="Organizer ID" style="font-weight: 600;">${escapeHtml(org.organizerID)}</td>
                    <td class="cell-org-name" data-label="Name" style="font-weight: 500;">${escapeHtml(fullName)}</td>
                    <td class="cell-org-email" data-label="Email">${escapeHtml(org.email)}</td>
                    <td class="cell-org-group" data-label="Organization">${escapeHtml(org.organization)}</td>
                    <td class="cell-org-events" data-label="Events Created"><strong style="color: var(--accent-blue);">${org.total_events || 0}</strong> events</td>
                    <td class="cell-org-status" data-label="Status">${statusBadge}</td>
                    <td class="cell-org-actions" data-label="Actions">
                        <button class="action-btn view" onclick="window.viewOrganizerActivity('${escapeHtml(org.organizerID)}')" title="View Activity" style="background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; margin-right: 4px;">Activity</button>
                        <button class="action-btn edit" onclick="window.openEditOrg('${escapeHtml(org.organizerID)}')" title="Edit">Edit</button>
                        <button class="action-btn delete" onclick="window.confirmDeleteOrg('${escapeHtml(org.organizerID)}')" title="Delete">Delete</button>
                    </td>
                </tr>
            `;
        }).join('');
    }

    function setupOrganizerPagination() {
        const pageSizeSelect = document.getElementById("orgPageSize");
        const prevBtn = document.getElementById("orgPrevPage");
        const nextBtn = document.getElementById("orgNextPage");

        if (pageSizeSelect) {
            pageSizeSelect.addEventListener("change", function () {
                orgPageSize = parseInt(this.value, 10) || 10;
                orgCurrentPage = 1;
                renderOrganizersPage();
            });
        }

        if (prevBtn) {
            prevBtn.addEventListener("click", () => {
                if (orgCurrentPage > 1) {
                    orgCurrentPage--;
                    renderOrganizersPage();
                }
            });
        }

        if (nextBtn) {
            nextBtn.addEventListener("click", () => {
                const totalPages = Math.ceil(currentFilteredList.length / orgPageSize);
                if (orgCurrentPage < totalPages) {
                    orgCurrentPage++;
                    renderOrganizersPage();
                }
            });
        }
    }

    setupOrganizerPagination();

    function escapeHtml(str) {
        if (!str) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    // Search filter & Status filter
    if (searchInput) {
        searchInput.addEventListener("input", function() {
            applyOrganizerFilter();
        });
    }

    const statusFilterSelect = document.getElementById("filterOrgStatus");
    if (statusFilterSelect) {
        statusFilterSelect.addEventListener("change", function() {
            applyOrganizerFilter();
        });
    }

    // Add Organizer Submit — Supabase Auth signUp + organizer table insert
    document.getElementById("addOrganizerForm").addEventListener("submit", async function(e) {
        e.preventDefault();
        const formData = new FormData(this);
        const json = Object.fromEntries(formData.entries());

        try {
            const sb = window.sb;
            if (!sb) throw new Error('Supabase not initialised');

            // Generate ORG + DDMMYYYY + 2-digit sequence (e.g. ORG1102202601)
            const now = new Date();
            const dd   = String(now.getDate()).padStart(2, '0');
            const mm   = String(now.getMonth() + 1).padStart(2, '0');
            const yyyy = now.getFullYear();
            const seq  = String(Math.floor(Math.random() * 90) + 10); // 10–99
            const generatedOrgID = `ORG${dd}${mm}${yyyy}${seq}`;
            const organizerID = (json.organizerID && json.organizerID.trim()) ? json.organizerID.trim() : generatedOrgID;

            // 1. Create auth user via signUp (anon key — admin API requires service role)
            const { data: su, error: signUpError } = await sb.auth.signUp({ email: json.email, password: json.password });
            if (signUpError) throw signUpError;

            // 2. Insert into organizer table
            const insertPayload = {
                organizerID,
                fName: json.fName,
                mName: json.mName || null,
                lName: json.lName,
                email: json.email,
                organization: json.organization,
                password: 'supabase_auth',
                status: 'active',
            };

            const { error: insertError } = await sb.from('organizer').insert(insertPayload);
            if (insertError) throw insertError;

            if (window.logAudit) window.logAudit('ORGANIZER_CREATED', `Created organizer ${organizerID} (${json.fName} ${json.lName}).`);

            addModal.style.display = "none";
            swal("Created", `Organizer account created successfully!\nID: ${organizerID}`, "success");
            loadOrganizers();
        } catch (err) {
            console.error("Add organizer error:", err);
            swal("Error", err.message || "Failed to create organizer", "error");
        }
    });

    // Edit Organizer Opener
    window.openEditOrg = function(orgId) {
        const org = organizersList.find(o => o.organizerID === orgId);
        if (!org) return;

        document.getElementById("editOrganizerId").value = org.organizerID;
        document.getElementById("editFName").value = org.fName || '';
        document.getElementById("editMName").value = org.mName || '';
        document.getElementById("editLName").value = org.lName || '';
        document.getElementById("editEmail").value = org.email || '';
        document.getElementById("editOrganization").value = org.organization || '';
        document.getElementById("editStatus").value = org.status || 'active';
        document.getElementById("editPassword").value = '';

        editModal.style.display = "block";
    };

    // Edit Organizer Submit — Supabase update
    document.getElementById("editOrganizerForm").addEventListener("submit", async function(e) {
        e.preventDefault();
        const formData = new FormData(this);
        const json = Object.fromEntries(formData.entries());

        try {
            const sb = window.sb;
            if (!sb) throw new Error('Supabase not initialised');

            const updatePayload = {
                fName: json.fName,
                mName: json.mName || null,
                lName: json.lName,
                email: json.email,
                organization: json.organization,
                status: json.status,
            };

            const { error: updateError } = await sb
                .from('organizer')
                .update(updatePayload)
                .eq('organizerID', json.organizerID);

            if (updateError) throw updateError;

            if (window.logAudit) window.logAudit('ORGANIZER_UPDATED', `Updated organizer ${json.organizerID}.`);
            editModal.style.display = "none";
            swal("Updated", "Organizer updated successfully!", "success");
            loadOrganizers();
        } catch (err) {
            console.error("Update organizer error:", err);
            swal("Error", err.message || "Failed to update organizer", "error");
        }
    });

    // Delete Organizer
    window.confirmDeleteOrg = function(orgId) {
        deleteOrgId = orgId;
        deleteModal.style.display = "block";
    };

    document.getElementById("confirmDeleteOrgBtn").addEventListener("click", async function() {
        if (!deleteOrgId) return;

        const btn = this;
        const origText = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<span class="material-icons-outlined" style="font-size: 16px; vertical-align: middle; animation: spin 1s linear infinite;">refresh</span> Deleting...';

        try {
            if (!window.sb) throw new Error('Supabase not loaded');
            const { error } = await window.sb.from('organizer').delete().eq('organizerID', deleteOrgId);
            deleteModal.style.display = "none";
            if (error) throw new Error(error.message);
            if (window.logAudit) window.logAudit('ORGANIZER_DELETED', `Deleted organizer ${deleteOrgId}.`);
            if (window.showToast) window.showToast("Organizer deleted successfully.", "success");
            else swal("Deleted", "Organizer deleted.", "success");
            loadOrganizers();
        } catch (err) {
            deleteModal.style.display = "none";
            if (window.showToast) {
                window.showToast("Network error occurred while deleting organizer.", "error");
            } else if (typeof swal === "function") {
                swal("Error", "Network error occurred", "error");
            }
        } finally {
            btn.disabled = false;
            btn.innerHTML = origText;
            deleteOrgId = null;
        }
    });

    // Organizer Activity Modal logic
    const activityModal = document.getElementById("orgActivityModal");
    const closeActivityModalBtn = document.getElementById("closeOrgActivityModal");
    const closeActivityBtn = document.getElementById("closeOrgActivityBtn");

    if (closeActivityModalBtn) closeActivityModalBtn.addEventListener("click", () => activityModal.style.display = "none");
    if (closeActivityBtn) closeActivityBtn.addEventListener("click", () => activityModal.style.display = "none");

    window.addEventListener("click", (e) => {
        if (e.target === activityModal) activityModal.style.display = "none";
    });

    window.viewOrganizerActivity = async function(orgId) {
        if (!activityModal) return;

        const nameEl = document.getElementById("orgActivityName");
        const orgEl = document.getElementById("orgActivityOrg");
        const eventsCountEl = document.getElementById("orgActivityTotalEvents");
        const attendeesCountEl = document.getElementById("orgActivityTotalAttendees");
        const eventsListEl = document.getElementById("orgActivityEventsList");

        eventsListEl.innerHTML = '<div style="text-align: center; padding: 24px; color: #94a3b8; font-size: 13px;">Loading events...</div>';
        activityModal.style.display = "block";

        try {
            if (!window.sb) throw new Error('Supabase not loaded');

            const { data: org, error: orgErr } = await window.sb.from('organizer').select('organizerID, fName, mName, lName, email, organization').eq('organizerID', orgId).single();
            if (orgErr || !org) { eventsListEl.innerHTML = '<div style="text-align:center;padding:20px;color:#ef4444;">Organizer not found.</div>'; return; }

            const { data: events } = await window.sb.from('event')
                .select('eventID, eventName, dateEvent, venue, event_participation(count)')
                .eq('organizerID', orgId).order('dateEvent', { ascending: false });

            const flatEvents = (events || []).map(e => ({ ...e, total_attendees: e.event_participation?.[0]?.count || 0, event_participation: undefined }));
            const totalAttendees = flatEvents.reduce((s, e) => s + e.total_attendees, 0);

            const data = { organizer: org, events: flatEvents, summary: { total_events: flatEvents.length, total_attendees: totalAttendees } };
            const summary = data.summary || {};

            nameEl.textContent = `${org.fName} ${org.mName || ''} ${org.lName}`.replace(/\s+/g, ' ');
            orgEl.textContent = `${org.organization || 'Independent Organizer'} • ${org.email}`;
            eventsCountEl.textContent = summary.total_events || 0;
            attendeesCountEl.textContent = summary.total_attendees || 0;

            if (!events.length) {
                eventsListEl.innerHTML = `
                    <div style="text-align: center; padding: 30px; color: #94a3b8; font-size: 13px;">
                        This organizer has not created any events yet.
                    </div>
                `;
                return;
            }

            eventsListEl.innerHTML = events.map(ev => `
                <div style="display: flex; align-items: center; justify-content: space-between; padding: 10px 14px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px;">
                    <div style="min-width: 0;">
                        <strong style="font-size: 13.5px; color: #1e293b; display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                            ${escapeHtml(ev.eventName || ev.title || 'Untitled Event')}
                        </strong>
                        <span style="font-size: 12px; color: #64748b;">
                            ${escapeHtml(ev.dateEvent || 'TBA')} • ${escapeHtml(ev.venue || 'No venue specified')}
                        </span>
                    </div>
                    <div style="text-align: right; flex-shrink: 0; margin-left: 14px;">
                        <span style="font-size: 12px; font-weight: 700; color: #059669; background: #dcfce7; padding: 3px 8px; border-radius: 4px;">
                            ${ev.total_attendees || 0} attendees
                        </span>
                    </div>
                </div>
            `).join('');

        } catch (e) {
            eventsListEl.innerHTML = '<div style="text-align: center; padding: 20px; color: #ef4444;">Error fetching organizer history.</div>';
        }
    };

    loadOrganizers();
});
