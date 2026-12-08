document.addEventListener("DOMContentLoaded", function() {
    const apiBase = window.PORTIFY_API_BASE || '';
    let html5QrCode = null;
    let isScanning = false;
    let scanCooldown = false;
    let myEvents = [];

    // Elements
    const tableBody = document.getElementById("attendanceTableBody");
    const searchInput = document.getElementById("attendanceSearch");
    const eventFilter = document.getElementById("eventFilter");
    const resetFiltersBtn = document.getElementById("resetFiltersBtn");
    const exportCsvBtn = document.getElementById("exportCsvBtn");
    const openScannerBtn = document.getElementById("openScannerBtn");
    const closeScannerBtn = document.getElementById("closeScannerBtn");
    const scannerModal = document.getElementById("scannerModal");
    const scannerEventSelect = document.getElementById("scannerEventSelect");
    const manualStudentID = document.getElementById("manualStudentID");
    const manualCheckinBtn = document.getElementById("manualCheckinBtn");

    // Stats elements
    const statTotalRecords = document.getElementById("statTotalRecords");
    const statTotalStudents = document.getElementById("statTotalStudents");
    const statTotalEvents = document.getElementById("statTotalEvents");

    // Sound feedback using Web Audio API
    function playBeep(success = true) {
        try {
            const ctx = new (window.AudioContext || window.webkitAudioContext)();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.type = success ? 'sine' : 'sawtooth';
            osc.frequency.value = success ? 800 : 300;
            gain.gain.setValueAtTime(0.1, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);
            osc.start();
            osc.stop(ctx.currentTime + 0.25);
        } catch (e) {
            // AudioContext not allowed without gesture
        }
    }

    // 1. Fetch Events belonging to organizer to populate dropdowns
    async function loadOrganizerEvents() {
        try {
            if (!window.sb) return;
            const orgID = sessionStorage.getItem('organizerID') || localStorage.getItem('organizerID');
            const orgName = sessionStorage.getItem('organization') || localStorage.getItem('organization');
            if (!orgID) return;

            // Load events from same organization (not just this organizer)
            // so co-workers in the same org can scan each other's events
            let query = window.sb.from('event').select('eventID, eventName, organizerID').order('dateEvent', { ascending: false });
            if (orgName) {
                query = query.eq('hostOrg', orgName);
            } else {
                query = query.eq('organizerID', orgID);
            }

            const { data: events } = await query;
            if (events) { myEvents = events; populateEventDropdowns(); }
        } catch (e) { console.error('Failed to load events for filter', e); }
    }

    function populateEventDropdowns() {
        // Main filter
        eventFilter.innerHTML = '<option value="">All My Events</option>';
        // Scanner target select
        scannerEventSelect.innerHTML = '<option value="">-- Choose Event to Check Into --</option>';

        myEvents.forEach(evt => {
            const opt1 = document.createElement('option');
            opt1.value = evt.eventID;
            opt1.textContent = `${evt.eventName} (${evt.eventID})`;
            eventFilter.appendChild(opt1);

            const opt2 = document.createElement('option');
            opt2.value = evt.eventID;
            opt2.textContent = `${evt.eventName} (${evt.eventID})`;
            scannerEventSelect.appendChild(opt2);
        });
    }

    // 2. Fetch Attendance Records
    async function fetchAttendance() {
        const selectedEvent = eventFilter.value;
        const searchQuery = searchInput.value.trim();

        const params = new URLSearchParams();
        if (selectedEvent) params.append('eventID', selectedEvent);
        if (searchQuery) params.append('search', searchQuery);

        try {
            if (!window.sb) throw new Error('Supabase not loaded');
            const orgID = sessionStorage.getItem('organizerID') || localStorage.getItem('organizerID');
            if (!orgID) throw new Error('No organizer ID');

            // Get organizer's event IDs
            let eventsQuery = window.sb.from('event').select('eventID').eq('organizerID', orgID);
            if (selectedEvent) eventsQuery = eventsQuery.eq('eventID', selectedEvent);
            const { data: orgEvents } = await eventsQuery;
            const eventIDs = (orgEvents || []).map(e => e.eventID);

            if (eventIDs.length === 0) {
                renderAttendance([]);
                if (statTotalRecords) statTotalRecords.textContent = 0;
                if (statTotalStudents) statTotalStudents.textContent = 0;
                if (statTotalEvents) statTotalEvents.textContent = 0;
                return;
            }

            let query = window.sb
                .from('event_participation')
                .select('participationID, attendance_time, role, studentID, event(eventID, eventName), student(fName, lName, course, year, section)')
                .in('eventID', eventIDs)
                .order('attendance_time', { ascending: false });

            const { data: records, error } = await query;
            if (error) throw error;

            // Apply search filter client-side
            let filtered = records || [];
            if (searchQuery) {
                const q = searchQuery.toLowerCase();
                filtered = filtered.filter(r =>
                    (r.studentID || '').toLowerCase().includes(q) ||
                    (r.student?.fName || '').toLowerCase().includes(q) ||
                    (r.student?.lName || '').toLowerCase().includes(q) ||
                    (r.event?.eventName || '').toLowerCase().includes(q)
                );
            }

            // Flatten for rendering
            const flatRecords = filtered.map(r => ({
                participationID: r.participationID,
                attendance_time: r.attendance_time,
                role: r.role,
                studentID: r.studentID,
                fName: r.student?.fName || '',
                lName: r.student?.lName || '',
                course: r.student?.course || '',
                year: r.student?.year || '',
                section: r.student?.section || '',
                eventID: r.event?.eventID || '',
                eventName: r.event?.eventName || ''
            }));

            const stats = {
                totalRecords: flatRecords.length,
                totalStudents: new Set(flatRecords.map(r => r.studentID)).size,
                totalEvents: new Set(flatRecords.map(r => r.eventID)).size
            };

            if (statTotalRecords) statTotalRecords.textContent = stats.totalRecords;
            if (statTotalStudents) statTotalStudents.textContent = stats.totalStudents;
            if (statTotalEvents) statTotalEvents.textContent = stats.totalEvents;
            renderAttendance(flatRecords);
            try { localStorage.setItem('portify_org_attendance_cache', JSON.stringify({ stats, records: flatRecords })); } catch(ce) {}
        } catch (e) {
            // Serve cached data offline
            try {
                const cached = JSON.parse(localStorage.getItem('portify_org_attendance_cache') || 'null');
                if (cached) {
                    if (cached.stats) {
                        if (statTotalRecords) statTotalRecords.textContent = cached.stats.totalRecords || 0;
                        if (statTotalStudents) statTotalStudents.textContent = cached.stats.totalStudents || 0;
                        if (statTotalEvents) statTotalEvents.textContent = cached.stats.totalEvents || 0;
                    }
                    renderAttendance(cached.records || []);
                    if (typeof window.PortifyOffline !== 'undefined') window.PortifyOffline.showOfflineBanner();
                    return;
                }
            } catch(ce) {}
            const msg = navigator.onLine 
                ? 'Network error loading attendance' 
                : 'You are offline. No cached attendance available.';
            tableBody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: ${navigator.onLine ? 'red' : '#f59e0b'}; padding: 30px; white-space: normal;">${msg}</td></tr>`;
        }
    }

    function renderAttendance(records) {
        if (!records || records.length === 0) {
            tableBody.innerHTML = `<tr><td colspan="6" style="text-align: center; padding: 40px; color: var(--text-secondary); white-space: normal;">No attendance records found. Use the Live QR Scanner to record attendance!</td></tr>`;
            return;
        }

        tableBody.innerHTML = records.map(r => {
            const dateObj = new Date(r.attendance_time);
            const dateStr = !isNaN(dateObj) ? dateObj.toLocaleDateString('en-US', {
                month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'
            }) : r.attendance_time;

            const fullName = `${r.fName || ''} ${r.lName || ''}`.trim() || 'Student';
            const academic = `${r.course || ''} ${r.year ? r.year + '-' + (r.section || '') : ''}`.trim() || '-';
            const eventName = r.eventName || 'Event';
            const role = r.role || 'participant';

            return `
                <tr class="attendance-triage-row">
                    <td class="cell-att-id" data-label="Student ID"><span class="badge-student-id">${r.studentID}</span></td>
                    <td class="cell-att-name" data-label="Student Name" style="font-weight: 600;">${fullName}</td>
                    <td class="cell-att-course" data-label="Course & Year">${academic}</td>
                    <td class="cell-att-event" data-label="Event" title="${eventName}">${eventName}</td>
                    <td class="cell-att-time" data-label="Time" style="color: var(--text-secondary); font-size: 12.5px;">${dateStr}</td>
                    <td class="cell-att-role" data-label="Role"><span class="badge" style="background:#e0f2fe; color:#0369a1; padding:4px 8px; border-radius:4px; font-size:12px; font-weight:600; text-transform: capitalize;">${role}</span></td>
                </tr>
            `;
        }).join('');
    }

    // 3. Search & Filter Handlers
    let debounceTimer;
    searchInput.addEventListener("input", () => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(fetchAttendance, 300);
    });

    eventFilter.addEventListener("change", fetchAttendance);

    resetFiltersBtn.addEventListener("click", () => {
        searchInput.value = '';
        eventFilter.value = '';
        fetchAttendance();
    });

    // 4. Export CSV
    exportCsvBtn.addEventListener("click", () => {
        // Generate CSV client-side from cached attendance data
        try {
            const cached = JSON.parse(localStorage.getItem('portify_org_attendance_cache') || 'null');
            const records = cached?.records || [];
            if (!records.length) { swal("No Data", "No attendance records to export.", "warning"); return; }
            const header = ['Student ID','First Name','Last Name','Course','Year','Section','Event','Check-In Time','Role'];
            const rows = records.map(r => [r.studentID, r.fName, r.lName, r.course, r.year, r.section, r.eventName, r.attendance_time, r.role].map(v => `"${(v||'').toString().replace(/"/g,'""')}"`));
            const csv = [header.join(','), ...rows.map(r => r.join(','))].join('\n');
            const blob = new Blob([csv], { type: 'text/csv' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a'); a.href = url; a.download = 'attendance.csv'; a.click();
            URL.revokeObjectURL(url);
        } catch(e) { swal("Error", "Failed to export CSV.", "error"); }
    });

    // 5. Live Scanner Handlers
    openScannerBtn.addEventListener("click", () => {
        scannerModal.style.display = "flex";
        if (eventFilter.value) {
            scannerEventSelect.value = eventFilter.value;
        }
        startScanner();
    });

    closeScannerBtn.addEventListener("click", () => {
        stopScanner();
        scannerModal.style.display = "none";
    });

    window.addEventListener("click", (e) => {
        if (e.target === scannerModal) {
            stopScanner();
            scannerModal.style.display = "none";
        }
    });

    async function startScanner() {
        if (isScanning) return;
        const readerElement = document.getElementById("qr-reader");
        if (!readerElement) return;

        try {
            html5QrCode = new Html5Qrcode("qr-reader");
            isScanning = true;

            const config = { fps: 10 };
            await html5QrCode.start(
                { facingMode: "environment" },
                config,
                onScanSuccess,
                () => {} // silent on frame fail
            );
        } catch (err) {
            console.error("Camera access failed", err);
            document.getElementById("scannerStatusText").textContent = "Camera error: Please ensure camera permissions are granted or use manual input below.";
            isScanning = false;
        }
    }

    async function stopScanner() {
        if (html5QrCode && isScanning) {
            try {
                await html5QrCode.stop();
                html5QrCode.clear();
            } catch (e) {
                console.error("Error stopping scanner", e);
            }
        }
        isScanning = false;
        html5QrCode = null;
    }

    // Stop camera when app goes to background or page is hidden
    document.addEventListener('visibilitychange', () => {
        if (document.hidden && isScanning) {
            stopScanner();
            if (scannerModal) scannerModal.style.display = "none";
        }
    });

    // Also stop on page hide (Android back button / app switch)
    window.addEventListener('pagehide', () => {
        if (isScanning) stopScanner();
    });

    // Process scan result
    async function onScanSuccess(decodedText) {
        if (scanCooldown) return;
        scanCooldown = true;

        // Student ID could be raw string or JSON format
        let studentID = decodedText.trim();
        let scannedEventId = null;

        try {
            const parsed = JSON.parse(decodedText);
            if (parsed.studentID) studentID = parsed.studentID;
            // QR code may embed the event ID directly
            if (parsed.eventID) scannedEventId = parsed.eventID;
        } catch (e) {}

        // Use event from QR code first, then fall back to dropdown selection
        const targetEventId = scannedEventId || scannerEventSelect.value;

        if (!targetEventId) {
            showScanFeedback(false, "Event Required", "Please select a target event before scanning, or use a QR code that includes event info.");
            playBeep(false);
            setTimeout(() => { scanCooldown = false; }, 2000);
            return;
        }

        // Auto-select the event in the dropdown so the organizer can see which event was matched
        if (scannedEventId && scannerEventSelect.value !== scannedEventId) {
            scannerEventSelect.value = scannedEventId;
        }

        await processCheckIn(studentID, targetEventId);
        setTimeout(() => { scanCooldown = false; }, 2500);
    }

    // Manual check-in
    manualCheckinBtn.addEventListener("click", async () => {
        const studentID = manualStudentID.value.trim();
        const targetEventId = scannerEventSelect.value;

        if (!targetEventId) {
            swal("Target Event Required", "Please select the target event from the dropdown above.", "warning");
            return;
        }
        if (!studentID) {
            swal("Student ID Required", "Please enter a valid Student ID.", "warning");
            return;
        }

        manualCheckinBtn.disabled = true;
        await processCheckIn(studentID, targetEventId);
        manualStudentID.value = '';
        manualCheckinBtn.disabled = false;
    });

    async function processCheckIn(studentID, eventID) {

        // If offline — queue the attendance for later sync
        if (!navigator.onLine) {
            if (window.PortifyOffline && typeof window.PortifyOffline.queueAttendance === 'function') {
                try {
                    const result = await window.PortifyOffline.queueAttendance(studentID, eventID, 'participant');
                    if (result && result.duplicate) {
                        playBeep(false);
                        showScanFeedback(false, "Already Queued", `Attendance for ${studentID} is already saved offline for this event.`);
                    } else {
                        playBeep(true);
                        showScanFeedback(true, "Queued Offline!", `Attendance for ${studentID} queued. Will sync when back online.`);
                    }
                } catch(qErr) {
                    playBeep(false);
                    showScanFeedback(false, "Queue Failed", "Could not save offline. Please try again.");
                }
            } else {
                playBeep(false);
                showScanFeedback(false, "Offline Module Missing", "Offline support script failed to load. Reload the page while online, then try again.");
            }
            return;
        }

        try {
            if (!window.sb) throw new Error('Supabase not loaded');
            const orgID = sessionStorage.getItem('organizerID') || localStorage.getItem('organizerID');

            // Verify event is accessible — either owned by this organizer or same organization
            const orgName = sessionStorage.getItem('organization') || localStorage.getItem('organization');
            let eventQuery = window.sb.from('event')
                .select('eventID, eventName, eventStatus, dateEvent, targetYearLevels, targetSections, targetCourses, organizerID, hostOrg')
                .eq('eventID', eventID);

            const { data: event } = await eventQuery.maybeSingle();
            if (!event) { playBeep(false); showScanFeedback(false, "Not Found", "Event not found."); return; }

            // Check access: must be the creator OR same organization
            const isOwner = event.organizerID === orgID;
            const isSameOrg = orgName && event.hostOrg === orgName;
            if (!isOwner && !isSameOrg) {
                playBeep(false);
                showScanFeedback(false, "Access Denied", "This event belongs to a different organization.");
                return;
            }

            // Check time restrictions & auto-expiration using unified helper
            const statusInfo = typeof window.getComputedEventStatus === 'function'
                ? window.getComputedEventStatus(event)
                : null;

            if (statusInfo) {
                if (statusInfo.isConcluded) {
                    playBeep(false);
                    showScanFeedback(false, "Concluded", "This event has already concluded.");
                    return;
                }
                if (statusInfo.isUpcoming) {
                    playBeep(false);
                    showScanFeedback(false, "Too Early", "Scanner opens 30 minutes before the event.");
                    return;
                }
            } else if (event.dateEvent) {
                const eventTime = new Date(event.dateEvent).getTime();
                const now = Date.now();
                if (event.eventStatus === 'inactive') {
                    playBeep(false);
                    showScanFeedback(false, "Concluded", "This event has already concluded.");
                    return;
                }
                const thirtyMin = eventTime - (30 * 60 * 1000);
                if (now < thirtyMin) {
                    playBeep(false);
                    showScanFeedback(false, "Too Early", "Scanner opens 30 minutes before the event.");
                    return;
                }
                // Fallback cutoff: day end or 4 hours
                const dayEnd = new Date(eventTime);
                dayEnd.setHours(23, 59, 59, 999);
                if (now > Math.max(eventTime + (4 * 3600000), dayEnd.getTime())) {
                    playBeep(false);
                    showScanFeedback(false, "Concluded", "This event has already concluded.");
                    return;
                }
            }

            // Check duplicate
            const { data: existing } = await window.sb.from('event_participation').select('participationID').eq('eventID', eventID).eq('studentID', studentID).single();
            if (existing) {
                playBeep(false);
                showScanFeedback(false, "Already Checked In", `Student ${studentID} already checked in.`);
                return;
            }

            // Verify student exists — fetch full profile for targeting check
            const { data: student } = await window.sb.from('student').select('studentID, fName, lName, year, section, course').eq('studentID', studentID).single();
            if (!student) { playBeep(false); showScanFeedback(false, "Not Found", `Student ${studentID} not found.`); return; }

            // ── Targeting Enforcement ────────────────────────────────────────
            const tryParseTarget = (val) => {
                if (!val) return ['all'];
                if (Array.isArray(val)) return val;
                try { return JSON.parse(val); } catch { return ['all']; }
            };

            const targetYears    = tryParseTarget(event.targetYearLevels);
            const targetSections = tryParseTarget(event.targetSections);
            const targetCourses  = tryParseTarget(event.targetCourses);

            // Year level check
            if (!targetYears.includes('all') && !targetYears.includes(String(student.year))) {
                playBeep(false);
                showScanFeedback(false, "Not Eligible", `This event is for Year ${targetYears.join('/')} students only. Student is Year ${student.year}.`);
                return;
            }

            // Section check
            if (!targetSections.includes('all') && !targetSections.includes(String(student.section))) {
                playBeep(false);
                showScanFeedback(false, "Not Eligible", `This event is for Section ${targetSections.join('/')} only. Student is in Section ${student.section}.`);
                return;
            }

            // Course check
            if (!targetCourses.includes('all') && !targetCourses.includes(String(student.course))) {
                playBeep(false);
                showScanFeedback(false, "Not Eligible", `This event is not open to ${student.course} students.`);
                return;
            }
            // ─────────────────────────────────────────────────────────────────

            // Insert attendance — let Supabase generate uuid PK
            const { data: inserted, error } = await window.sb.from('event_participation')
                .insert({ eventID, studentID, role: 'participant' })
                .select('participationID')
                .single();
            if (error) throw error;
            const participationID = inserted?.participationID || 'RECORDED';

            playBeep(true);
            showScanFeedback(true, "Attendance Recorded!", `Check-in recorded for ${student.fName} ${student.lName}.`);
            fetchAttendance();
        } catch (err) {
            console.error('[Scanner] processCheckIn error:', err);
            // Network failed while online — queue it
            if (window.PortifyOffline && typeof window.PortifyOffline.queueAttendance === 'function') {
                try {
                    await window.PortifyOffline.queueAttendance(studentID, eventID, 'participant');
                    playBeep(true);
                    showScanFeedback(true, "Queued for Sync", `Network error. Attendance queued and will sync automatically.`);
                } catch(qErr) {
                    playBeep(false);
                    showScanFeedback(false, "Network Error", err.message || "Unable to submit attendance record.");
                }
            } else {
                playBeep(false);
                showScanFeedback(false, "Network Error", err.message || "Unable to submit attendance record.");
            }
        }
    }

    function showScanFeedback(success, title, msg) {
        const box = document.getElementById("scannerFeedback");
        const titleEl = document.getElementById("feedbackTitle");
        const msgEl = document.getElementById("feedbackMessage");
        const iconEl = document.getElementById("feedbackIcon");
        const iconWrap = document.getElementById("feedbackIconWrap");

        if (!box) return;

        titleEl.textContent = title;
        msgEl.textContent = msg;

        if (success) {
            box.style.borderLeft = "4px solid #22c55e";
            iconEl.textContent = "check_circle";
            iconEl.style.color = "#22c55e";
            if (iconWrap) iconWrap.style.background = "#dcfce7";
        } else {
            box.style.borderLeft = "4px solid #f59e0b";
            iconEl.textContent = "warning";
            iconEl.style.color = "#f59e0b";
            if (iconWrap) iconWrap.style.background = "#fef3c7";
        }

        box.style.display = "flex";
        setTimeout(() => {
            box.style.display = "none";
        }, 5000);
    }

    // Initial loads
    loadOrganizerEvents();
    fetchAttendance();

    // Expose fetchAttendance globally so triggerAutoSync can refresh the table
    window.fetchAttendance = fetchAttendance;
});
