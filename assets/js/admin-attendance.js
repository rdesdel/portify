// attendance_management.js - Portify Admin Attendance Management Logic

document.addEventListener("DOMContentLoaded", () => {
    let allRecords = [];

    const searchInput = document.getElementById("attendanceSearch");
    const eventFilter = document.getElementById("eventFilter");
    const resetBtn = document.getElementById("resetFiltersBtn");
    const exportCsvBtn = document.getElementById("exportCsvBtn");
    const tableBody = document.getElementById("attendanceTableBody");

    const statTotalRecords = document.getElementById("statTotalRecords");
    const statTotalStudents = document.getElementById("statTotalStudents");
    const statTotalEvents = document.getElementById("statTotalEvents");

    // Fetch Events for the Filter Dropdown — Supabase
    async function loadEventsDropdown() {
        try {
            const sb = window.sb;
            if (!sb) return;

            const { data: events, error } = await sb
                .from('event')
                .select('eventID, eventName')
                .order('eventName', { ascending: true });

            if (error) throw error;

            if (Array.isArray(events)) {
                events.forEach(ev => {
                    const opt = document.createElement("option");
                    opt.value = ev.eventID;
                    opt.textContent = ev.eventName;
                    eventFilter.appendChild(opt);
                });

                // Cache events in IndexedDB for offline use
                if (window.PortifyOffline && typeof window.PortifyOffline.cacheEvents === 'function') {
                    window.PortifyOffline.cacheEvents(events);
                }
            }
        } catch (e) {
            console.warn("Failed to load events online, checking offline cache:", e);
            if (window.PortifyOffline && typeof window.PortifyOffline.getCachedEvents === 'function') {
                const cached = await window.PortifyOffline.getCachedEvents();
                if (cached && cached.length) {
                    cached.forEach(ev => {
                        const opt = document.createElement("option");
                        opt.value = ev.eventID;
                        opt.textContent = ev.eventName;
                        eventFilter.appendChild(opt);
                    });
                }
            }
        }
    }

    // Fetch Attendance Data with current search & filter params — Supabase
    async function fetchAttendance() {
        const query = searchInput ? searchInput.value.trim() : "";
        const eventId = eventFilter ? eventFilter.value : "";

        if (tableBody) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="7" style="text-align:center; padding: 40px; color: var(--text-muted);">
                        <span class="material-icons-outlined" style="font-size: 32px; animation: spin 1s infinite linear;">sync</span>
                        <p style="margin-top: 8px;">Loading attendance records...</p>
                    </td>
                </tr>
            `;
        }

        try {
            const sb = window.sb;
            if (!sb) throw new Error('Supabase not initialised');

            // Build the query — join event_participation → student and event
            let q = sb
                .from('event_participation')
                .select(`
                    participationID,
                    attendance_time,
                    role,
                    student ( studentID, fName, lName, mName, email, course, year, section ),
                    event   ( eventID, eventName, venue )
                `);

            if (eventId) {
                q = q.eq('eventID', eventId);
            }

            const { data: rows, error } = await q.order('attendance_time', { ascending: false });
            if (error) throw error;

            // Flatten rows into the shape the rest of the code expects
            let records = (rows || []).map(r => ({
                participationID: r.participationID,
                attendance_time: r.attendance_time,
                role: r.role,
                studentID: r.student?.studentID,
                fName: r.student?.fName,
                lName: r.student?.lName,
                mName: r.student?.mName,
                email: r.student?.email,
                course: r.student?.course,
                year: r.student?.year,
                section: r.student?.section,
                eventID: r.event?.eventID,
                eventName: r.event?.eventName,
                venue: r.event?.venue,
            }));

            // Client-side search filter (name, studentID, email)
            if (query) {
                const lq = query.toLowerCase();
                records = records.filter(r =>
                    (r.studentID || '').toLowerCase().includes(lq) ||
                    (r.fName || '').toLowerCase().includes(lq) ||
                    (r.lName || '').toLowerCase().includes(lq) ||
                    (r.email || '').toLowerCase().includes(lq) ||
                    (r.eventName || '').toLowerCase().includes(lq)
                );
            }

            // Compute stats
            const uniqueStudents = new Set(records.map(r => r.studentID)).size;
            const uniqueEvents = new Set(records.map(r => r.eventID)).size;
            if (statTotalRecords) statTotalRecords.textContent = records.length.toLocaleString();
            if (statTotalStudents) statTotalStudents.textContent = uniqueStudents.toLocaleString();
            if (statTotalEvents) statTotalEvents.textContent = uniqueEvents.toLocaleString();

            allRecords = records;
            renderTable(allRecords);
            updateExportButtonBadge();

        } catch (err) {
            console.error("Fetch attendance error:", err);
            renderError("Network error occurred while fetching attendance.");
        }
    }

    // Render Table (Unique Students with 'View Attendance' action)
    function renderTable(records) {
        if (!tableBody) return;
        if (!records || records.length === 0) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="5">
                        <div class="empty-state">
                            <span class="material-icons-outlined">search_off</span>
                            <h4>No Attendance Records Found</h4>
                            <p>No student check-in records match your current search or filter criteria.</p>
                        </div>
                    </td>
                </tr>
            `;
            return;
        }

        // Group / deduplicate by studentID so the main table lists each student once
        const seenStudents = new Map();
        records.forEach(rec => {
            if (!rec.studentID) return;
            if (!seenStudents.has(rec.studentID)) {
                seenStudents.set(rec.studentID, {
                    studentID: rec.studentID,
                    fullName: `${rec.fName || ''} ${rec.lName || ''}`.trim() || 'N/A',
                    courseYear: [rec.course, rec.year ? `Year ${rec.year}` : '', rec.section].filter(Boolean).join(' - ') || 'N/A',
                    email: rec.email || 'N/A'
                });
            }
        });

        const students = Array.from(seenStudents.values());

        tableBody.innerHTML = students.map(s => {
            return `
                <tr class="attendance-triage-row">
                    <td class="cell-att-id" data-label="Student ID"><span class="badge-student-id">${escapeHtml(s.studentID)}</span></td>
                    <td class="cell-att-name" data-label="Student Name" style="font-weight: 600;">${escapeHtml(s.fullName)}</td>
                    <td class="cell-att-course" data-label="Course & Year" style="color: var(--text-secondary);">${escapeHtml(s.courseYear)}</td>
                    <td class="cell-att-email" data-label="Email" style="color: var(--text-secondary);">${escapeHtml(s.email)}</td>
                    <td class="cell-att-action" data-label="Action">
                        <button class="view-btn" onclick="openStudentModal('${escapeHtml(s.studentID)}')">
                            <span class="material-icons-outlined" style="font-size: 16px;">visibility</span> View Attendance
                        </button>
                    </td>
                </tr>
            `;
        }).join('');
    }

    function renderError(msg) {
        if (!tableBody) return;
        tableBody.innerHTML = `
            <tr>
                <td colspan="5" style="text-align:center; padding: 40px; color: var(--accent-red);">
                    <span class="material-icons-outlined" style="font-size: 32px;">error_outline</span>
                    <p style="margin-top: 8px;">${escapeHtml(msg)}</p>
                </td>
            </tr>
        `;
    }

    // Modal Handling for Student Attendance History — Supabase
    window.openStudentModal = async function(studentID) {
        const modal = document.getElementById("studentDetailModal");
        const modalList = document.getElementById("modalAttendanceList");
        const modalName = document.getElementById("modalStudentName");
        const modalDetails = document.getElementById("modalStudentDetails");
        const modalBadge = document.getElementById("modalTotalEventsBadge");

        if (!modal) return;
        modalList.innerHTML = `<p style="text-align: center; color: var(--text-muted); padding: 20px;">Loading student record...</p>`;
        modal.style.display = "flex";

        try {
            const sb = window.sb;
            if (!sb) throw new Error('Supabase not initialised');

            // Fetch student profile + their attendance records in parallel
            const [studentRes, recordsRes] = await Promise.all([
                sb.from('student')
                    .select('studentID, fName, lName, mName, email, course, year, section')
                    .eq('studentID', studentID)
                    .single(),
                sb.from('event_participation')
                    .select(`
                        participationID,
                        attendance_time,
                        role,
                        event ( eventID, eventName, venue )
                    `)
                    .eq('studentID', studentID)
                    .order('attendance_time', { ascending: false })
            ]);

            if (studentRes.error || !studentRes.data) {
                modalList.innerHTML = `<p style="color: var(--accent-red); text-align: center;">Student not found.</p>`;
                return;
            }

            const student = studentRes.data;
            const records = (recordsRes.data || []).map(r => ({
                participationID: r.participationID,
                attendance_time: r.attendance_time,
                role: r.role,
                eventName: r.event?.eventName,
                venue: r.event?.venue,
            }));

            const fullName = `${student.fName || ''} ${student.mName || ''} ${student.lName || ''}`.replace(/\s+/g, ' ').trim();
            const classInfo = [student.course, student.year ? `Year ${student.year}` : '', student.section].filter(Boolean).join(' • ');

            modalName.textContent = `${fullName} (${student.studentID})`;
            modalDetails.textContent = `${classInfo} • ${student.email || 'No email'}`;
            modalBadge.textContent = `${records.length} ${records.length === 1 ? 'Event' : 'Events'} Attended`;

            if (records.length === 0) {
                modalList.innerHTML = `<p style="text-align: center; color: var(--text-muted); padding: 20px;">No events recorded for this student.</p>`;
                return;
            }

            modalList.innerHTML = records.map(r => {
                const checkInDate = r.attendance_time ? new Date(r.attendance_time).toLocaleString('en-US', {
                    month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'
                }) : 'N/A';

                return `
                    <div class="history-item">
                        <div>
                            <h5>${escapeHtml(r.eventName)}</h5>
                            <p><strong>Venue:</strong> ${escapeHtml(r.venue || 'N/A')} &bull; <strong>Checked-in:</strong> ${escapeHtml(checkInDate)}</p>
                            <p style="margin-top: 4px;"><span style="font-size: 0.75rem; background: #f1f5f9; padding: 2px 8px; border-radius: 4px; font-family: monospace; color: #475569;">Track ID: ${escapeHtml(r.participationID || 'N/A')}</span></p>
                        </div>
                        <span class="badge-role">${escapeHtml(r.role || 'Participant')}</span>
                    </div>
                `;
            }).join('');

        } catch (e) {
            console.error("Modal fetch error:", e);
            modalList.innerHTML = `<p style="color: var(--accent-red); text-align: center;">Failed to retrieve student records.</p>`;
        }
    };

    window.closeStudentModal = function() {
        const modal = document.getElementById("studentDetailModal");
        if (modal) modal.style.display = "none";
    };

    // Close modal on click outside
    window.addEventListener("click", (e) => {
        const modal = document.getElementById("studentDetailModal");
        if (e.target === modal) {
            window.closeStudentModal();
        }
    });

    // Debounced search
    let searchTimeout;
    if (searchInput) {
        searchInput.addEventListener("input", () => {
            clearTimeout(searchTimeout);
            searchTimeout = setTimeout(fetchAttendance, 300);
        });
    }

    // Event filter change
    if (eventFilter) {
        eventFilter.addEventListener("change", fetchAttendance);
    }

    // Reset filters
    if (resetBtn) {
        resetBtn.addEventListener("click", () => {
            if (searchInput) searchInput.value = "";
            if (eventFilter) eventFilter.value = "";
            fetchAttendance();
        });
    }

    function updateExportButtonBadge() {
        if (!exportCsvBtn) return;
        const query = searchInput ? searchInput.value.trim() : "";
        const eventId = eventFilter ? eventFilter.value : "";
        const isFiltered = Boolean(query || eventId);

        let badge = exportCsvBtn.querySelector('.export-filter-badge');
        if (isFiltered) {
            if (!badge) {
                badge = document.createElement('span');
                badge.className = 'export-filter-badge';
                badge.style.cssText = 'background: #3b82f6; color: white; border-radius: 10px; font-size: 11px; padding: 2px 7px; margin-left: 6px; font-weight: 600;';
                exportCsvBtn.appendChild(badge);
            }
            badge.textContent = `${allRecords.length}`;
            exportCsvBtn.title = `Exporting ${allRecords.length} filtered record(s)`;
        } else if (badge) {
            badge.remove();
            exportCsvBtn.title = 'Export CSV';
        }
    }

    // Export to CSV (Filtered by search & selected event)
    if (exportCsvBtn) {
        exportCsvBtn.addEventListener("click", () => {
            if (!allRecords || allRecords.length === 0) {
                if (window.showToast) {
                    window.showToast("No attendance records to export matching your current filters.", "warning");
                } else {
                    alert("No attendance records to export matching your current filters.");
                }
                return;
            }

            const query = searchInput ? searchInput.value.trim() : "";
            const eventId = eventFilter ? eventFilter.value : "";
            let selectedEventName = '';
            if (eventId && eventFilter) {
                const selectedOption = eventFilter.options[eventFilter.selectedIndex];
                selectedEventName = selectedOption ? selectedOption.textContent.replace(/[^a-zA-Z0-9]/g, '_').slice(0, 25) : '';
            }

            const headers = ["Student ID", "Full Name", "Course", "Year", "Section", "Event Name", "Attendance Time", "Role"];
            const rows = allRecords.map(r => [
                `"${r.studentID || ''}"`,
                `"${(`${r.fName || ''} ${r.lName || ''}`).trim()}"`,
                `"${r.course || ''}"`,
                `"${r.year || ''}"`,
                `"${r.section || ''}"`,
                `"${(r.eventName || '').replace(/"/g, '""')}"`,
                `"${r.attendance_time || ''}"`,
                `"${r.role || ''}"`
            ]);

            const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
            const encodedUri = encodeURI(csvContent);
            const link = document.createElement("a");
            link.setAttribute("href", encodedUri);

            const fileTag = selectedEventName ? `_${selectedEventName}` : (query ? '_filtered' : '');
            link.setAttribute("download", `portify_attendance${fileTag}_${new Date().toISOString().slice(0, 10)}.csv`);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);

            if (window.showToast) {
                window.showToast(`Exported ${allRecords.length} attendance record(s) to CSV.`, 'success');
            }
        });
    }

    // Close modals on Escape key
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
            window.closeStudentModal();
        }
    });

    function escapeHtml(str) {
        if (!str) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    // Initial load
    loadEventsDropdown();
    fetchAttendance();
});
