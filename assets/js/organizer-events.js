// Global course checkbox toggle — called from HTML onchange
window.toggleCourseCheckboxes = function(allId, individualClass) {
    const allCb = document.getElementById(allId);
    const individuals = document.querySelectorAll(`.${individualClass}`);
    if (!allCb) return;
    individuals.forEach(cb => {
        cb.disabled = allCb.checked;
        if (allCb.checked) cb.checked = false;
    });
};

document.addEventListener("DOMContentLoaded", function() {
    const apiBase = window.PORTIFY_API_BASE || '';
    let allEvents = [];
    let deleteTargetEventId = null;
    let sectionData = {}; // cached sections by year level

    // Elements
    const tableBody = document.getElementById("myEventsTableBody");
    const searchInput = document.getElementById("eventSearchInput");
    const addModal = document.getElementById("addEventModal");
    const editModal = document.getElementById("editEventModal");
    const deleteModal = document.getElementById("confirmDeleteModal");

    // ============================
    // TARGETING CHECKBOX LOGIC
    // ============================

    // Fetch available sections from API
    async function fetchSections() {
        try {
            if (!window.sb) return;
            // Sections are derived from student data in Supabase
            // Build section map from distinct course/year/section combinations
            const { data: sections } = await window.sb
                .from('student')
                .select('year, section')
                .order('year');
            
            if (sections) {
                sectionData = {};
                sections.forEach(s => {
                    const yr = String(s.year);
                    if (!sectionData[yr]) sectionData[yr] = [];
                    const sec = s.section || '';
                    if (sec && !sectionData[yr].find(x => x.section === sec)) {
                        sectionData[yr].push({ section: sec, label: `${yr === '1' ? '1st' : yr === '2' ? '2nd' : yr === '3' ? '3rd' : yr + 'th'} Year - Section ${sec}` });
                    }
                });
            }
        } catch (e) {
            console.warn('Could not load sections', e);
        }
    }

    // Setup "All" toggle for year levels (Create modal)
    function setupYearLevelToggle(allCheckboxId, individualClass, onChangeCallback) {
        const allCb = document.getElementById(allCheckboxId);
        const individuals = document.querySelectorAll(`.${individualClass}`);

        allCb.addEventListener('change', function() {
            individuals.forEach(cb => {
                cb.disabled = this.checked;
                if (this.checked) cb.checked = false;
            });
            if (onChangeCallback) onChangeCallback();
        });

        individuals.forEach(cb => {
            cb.addEventListener('change', function() {
                // If any individual is checked, uncheck "All"
                const anyChecked = Array.from(individuals).some(c => c.checked);
                if (anyChecked) {
                    allCb.checked = false;
                }
                // If none checked, re-check "All"
                if (!anyChecked) {
                    allCb.checked = true;
                    individuals.forEach(c => c.disabled = true);
                }
                if (onChangeCallback) onChangeCallback();
            });
        });
    }

    // Setup "All Sections" toggle
    function setupSectionToggle(allCheckboxId, listContainerId) {
        const allCb = document.getElementById(allCheckboxId);
        const container = document.getElementById(listContainerId);

        allCb.addEventListener('change', function() {
            const checks = container.querySelectorAll('input[type="checkbox"]');
            checks.forEach(cb => {
                cb.disabled = this.checked;
                if (this.checked) cb.checked = false;
            });
        });
    }

    // Build section checkboxes based on selected year levels
    function buildSectionCheckboxes(selectedYears, listContainerId, allCheckboxId, nameAttr, existingSections) {
        const container = document.getElementById(listContainerId);
        const allCb = document.getElementById(allCheckboxId);
        container.innerHTML = '';

        if (!selectedYears.length || selectedYears.includes('all')) {
            // No specific sections to show
            return;
        }

        const existingSet = existingSections || [];

        selectedYears.forEach(year => {
            const yearSections = sectionData[year] || [];
            yearSections.forEach(sec => {
                const label = document.createElement('label');
                label.style.cssText = 'display: flex; align-items: center; gap: 5px; cursor: pointer; font-size: 13.5px;';
                
                const cb = document.createElement('input');
                cb.type = 'checkbox';
                cb.name = nameAttr;
                cb.value = sec.section;
                cb.style.cssText = 'accent-color: var(--accent-blue);';
                cb.disabled = allCb.checked;
                
                // Check if this section was previously selected
                if (existingSet.includes(sec.section)) {
                    cb.checked = true;
                }

                cb.addEventListener('change', function() {
                    const sectionChecks = container.querySelectorAll('input[type="checkbox"]');
                    const anyChecked = Array.from(sectionChecks).some(c => c.checked);
                    if (anyChecked) {
                        allCb.checked = false;
                        sectionChecks.forEach(c => c.disabled = false);
                    }
                    if (!anyChecked) {
                        allCb.checked = true;
                        sectionChecks.forEach(c => c.disabled = true);
                    }
                });

                label.appendChild(cb);
                label.appendChild(document.createTextNode(` ${sec.label}`));
                container.appendChild(label);
            });
        });
    }

    // Get selected year levels from checkboxes
    function getSelectedYears(allCheckboxId, individualClass) {
        const allCb = document.getElementById(allCheckboxId);
        if (allCb.checked) return ['all'];
        const checked = Array.from(document.querySelectorAll(`.${individualClass}:checked`));
        return checked.map(cb => cb.value);
    }

    // Initialize Create modal targeting
    function initCreateTargeting() {
        setupYearLevelToggle('ylAll', 'yl-individual', () => {
            const years = getSelectedYears('ylAll', 'yl-individual');
            buildSectionCheckboxes(years, 'sectionList', 'secAll', 'targetSections[]', []);
        });
        setupSectionToggle('secAll', 'sectionList');
    }

    // Initialize Edit modal targeting
    function initEditTargeting() {
        setupYearLevelToggle('editYlAll', 'edit-yl-individual', () => {
            const years = getSelectedYears('editYlAll', 'edit-yl-individual');
            buildSectionCheckboxes(years, 'editSectionList', 'editSecAll', 'editTargetSections[]', []);
        });
        setupSectionToggle('editSecAll', 'editSectionList');
    }

    // Populate targeting checkboxes with existing event data
    function populateTargeting(prefix, yearLevelsJson, sectionsJson, coursesJson) {
        const isEdit = prefix === 'edit';
        const allYlId = isEdit ? 'editYlAll' : 'ylAll';
        const ylClass = isEdit ? 'edit-yl-individual' : 'yl-individual';
        const allSecId = isEdit ? 'editSecAll' : 'secAll';
        const listId = isEdit ? 'editSectionList' : 'sectionList';
        const secName = isEdit ? 'editTargetSections[]' : 'targetSections[]';

        let yearLevels = ['all'];
        let sections = ['all'];

        try {
            const parsed = typeof yearLevelsJson === 'string' ? JSON.parse(yearLevelsJson) : yearLevelsJson;
            if (Array.isArray(parsed) && parsed.length > 0) yearLevels = parsed;
        } catch(e) {}

        try {
            const parsed = typeof sectionsJson === 'string' ? JSON.parse(sectionsJson) : sectionsJson;
            if (Array.isArray(parsed) && parsed.length > 0) sections = parsed;
        } catch(e) {}

        const allCb = document.getElementById(allYlId);
        const individuals = document.querySelectorAll(`.${ylClass}`);
        const secAllCb = document.getElementById(allSecId);

        if (yearLevels.includes('all')) {
            allCb.checked = true;
            individuals.forEach(cb => { cb.checked = false; cb.disabled = true; });
        } else {
            allCb.checked = false;
            individuals.forEach(cb => {
                cb.disabled = false;
                cb.checked = yearLevels.includes(cb.value);
            });
        }

        // Build section checkboxes
        buildSectionCheckboxes(yearLevels, listId, allSecId, secName, sections.includes('all') ? [] : sections);

        if (sections.includes('all')) {
            secAllCb.checked = true;
            const secChecks = document.getElementById(listId).querySelectorAll('input[type="checkbox"]');
            secChecks.forEach(cb => cb.disabled = true);
        } else {
            secAllCb.checked = false;
            const secChecks = document.getElementById(listId).querySelectorAll('input[type="checkbox"]');
            secChecks.forEach(cb => cb.disabled = false);
        }

        // Populate course checkboxes
        let courses = ['all'];
        try {
            const parsed = typeof coursesJson === 'string' ? JSON.parse(coursesJson) : coursesJson;
            if (Array.isArray(parsed) && parsed.length > 0) courses = parsed;
        } catch(e) {}

        const allCourseId = isEdit ? 'editCourseAll' : 'courseAll';
        const courseClass = isEdit ? 'edit-course-individual' : 'course-individual';
        const allCourseCb = document.getElementById(allCourseId);
        const courseIndividuals = document.querySelectorAll(`.${courseClass}`);

        if (allCourseCb) {
            if (courses.includes('all')) {
                allCourseCb.checked = true;
                courseIndividuals.forEach(cb => { cb.checked = false; cb.disabled = true; });
            } else {
                allCourseCb.checked = false;
                courseIndividuals.forEach(cb => {
                    cb.disabled = false;
                    cb.checked = courses.includes(cb.value);
                });
            }
        }
    }

    // ============================
    // MODAL OPEN/CLOSE
    // ============================

    // Open/Close Add Modal
    document.getElementById("openAddEventModalBtn").addEventListener("click", () => {
        document.getElementById("addEventForm").reset();
        // Auto-bind organization from organizer account
        const orgName = sessionStorage.getItem('organization') || '';
        document.getElementById("hostOrg").value = orgName;
        // Reset targeting to defaults
        populateTargeting('create', '["all"]', '["all"]', '["all"]');
        addModal.style.display = "block";
    });
    document.getElementById("closeAddEvent").addEventListener("click", () => addModal.style.display = "none");

    // Close Edit Modal
    document.getElementById("closeEditEvent").addEventListener("click", () => editModal.style.display = "none");

    // Close Delete Modal
    document.getElementById("closeDeleteModal").addEventListener("click", () => deleteModal.style.display = "none");
    document.getElementById("cancelDeleteBtn").addEventListener("click", () => deleteModal.style.display = "none");

    // Close modals on outside click
    window.addEventListener("click", (e) => {
        if (e.target === addModal) addModal.style.display = "none";
        if (e.target === editModal) editModal.style.display = "none";
        if (e.target === deleteModal) deleteModal.style.display = "none";
    });

    // ============================
    // LOAD & RENDER EVENTS
    // ============================

    async function fetchEvents() {
        try {
            if (!window.sb) throw new Error('Supabase not loaded');
            const orgID = sessionStorage.getItem('organizerID') || localStorage.getItem('organizerID');
            if (!orgID) throw new Error('No organizer ID');

            const { data: events, error } = await window.sb
                .from('event')
                .select('*, event_participation(count)')
                .eq('organizerID', orgID)
                .order('dateEvent', { ascending: false });

            if (error) throw error;

            // Flatten attendee_count
            allEvents = (events || []).map(e => ({
                ...e,
                attendee_count: e.event_participation?.[0]?.count || 0,
                event_participation: undefined
            }));
            renderEvents(allEvents);
            try { localStorage.setItem('portify_org_events_cache', JSON.stringify(allEvents)); } catch(e) {}
            if (window.syncExpiredEventsInDatabase) {
                window.syncExpiredEventsInDatabase(allEvents);
            }
        } catch (e) {
            try {
                const cached = JSON.parse(localStorage.getItem('portify_org_events_cache') || 'null');
                if (cached && cached.length > 0) {
                    allEvents = cached;
                    renderEvents(allEvents);
                    if (typeof window.PortifyOffline !== 'undefined') window.PortifyOffline.showOfflineBanner();
                    return;
                }
            } catch(ce) {}
            const msg = navigator.onLine ? 'Error loading events' : 'You are offline. No cached events available.';
            tableBody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:${navigator.onLine?'red':'#f59e0b'};padding:30px;white-space:normal;">${msg}</td></tr>`;
        }
    }

    function formatTargetBadge(yearLevelsJson, sectionsJson) {
        let yearLevels = ['all'];
        let sections = ['all'];

        try {
            const parsed = typeof yearLevelsJson === 'string' ? JSON.parse(yearLevelsJson) : yearLevelsJson;
            if (Array.isArray(parsed) && parsed.length > 0) yearLevels = parsed;
        } catch(e) {}

        try {
            const parsed = typeof sectionsJson === 'string' ? JSON.parse(sectionsJson) : sectionsJson;
            if (Array.isArray(parsed) && parsed.length > 0) sections = parsed;
        } catch(e) {}

        if (yearLevels.includes('all')) {
            return `<span style="background:#dbeafe; color:#1e40af; padding:3px 8px; border-radius:4px; font-size:11.5px; font-weight:600;">All Students</span>`;
        }

        const suffixes = {'1':'st','2':'nd','3':'rd','4':'th'};
        const yearLabels = yearLevels.map(y => y + (suffixes[y]||'th')).join(', ');
        
        let badge = `<span style="background:#fef3c7; color:#92400e; padding:3px 8px; border-radius:4px; font-size:11.5px; font-weight:600;">${yearLabels} Year</span>`;

        if (!sections.includes('all')) {
            badge += `<br><span style="background:#f0fdf4; color:#166534; padding:2px 6px; border-radius:3px; font-size:10.5px; font-weight:500; margin-top:3px; display:inline-block;">${sections.join(', ')}</span>`;
        }

        return badge;
    }

    function renderEvents(events) {
        if (!events || events.length === 0) {
            tableBody.innerHTML = `<tr><td colspan="8" style="text-align: center; padding: 40px; color: var(--text-secondary); white-space: normal; word-break: break-word;">No events found. Click &ldquo;+ Create Event&rdquo; to get started!</td></tr>`;
            return;
        }

        tableBody.innerHTML = events.map(evt => {
            const dateObj = new Date(evt.dateEvent);
            const dateFormatted = !isNaN(dateObj) ? dateObj.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : evt.dateEvent;

            const comp = window.getComputedEventStatus ? window.getComputedEventStatus(evt) : { status: evt.eventStatus || 'upcoming' };
            let statusBadge = `<span class="badge" style="background:#fef3c7; color:#92400e; padding:4px 8px; border-radius:4px; font-size:12px; font-weight:600;">Upcoming</span>`;
            if (comp.status === 'active') {
                statusBadge = `<span class="badge" style="background:#dcfce7; color:#166534; padding:4px 8px; border-radius:4px; font-size:12px; font-weight:600;">Ongoing</span>`;
            } else if (comp.status === 'inactive') {
                statusBadge = `<span class="badge" style="background:#f1f5f9; color:#475569; padding:4px 8px; border-radius:4px; font-size:12px; font-weight:600;">Concluded</span>`;
            }

            const targetBadge = formatTargetBadge(evt.targetYearLevels, evt.targetSections);

            return `
                <tr class="event-triage-row">
                    <td class="cell-event-id" data-label="Event ID" style="font-weight: 600;">${evt.eventID}</td>
                    <td class="cell-event-title" data-label="Title" style="font-weight: 500;">${evt.eventName}</td>
                    <td class="cell-event-venue" data-label="Venue">${evt.venue}</td>
                    <td class="cell-event-date" data-label="Date & Time">${dateFormatted}</td>
                    <td class="cell-event-target" data-label="Target">${targetBadge}</td>
                    <td class="cell-event-attendees" data-label="Attendees"><strong style="color: var(--accent-blue);">${evt.attendee_count || 0}</strong> students</td>
                    <td class="cell-event-status" data-label="Status">${statusBadge}</td>
                    <td class="cell-event-actions actions" data-label="Actions">
                        <button class="action-btn edit" onclick="window.openPlanModal('${evt.eventID}', '${(evt.eventName || '').replace(/'/g, "\\'")}')">Plan</button>
                        <button class="action-btn edit" onclick="window.openEditEvent('${evt.eventID}')">Edit</button>
                        <button class="action-btn delete" onclick="window.confirmDeleteEvent('${evt.eventID}')">Delete</button>
                    </td>
                </tr>
            `;
        }).join('');
    }

    // Filter events
    if (searchInput) {
        searchInput.addEventListener("input", function() {
            const query = this.value.toLowerCase().trim();
            const filtered = allEvents.filter(e => 
                (e.eventName && e.eventName.toLowerCase().includes(query)) ||
                (e.eventID && e.eventID.toLowerCase().includes(query)) ||
                (e.venue && e.venue.toLowerCase().includes(query))
            );
            renderEvents(filtered);
        });
    }

    // ============================
    // ADD EVENT FORM SUBMIT
    // ============================

    document.getElementById("addEventForm").addEventListener("submit", async function(e) {
        e.preventDefault();
        const formData = new FormData(this);

        try {
            if (!window.sb) throw new Error('Supabase not loaded');
            const orgID = sessionStorage.getItem('organizerID') || localStorage.getItem('organizerID');
            const hostOrg = sessionStorage.getItem('organization') || localStorage.getItem('organization') || '';

            // Generate EVT + DDMMYYYY + 2-digit seq (e.g. EVT1102202643)
            const _now = new Date();
            const _dd = String(_now.getDate()).padStart(2, '0');
            const _mm = String(_now.getMonth() + 1).padStart(2, '0');
            const _yyyy = _now.getFullYear();
            const _seq = String(Math.floor(Math.random() * 90) + 10);
            const generatedEventID = `EVT${_dd}${_mm}${_yyyy}${_seq}`;
            const eventID = formData.get('eventId') || generatedEventID;
            const eventName = formData.get('eventName');
            const venue = formData.get('eventVenue');
            const dateEvent = formData.get('eventDate');
            const time = formData.get('eventTime') || '00:00';
            const status = formData.get('eventStatus') || 'upcoming';
            const eventDescription = formData.get('eventDescription') || '';
            const targetYearLevels = JSON.stringify(formData.getAll('targetYearLevels[]').length ? formData.getAll('targetYearLevels[]') : ['all']);
            const targetSections = JSON.stringify(formData.getAll('targetSections[]').length ? formData.getAll('targetSections[]') : ['all']);
            const targetCourses = JSON.stringify(formData.getAll('targetCourses[]').length ? formData.getAll('targetCourses[]') : ['all']);

            // Handle banner upload
            let imagePath = 'Header.png';
            const bannerFile = formData.get('eventBanner');
            if (bannerFile && bannerFile.size > 0) {
                const ext = bannerFile.name.split('.').pop().toLowerCase();
                const fileName = `events/${eventID}_${Date.now()}.${ext}`;
                const { data: uploadData, error: uploadErr } = await window.sb.storage
                    .from('events').upload(fileName, bannerFile, { upsert: true });
                if (!uploadErr) {
                    const { data: { publicUrl } } = window.sb.storage.from('events').getPublicUrl(fileName);
                    imagePath = publicUrl;
                }
            }

            const { error } = await window.sb.from('event').insert({
                eventID, eventName, venue,
                dateEvent: new Date(`${dateEvent}T${time}:00`).toISOString(),
                eventStatus: status, hostOrg, organizerID: orgID,
                eventDescription, imagePath,
                targetYearLevels, targetSections, targetCourses
            });

            if (error) throw error;
            if (window.logAudit) window.logAudit('EVENT_CREATED', `Created event "${eventName}" (${eventID}).`);
            addModal.style.display = "none";
            swal("Success", "Event created successfully!", "success");
            fetchEvents();
        } catch (err) {
            swal("Error", "Network error occurred", "error");
        }
    });

    // ============================
    // EDIT EVENT
    // ============================

    window.openEditEvent = function(eventId) {
        const evt = allEvents.find(e => e.eventID === eventId);
        if (!evt) return;

        document.getElementById("editEventId").value = evt.eventID;
        document.getElementById("editEventTitle").value = evt.eventName || '';
        document.getElementById("editVenue").value = evt.venue || '';
        
        if (evt.dateEvent) {
            const parts = evt.dateEvent.split(' ');
            document.getElementById("editDate").value = parts[0] || '';
            if (parts[1]) document.getElementById("editTime").value = parts[1].substring(0, 5);
        }

        // Always use the organizer's bound organization, not the event's saved value
        document.getElementById("editOrganizer").value = sessionStorage.getItem('organization') || evt.hostOrg || '';
        document.getElementById("editStatus").value = evt.eventStatus || 'upcoming';
        document.getElementById("editEventDescription").value = evt.eventDescription || '';

        // Populate targeting checkboxes with event data
        populateTargeting('edit', evt.targetYearLevels, evt.targetSections, evt.targetCourses);

        editModal.style.display = "block";
    };

    // Submit Edit Event Form
    document.getElementById("editEventForm").addEventListener("submit", async function(e) {
        e.preventDefault();
        const formData = new FormData(this);

        try {
            if (!window.sb) throw new Error('Supabase not loaded');
            const orgID = sessionStorage.getItem('organizerID') || localStorage.getItem('organizerID');

            const eventID = formData.get('editEventId');
            const updateData = {
                eventName: formData.get('editEventName'),
                venue: formData.get('editEventVenue'),
                dateEvent: new Date(`${formData.get('editEventDate')}T${formData.get('editEventTime') || '00:00'}:00`).toISOString(),
                eventStatus: formData.get('editEventStatus') || 'upcoming',
                eventDescription: formData.get('editEventDescription') || '',
                targetYearLevels: JSON.stringify(formData.getAll('editTargetYearLevels[]').length ? formData.getAll('editTargetYearLevels[]') : ['all']),
                targetSections: JSON.stringify(formData.getAll('editTargetSections[]').length ? formData.getAll('editTargetSections[]') : ['all']),
                targetCourses: JSON.stringify(formData.getAll('editTargetCourses[]').length ? formData.getAll('editTargetCourses[]') : ['all'])
            };

            // Handle banner upload
            const bannerFile = formData.get('eventBanner');
            if (bannerFile && bannerFile.size > 0) {
                const ext = bannerFile.name.split('.').pop().toLowerCase();
                const fileName = `events/${eventID}_${Date.now()}.${ext}`;
                const { error: uploadErr } = await window.sb.storage
                    .from('events').upload(fileName, bannerFile, { upsert: true });
                if (!uploadErr) {
                    const { data: { publicUrl } } = window.sb.storage.from('events').getPublicUrl(fileName);
                    updateData.imagePath = publicUrl;
                }
            }

            const { error } = await window.sb.from('event')
                .update(updateData)
                .eq('eventID', eventID)
                .eq('organizerID', orgID);

            if (error) throw error;
            if (window.logAudit) window.logAudit('EVENT_UPDATED', `Updated event ${eventID}.`);
            editModal.style.display = "none";
            swal("Success", "Event updated successfully!", "success");
            fetchEvents();
        } catch (err) {
            swal("Error", "Network error occurred", "error");
        }
    });

    // ============================
    // DELETE EVENT
    // ============================

    window.confirmDeleteEvent = function(eventId) {
        deleteTargetEventId = eventId;
        deleteModal.style.display = "block";
    };

    document.getElementById("confirmDeleteBtn").addEventListener("click", async function() {
        if (!deleteTargetEventId) return;

        try {
            if (!window.sb) throw new Error('Supabase not loaded');
            const orgID = sessionStorage.getItem('organizerID') || localStorage.getItem('organizerID');

            // Delete attendance records first, then the event
            await window.sb.from('event_participation').delete().eq('eventID', deleteTargetEventId);
            const { error } = await window.sb.from('event')
                .delete()
                .eq('eventID', deleteTargetEventId)
                .eq('organizerID', orgID);

            deleteModal.style.display = "none";
            if (error) throw error;
            if (window.logAudit) window.logAudit('EVENT_DELETED', `Deleted event ${deleteTargetEventId}.`);
            swal("Deleted", "Event deleted successfully.", "success");
            fetchEvents();
        } catch (err) {
            deleteModal.style.display = "none";
            swal("Error", "Network error occurred", "error");
        } finally {
            deleteTargetEventId = null;
        }
    });

    // ============================
    // INIT
    // ============================

    // Load sections, then init checkboxes, then load events
    fetchSections().then(() => {
        initCreateTargeting();
        initEditTargeting();
        fetchEvents();
    });
});
