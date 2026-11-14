document.addEventListener("DOMContentLoaded", async function() {
    const apiBase = window.PORTIFY_API_BASE || '';

    async function loadDashboard() {
        try {
            if (!window.sb) throw new Error('Supabase not loaded');
            const orgID = sessionStorage.getItem('organizerID') || localStorage.getItem('organizerID');
            if (!orgID) throw new Error('No organizer ID');

            // Get all organizer's event IDs with dateEvent for dynamic status computation
            const { data: events } = await window.sb
                .from('event').select('eventID, eventName, eventStatus, dateEvent').eq('organizerID', orgID);
            const eventIDs = (events || []).map(e => e.eventID);
            const totalEvents = eventIDs.length;
            const activeUpcomingEvents = (events || []).filter(e => {
                if (window.getComputedEventStatus) {
                    return !window.getComputedEventStatus(e).isConcluded;
                }
                return ['active','upcoming'].includes(e.eventStatus);
            }).length;

            // Attendance stats
            let totalAttendees = 0, uniqueStudents = 0, recentAttendance = [], eventStats = [];
            if (eventIDs.length > 0) {
                const { data: attendance } = await window.sb
                    .from('event_participation')
                    .select('participationID, studentID, eventID, attendance_time, role, event(eventID, eventName), student(fName, lName, course, year, section)')
                    .in('eventID', eventIDs)
                    .order('attendance_time', { ascending: false });

                totalAttendees = (attendance || []).length;
                uniqueStudents = new Set((attendance || []).map(a => a.studentID)).size;
                recentAttendance = (attendance || []).slice(0, 5).map(a => ({
                    participationID: a.participationID,
                    attendance_time: a.attendance_time,
                    role: a.role,
                    studentID: a.studentID,
                    fName: a.student?.fName || '',
                    lName: a.student?.lName || '',
                    eventName: a.event?.eventName || ''
                }));

                // Per-event attendance counts
                const countMap = {};
                (attendance || []).forEach(a => {
                    countMap[a.eventID] = (countMap[a.eventID] || 0) + 1;
                });
                eventStats = (events || []).map(e => ({
                    eventID: e.eventID,
                    eventName: e.eventName,
                    attendee_count: countMap[e.eventID] || 0
                }));
            }

            const data = { totalEvents, activeUpcomingEvents, totalAttendees, uniqueStudents, eventStats, recentAttendance };
            try { localStorage.setItem('portify_org_dashboard_cache', JSON.stringify(data)); } catch(e) {}
            renderDashboard(data);
        } catch (err) {
            console.warn('[OrgDashboard] Fetch failed, trying cache:', err.message);
            try {
                const cached = JSON.parse(localStorage.getItem('portify_org_dashboard_cache') || 'null');
                if (cached) {
                    renderDashboard(cached);
                    if (typeof window.PortifyOffline !== 'undefined') window.PortifyOffline.showOfflineBanner();
                    return;
                }
            } catch(ce) {}
            console.error('Error fetching organizer dashboard and no cache available.');
        }
    }

    function renderDashboard(data) {

        // Populate Counter Cards
        const elMyEvents = document.getElementById("statMyEvents");
        const elActiveEvents = document.getElementById("statActiveEvents");
        const elTotalAttendees = document.getElementById("statTotalAttendees");
        const elUniqueStudents = document.getElementById("statUniqueStudents");

        if (elMyEvents) elMyEvents.textContent = data.totalEvents || 0;
        if (elActiveEvents) elActiveEvents.textContent = data.activeUpcomingEvents || 0;
        if (elTotalAttendees) elTotalAttendees.textContent = data.totalAttendees || 0;
        if (elUniqueStudents) elUniqueStudents.textContent = data.uniqueStudents || 0;

        // Render Recent Attendance Table
        const tbody = document.getElementById("recentAttendanceTbody");
        if (tbody) {
            if (!data.recentAttendance || data.recentAttendance.length === 0) {
                tbody.innerHTML = `
                    <tr>
                        <td colspan="4" style="text-align: center; padding: 25px; color: var(--text-secondary);">
                            No attendance records logged yet for your events.
                        </td>
                    </tr>
                `;
            } else {
                tbody.innerHTML = data.recentAttendance.map(row => {
                    const formattedDate = new Date(row.attendance_time).toLocaleDateString('en-US', {
                        month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
                    });
                    const fullName = `${row.fName || ''} ${row.lName || ''}`.trim() || 'Student';
                    return `
                        <tr style="border-bottom: 1px solid var(--border);">
                            <td style="padding: 10px 8px; font-weight: 500;">${row.studentID}</td>
                            <td style="padding: 10px 8px;">${fullName}</td>
                            <td style="padding: 10px 8px; max-width: 140px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${row.eventName}">${row.eventName}</td>
                            <td style="padding: 10px 8px; color: var(--text-secondary); font-size: 12px;">${formattedDate}</td>
                        </tr>
                    `;
                }).join('');
            }
        }

        // Render ApexChart for attendance per event
        renderAttendanceChart(data.eventStats || []);
    }

    loadDashboard();
});

function renderAttendanceChart(stats) {
    const chartContainer = document.querySelector("#organizer-attendance-chart");
    if (!chartContainer) return;

    if (!stats || stats.length === 0) {
        chartContainer.innerHTML = `<p style="padding: 40px; text-align: center; color: var(--text-secondary);">No event attendance data available yet.</p>`;
        return;
    }

    chartContainer.innerHTML = ""; // Clear loader

    const eventNames = stats.map(s => s.eventName);
    const attendeeCounts = stats.map(s => parseInt(s.attendee_count) || 0);
    const maxVal = Math.max(...attendeeCounts, 0);
    const yAxisMax = maxVal < 5 ? 5 : Math.ceil(maxVal * 1.2);

    const options = {
        series: [{
            name: 'Attendees Checked In',
            data: attendeeCounts
        }],
        chart: {
            type: 'bar',
            height: 300,
            toolbar: { show: false },
            fontFamily: 'Poppins, sans-serif'
        },
        plotOptions: {
            bar: {
                borderRadius: 6,
                columnWidth: stats.length === 1 ? '22%' : (stats.length <= 3 ? '34%' : '45%'),
                distributed: false,
                dataLabels: { position: 'top' }
            }
        },
        colors: ['#3b82f6'],
        dataLabels: {
            enabled: true,
            offsetY: -20,
            style: {
                fontSize: '12px',
                fontWeight: '600',
                colors: ["#1e293b"]
            }
        },
        xaxis: {
            categories: eventNames,
            labels: {
                rotate: -15,
                style: { fontSize: '12px', colors: '#64748b' },
                trim: true,
                maxHeight: 60
            },
            axisBorder: { show: false },
            axisTicks: { show: false }
        },
        yaxis: {
            min: 0,
            max: yAxisMax,
            tickAmount: Math.min(yAxisMax, 5),
            title: { text: 'Number of Students', style: { color: '#64748b', fontSize: '12px', fontWeight: '500' } },
            labels: {
                formatter: function (val) { 
                    return Math.round(val);
                },
                style: { colors: '#64748b', fontSize: '11px' }
            }
        },
        tooltip: {
            y: {
                formatter: function (val) {
                    return val + " Student(s)";
                }
            }
        },
        grid: {
            borderColor: '#e2e8f0',
            strokeDashArray: 4,
            yaxis: { lines: { show: true } },
            xaxis: { lines: { show: false } }
        }
    };

    const chart = new ApexCharts(chartContainer, options);
    chart.render();
}
