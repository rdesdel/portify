// dashboard.js - Complete JavaScript for Admin Dashboard

// XSS-safe HTML escaping helper
function escH(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

// =============================================
// DASHBOARD DATA FETCHING AND DISPLAY
// =============================================
document.addEventListener('DOMContentLoaded', function() {
    // Only initialize charts & filters if this is the main dashboard page
    if (document.getElementById('bar-chart') || document.getElementById('chart-period-filter')) {
        initializeCharts();
        initializeDashboard();
    }
    
    // Set up event listeners for modals
    setupModalEventListeners();
});

let certPieChart;
let barChart, areaChart, courseChart;

function initializeDashboard(year = '', half = '') {
    fetchDashboardData(year, half)
        .then(data => {
            // Populate filter options dynamically from periods that actually have data
            if (data.activePeriods) {
                renderFilterOptions(data.activePeriods, data.selectedPeriod);
            }

            // Only update top stat summary counters on initial page load
            if (year === '' && half === '') {
                updateDashboardStats(data);
            }
            updateCharts(data.chartData);
        })
        .catch(error => {
            console.error('Error initializing dashboard:', error);
            updateDashboardStats({
                totalUsers: '—',
                totalCertificates: '—',
                upcomingEvents: '—',
                pendingCertificates: '—'
            });
        });
}

function fetchDashboardData(year = '', half = '') {
    if (!window.sb) return Promise.reject(new Error('Supabase not loaded'));

    return (async () => {
        const { count: totalUsers }    = await window.sb.from('student').select('*', { count: 'exact', head: true });
        const { count: totalCerts }    = await window.sb.from('certificate').select('*', { count: 'exact', head: true });
        const { count: pendingCerts }  = await window.sb.from('certificate').select('*', { count: 'exact', head: true }).eq('status', 'pending');
        const { count: approvedCerts } = await window.sb.from('certificate').select('*', { count: 'exact', head: true }).eq('status', 'approved');
        const { count: rejectedCerts } = await window.sb.from('certificate').select('*', { count: 'exact', head: true }).eq('status', 'rejected');
        const { count: upcomingEvts }  = await window.sb.from('event').select('*', { count: 'exact', head: true }).gte('dateEvent', new Date().toISOString());

        // Chart data — certificates by month (last 6 months)
        const { data: certData } = await window.sb.from('certificate').select('submitted_at').order('submitted_at', { ascending: false });
        const monthCounts = {};
        (certData || []).forEach(c => {
            if (c.submitted_at) {
                const m = c.submitted_at.substring(0, 7); // YYYY-MM
                monthCounts[m] = (monthCounts[m] || 0) + 1;
            }
        });
        const months = Object.keys(monthCounts).sort().slice(-6);
        const monthLabels = months.map(m => { const d = new Date(m + '-01'); return d.toLocaleString('en-US', { month: 'short' }); });
        const certsByMonth = months.map(m => monthCounts[m] || 0);

        // Chart data — certificates by student course
        const { data: certCourseData } = await window.sb
            .from('certificate')
            .select('studentID, student(course)');
        const courseCounts = {};
        (certCourseData || []).forEach(c => {
            const course = c.student?.course || 'Unknown';
            courseCounts[course] = (courseCounts[course] || 0) + 1;
        });
        const courseLabels = Object.keys(courseCounts);
        const courseData = courseLabels.map(c => courseCounts[c]);

        // Chart data — event participation by month (last 6 months)
        const { data: participationData } = await window.sb
            .from('event_participation')
            .select('attendance_time')
            .order('attendance_time', { ascending: false });
        const participationMonthCounts = {};
        (participationData || []).forEach(p => {
            if (p.attendance_time) {
                const m = p.attendance_time.substring(0, 7);
                participationMonthCounts[m] = (participationMonthCounts[m] || 0) + 1;
            }
        });
        const participationMonths = Object.keys(participationMonthCounts).sort().slice(-6);
        const eventMonthLabels = participationMonths.map(m => {
            const d = new Date(m + '-01');
            return d.toLocaleString('en-US', { month: 'short', year: 'numeric' });
        });
        const eventParticipants = participationMonths.map(m => participationMonthCounts[m] || 0);

        const data = {
            totalUsers: totalUsers || 0,
            totalCertificates: totalCerts || 0,
            pendingCertificates: pendingCerts || 0,
            upcomingEvents: upcomingEvts || 0,
            activePeriods: [],
            selectedPeriod: { year, half },
            chartData: {
                certificatesByMonth: certsByMonth,
                monthLabels,
                courseLabels,
                courseData,
                eventParticipants,
                eventMonthLabels,
                certStatusCounts: { approved: approvedCerts || 0, pending: pendingCerts || 0, rejected: rejectedCerts || 0 },
                avgRating: 0, feedbackCount: 0
            }
        };
        try { localStorage.setItem('portify_admin_dashboard_cache', JSON.stringify(data)); } catch(e) {}
        return data;
    })().catch(err => {
        console.warn('[AdminDashboard] Fetch failed, trying cache:', err.message);
        const cached = JSON.parse(localStorage.getItem('portify_admin_dashboard_cache') || 'null');
        if (cached) {
            if (typeof window.PortifyOffline !== 'undefined') window.PortifyOffline.showOfflineBanner();
            return cached;
        }
        throw err;
    });
}

function animateCountUp(element, targetVal, duration = 800) {
    if (!element) return;
    const target = parseInt(targetVal, 10);
    if (isNaN(target)) {
        element.textContent = targetVal !== undefined && targetVal !== null ? targetVal : '—';
        return;
    }
    if (target === 0) {
        element.textContent = '0';
        return;
    }

    const start = 0;
    const startTime = performance.now();

    function updateCount(currentTime) {
        const elapsed = currentTime - startTime;
        const progress = Math.min(elapsed / duration, 1);
        // Ease-out cubic
        const eased = 1 - Math.pow(1 - progress, 3);
        const current = Math.floor(start + (target - start) * eased);
        element.textContent = current.toLocaleString();

        if (progress < 1) {
            requestAnimationFrame(updateCount);
        } else {
            element.textContent = target.toLocaleString();
        }
    }
    requestAnimationFrame(updateCount);
}

function updateDashboardStats(data) {
    if (!data) return;

    const userEl = document.getElementById('stat-total-users') || document.querySelector('.main-cards .card:nth-child(1) span.text-primary.font-weight-bold');
    const certEl = document.getElementById('stat-total-certs') || document.querySelector('.main-cards .card:nth-child(2) span.text-primary.font-weight-bold');
    const eventEl = document.getElementById('stat-upcoming-events') || document.querySelector('.main-cards .card:nth-child(3) span.text-primary.font-weight-bold');
    const pendingCertEl = document.getElementById('stat-pending-certs') || document.querySelector('.main-cards .card:nth-child(4) span.text-primary.font-weight-bold');

    if (userEl && data.totalUsers !== undefined) animateCountUp(userEl, data.totalUsers);
    if (certEl && data.totalCertificates !== undefined) animateCountUp(certEl, data.totalCertificates);
    if (eventEl && data.upcomingEvents !== undefined) animateCountUp(eventEl, data.upcomingEvents);
    if (pendingCertEl && data.pendingCertificates !== undefined) animateCountUp(pendingCertEl, data.pendingCertificates);
}

// =============================================
// CHART INITIALIZATION AND UPDATES
// =============================================
function initializeCharts() {
    // 1. BAR CHART - Certificate Upload Summary
    const barChartEl = document.querySelector("#bar-chart");
    if (barChartEl) {
        const barChartOptions = {
            series: [{
                name: 'Certificates Uploaded',
                data: [0, 0, 0, 0, 0, 0]
            }],
            chart: {
                type: 'bar',
                height: 330,
                toolbar: { show: false },
                fontFamily: 'Poppins, sans-serif'
            },
            colors: ['#1E3A5F'],
            plotOptions: {
                bar: {
                    borderRadius: 6,
                    horizontal: false,
                    columnWidth: '45%'
                }
            },
            dataLabels: { enabled: false },
            xaxis: {
                categories: ['Month 1', 'Month 2', 'Month 3', 'Month 4', 'Month 5', 'Month 6'],
                axisBorder: { show: false },
                axisTicks: { show: false }
            },
            yaxis: {
                title: { text: "Certificates Uploaded", style: { color: '#64748B', fontWeight: 500 } },
                labels: {
                    formatter: function (val) {
                        return val % 1 === 0 ? val : '';
                    }
                }
            },
            grid: {
                borderColor: '#F1F5F9',
                strokeDashArray: 4
            },
            tooltip: {
                y: {
                    formatter: function(val) {
                        return val + ' certificates';
                    }
                }
            }
        };
        barChart = new ApexCharts(barChartEl, barChartOptions);
        barChart.render();
    }

    // 2. DONUT CHART - Certificate Approval & Rejection Summary
    const pieChartEl = document.querySelector('#pie-chart');
    if (pieChartEl) {
        const pieChartOptions = {
            series: [0, 0, 0],
            chart: {
                type: 'donut',
                height: 330,
                toolbar: { show: false },
                fontFamily: 'Poppins, sans-serif'
            },
            labels: ['Approved', 'Pending', 'Rejected'],
            colors: ['#10B981', '#F59E0B', '#EF4444'],
            dataLabels: {
                enabled: true,
                formatter: function (val, opts) {
                    return opts.w.globals.series[opts.seriesIndex];
                }
            },
            stroke: {
                width: 2,
                colors: ['#ffffff']
            },
            legend: {
                position: 'bottom',
                fontFamily: 'Poppins, sans-serif',
                markers: { radius: 12 }
            },
            plotOptions: {
                pie: {
                    donut: {
                        size: '68%',
                        labels: {
                            show: true,
                            name: { show: true, fontSize: '13px' },
                            value: {
                                show: true,
                                fontSize: '20px',
                                fontWeight: 700,
                                formatter: function(val) {
                                    return val;
                                }
                            },
                            total: {
                                show: true,
                                label: 'Total',
                                color: '#1E3A5F',
                                formatter: function (w) {
                                    return w.globals.seriesTotals.reduce((a, b) => a + b, 0);
                                }
                            }
                        }
                    }
                }
            },
            tooltip: {
                y: {
                    formatter: function(val) {
                        return val + ' certificates';
                    }
                }
            }
        };
        certPieChart = new ApexCharts(pieChartEl, pieChartOptions);
        certPieChart.render();
    }

    // 3. BAR CHART - Certificates by Student Course
    const courseChartEl = document.querySelector("#course-chart");
    if (courseChartEl) {
        const courseChartOptions = {
            series: [{
                name: 'Certificates',
                data: [0]
            }],
            chart: {
                type: 'bar',
                height: 330,
                toolbar: { show: false },
                fontFamily: 'Poppins, sans-serif'
            },
            colors: ['#059669'],
            plotOptions: {
                bar: {
                    borderRadius: 6,
                    horizontal: true,
                    barHeight: '48%',
                    distributed: false
                }
            },
            dataLabels: { enabled: true, style: { fontSize: '12px' } },
            xaxis: {
                categories: ['No Data'],
                labels: {
                    formatter: function (val) {
                        return val % 1 === 0 ? val : '';
                    }
                }
            },
            yaxis: {
                labels: {
                    style: { fontSize: '12px', fontWeight: 500 }
                }
            },
            grid: {
                borderColor: '#F1F5F9',
                strokeDashArray: 4
            },
            tooltip: {
                y: {
                    formatter: function(val) {
                        return val + ' certificates submitted';
                    }
                }
            }
        };
        courseChart = new ApexCharts(courseChartEl, courseChartOptions);
        courseChart.render();
    }

    // 4. AREA CHART - Event Participation & Attendance Report
    const areaChartEl = document.querySelector("#area-chart");
    if (areaChartEl) {
        const areaChartOptions = {
            series: [
                { name: 'Attendees', data: [0, 0, 0, 0, 0, 0] }
            ],
            chart: {
                height: 330,
                type: 'bar',
                toolbar: { show: false },
                fontFamily: 'Poppins, sans-serif'
            },
            colors: ["#6366F1"],
            plotOptions: {
                bar: {
                    borderRadius: 6,
                    columnWidth: '50%',
                    dataLabels: { position: 'top' }
                }
            },
            dataLabels: {
                enabled: true,
                formatter: val => val > 0 ? val : '',
                offsetY: -20,
                style: { fontSize: '12px', colors: ['#1E3A5F'] }
            },
            stroke: { show: false },
            labels: ['Month 1', 'Month 2', 'Month 3', 'Month 4', 'Month 5', 'Month 6'],
            yaxis: { 
                title: { text: 'Number of Students', style: { color: '#64748B', fontWeight: 500 } },
                labels: {
                    formatter: function (val) {
                        return val % 1 === 0 ? val : '';
                    }
                }
            },
            grid: {
                borderColor: '#F1F5F9',
                strokeDashArray: 4
            },
            tooltip: {
                y: {
                    formatter: function(val) {
                        return val + ' attendees';
                    }
                }
            }
        };
        areaChart = new ApexCharts(areaChartEl, areaChartOptions);
        areaChart.render();
    }
}

function updateCharts(chartData) {
    if (!chartData) return;
    
    // 1. Update Certificate Bar Chart
    if (barChart && chartData.certificatesByMonth && chartData.monthLabels) {
        barChart.updateOptions({
            series: [{
                name: 'Certificates Uploaded',
                data: chartData.certificatesByMonth
            }],
            xaxis: {
                categories: chartData.monthLabels
            }
        });
    }

    // 2. Update Status Donut Chart (synchronized with the period filter)
    if (certPieChart && chartData.certStatusCounts) {
        const approved = chartData.certStatusCounts.approved || 0;
        const pending = chartData.certStatusCounts.pending || 0;
        const rejected = chartData.certStatusCounts.rejected || 0;
        certPieChart.updateSeries([approved, pending, rejected]);
    }

    // 3. Update Course Certificate Chart
    if (courseChart && chartData.courseLabels) {
        const labels = chartData.courseLabels.length > 0 ? chartData.courseLabels : ['No Course Data'];
        const values = chartData.courseData && chartData.courseData.length > 0 ? chartData.courseData : [0];
        courseChart.updateOptions({
            series: [{
                name: 'Certificates',
                data: values
            }],
            xaxis: {
                categories: labels
            }
        });
    }

    // 4. Update Event Participation Area Chart with Satisfaction Indicator
    if (areaChart && chartData.eventParticipants && chartData.eventMonthLabels) {
        const ratingText = chartData.avgRating > 0 ? ` (★ ${chartData.avgRating}/5 Satisfaction)` : '';
        areaChart.updateOptions({
            series: [
                { name: `Attendees${ratingText}`, data: chartData.eventParticipants }
            ],
            xaxis: { categories: chartData.eventMonthLabels }
        });
    }
}
// =============================================
// GLOBAL FILTER HANDLER
// =============================================
window.updateDashboardFilter = function() {
    const filterSelect = document.getElementById("chart-period-filter");
    if (!filterSelect) return;
    
    const value = filterSelect.value; // e.g. "2026-1"
    if (!value) return;
    
    const [year, half] = value.split('-');
    
    // Fetch and update charts only
    initializeDashboard(year, half);
}

// Dynamically render dropdown options strictly for periods that contain active data
function renderFilterOptions(activePeriods, selectedPeriod) {
    const filterSelect = document.getElementById("chart-period-filter");
    if (!filterSelect || !Array.isArray(activePeriods)) return;
    
    // Save current user selection if present
    const targetValue = selectedPeriod 
        ? `${selectedPeriod.year}-${selectedPeriod.half}`
        : filterSelect.value;

    filterSelect.innerHTML = '';
    
    activePeriods.forEach(p => {
        const yr = p.yr;
        const hf = parseInt(p.hf);
        const opt = document.createElement("option");
        opt.value = `${yr}-${hf}`;
        opt.textContent = hf === 1 
            ? `${yr} First Half (Jan - Jun)` 
            : `${yr} Second Half (Jul - Dec)`;
        filterSelect.appendChild(opt);
    });

    // Set active selection to current target
    if (targetValue && filterSelect.querySelector(`option[value="${targetValue}"]`)) {
        filterSelect.value = targetValue;
    } else if (filterSelect.options.length > 0) {
        filterSelect.selectedIndex = 0;
    }
}

// =============================================
// MODAL HANDLING FUNCTIONS
// =============================================
function setupModalEventListeners() {
    // User Management Edit Modal
    const editUserModal = document.getElementById("editUserModal");
    const editUserButtons = document.querySelectorAll(".action-btn.edit");
    
    editUserButtons.forEach(button => {
        button.addEventListener("click", function() {
            const row = this.closest("tr");
            const cells = row.querySelectorAll("td");
            
            // Populate modal fields
            document.getElementById("editFirstName").value = cells[0].textContent;
            document.getElementById("editMiddleName").value = cells[1].textContent;
            document.getElementById("editLastName").value = cells[2].textContent;
            document.getElementById("editCourse").value = cells[3].textContent;
            document.getElementById("editYear").value = cells[4].textContent;
            document.getElementById("editSection").value = cells[5].textContent;
            document.getElementById("editIdNumber").value = cells[6].textContent;
            document.getElementById("editEmail").value = cells[7].textContent;
            
            editUserModal.style.display = "block";
        });
    });
    
    // Close modals when clicking outside
    window.addEventListener('click', function(event) {
        const editUserModal = document.getElementById("editUserModal");
        if (editUserModal && event.target === editUserModal) {
            editUserModal.style.display = "none";
        }

        const addEventModal = document.getElementById('addEventModal');
        if (addEventModal && event.target === addEventModal) {
            addEventModal.style.display = "none";
        }

        const editEventModal = document.getElementById('editEventModal');
        if (editEventModal && event.target === editEventModal) {
            editEventModal.style.display = "none";
        }

        const addAdminModal = document.getElementById('addAdminModal');
        if (addAdminModal && event.target === addAdminModal) {
            addAdminModal.style.display = "none";
        }

        const confirmDelEvt = document.getElementById('confirmDeleteEventModal');
        if (confirmDelEvt && event.target === confirmDelEvt) {
            confirmDelEvt.style.display = "none";
        }

        const resEvtModal = document.getElementById('resultEventModal');
        if (resEvtModal && event.target === resEvtModal) {
            resEvtModal.style.display = "none";
        }
    });
}

// Global close functions for modals
window.closeModal = function() {
    document.getElementById("editUserModal").style.display = "none";
}

window.closeEventModal = function() {
    const editModal = document.getElementById("editEventModal");
    if (editModal) editModal.style.display = "none";
}

// Image preview for Edit Event Modal
const editBannerInput = document.getElementById('editEventBanner');
if (editBannerInput) {
    editBannerInput.addEventListener('change', function() {
        const file = this.files[0];
        const wrap = document.getElementById('editBannerPreviewWrap');
        const img = document.getElementById('editBannerPreview');
        if (file && wrap && img) {
            const reader = new FileReader();
            reader.onload = (e) => {
                img.src = e.target.result;
                wrap.style.display = 'block';
            };
            reader.readAsDataURL(file);
        }
    });
}

// Function to fetch and display events (legacy — replaced by fetchAndDisplayEvents below)

// Function to fetch and display events
let allEvents = [];

async function fetchAndDisplayEvents() {
    try {
        if (!window.sb) throw new Error('Supabase not loaded');
        const { data, error } = await window.sb.from('event').select('*').order('dateEvent', { ascending: false });
        if (error) throw error;
        allEvents = data || [];
        displayEvents(allEvents);
    } catch (error) {
        console.error('Error in fetchAndDisplayEvents:', error);
        // Only alert if we're actually on the events page to avoid annoying dashboard alerts
        if (document.querySelector('.event-table')) {
            if (window.showToast) {
                window.showToast('Network error occurred. Please check your connection.', 'error');
            } else {
                alert('Network error occurred. Please check your connection.');
            }
        }
    }
}

// =============================================
// EVENT MANAGEMENT: FILTERING & PAGINATION
// =============================================
let eventCurrentPage = 1;
let eventPageSize = 10;
let eventFilteredList = [];

function populateEventOrganizerFilter(events) {
    const orgSelect = document.getElementById('filterEventOrg');
    if (!orgSelect) return;

    const currentVal = orgSelect.value;
    const orgs = new Set();
    events.forEach(ev => {
        if (ev.hostOrg && ev.hostOrg.trim()) {
            orgs.add(ev.hostOrg.trim());
        }
    });

    orgSelect.innerHTML = '<option value="">All Organizers</option>';
    Array.from(orgs).sort().forEach(org => {
        const opt = document.createElement('option');
        opt.value = org;
        opt.textContent = org;
        if (org === currentVal) opt.selected = true;
        orgSelect.appendChild(opt);
    });
}

function applyEventFilters() {
    const searchInput = document.querySelector('.event-search');
    const statusSelect = document.getElementById('filterEventStatus');
    const orgSelect = document.getElementById('filterEventOrg');
    const dateInput = document.getElementById('filterEventDate');

    const term = searchInput ? searchInput.value.trim().toLowerCase() : '';
    const statusFilter = statusSelect ? statusSelect.value.toLowerCase() : '';
    const orgFilter = orgSelect ? orgSelect.value.toLowerCase() : '';
    const dateFilter = dateInput ? dateInput.value : '';

    const currentDate = new Date();
    currentDate.setHours(0, 0, 0, 0);

    eventFilteredList = allEvents.filter(event => {
        // Search term check
        if (term) {
            const searchableText = [
                event.eventID,
                event.eventName,
                event.venue,
                event.organizerID,
                event.eventStatus,
                event.dateEvent
            ].join(' ').toLowerCase();
            if (!searchableText.includes(term)) return false;
        }

        // Compute effective status
        let effStatus = (event.eventStatus || '').toLowerCase();
        if (event.dateEvent) {
            const evDate = new Date(event.dateEvent);
            evDate.setHours(0, 0, 0, 0);
            if (evDate < currentDate && effStatus !== 'inactive') {
                effStatus = 'inactive'; // Concluded
            } else if (evDate.getTime() === currentDate.getTime() && effStatus === 'upcoming') {
                effStatus = 'active'; // Ongoing
            }
        }

        // Status filter
        if (statusFilter && effStatus !== statusFilter) {
            return false;
        }

        // Organizer filter
        if (orgFilter && (event.organizerID || '').toLowerCase() !== orgFilter) {
            return false;
        }

        // Date filter (matches YYYY-MM-DD)
        if (dateFilter && event.dateEvent) {
            const eventDateStr = event.dateEvent.split(' ')[0];
            if (eventDateStr !== dateFilter) return false;
        }

        return true;
    });

    eventCurrentPage = 1;
    renderEventPage();
}

function renderEventPage() {
    const table = document.querySelector('.event-table');
    if (!table) return;

    let tbody = table.querySelector('tbody') || document.getElementById('eventTableBody');
    if (!tbody) {
        tbody = document.createElement('tbody');
        tbody.id = 'eventTableBody';
        table.appendChild(tbody);
    }
    tbody.innerHTML = '';

    const totalEvents = eventFilteredList.length;
    const totalPages = Math.max(1, Math.ceil(totalEvents / eventPageSize));
    if (eventCurrentPage > totalPages) eventCurrentPage = totalPages;

    const startIndex = (eventCurrentPage - 1) * eventPageSize;
    const endIndex = Math.min(startIndex + eventPageSize, totalEvents);
    const pageEvents = eventFilteredList.slice(startIndex, endIndex);

    // Update pagination controls
    const rangeEl = document.getElementById('eventPaginationRange');
    const totalEl = document.getElementById('eventPaginationTotal');
    const indicatorEl = document.getElementById('eventPageIndicator');
    const prevBtn = document.getElementById('eventPrevPage');
    const nextBtn = document.getElementById('eventNextPage');

    if (rangeEl) rangeEl.textContent = totalEvents > 0 ? `${startIndex + 1}-${endIndex}` : '0-0';
    if (totalEl) totalEl.textContent = totalEvents;
    if (indicatorEl) indicatorEl.textContent = `Page ${eventCurrentPage} of ${totalPages}`;
    if (prevBtn) prevBtn.disabled = eventCurrentPage <= 1;
    if (nextBtn) nextBtn.disabled = eventCurrentPage >= totalPages;

    if (pageEvents.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="no-events" style="text-align: center; padding: 25px; color: #64748b;">No events found matching your filters</td></tr>';
        return;
    }

    const currentDate = new Date();
    currentDate.setHours(0, 0, 0, 0);

    pageEvents.forEach(event => {
        const row = document.createElement('tr');
        const eventDate = new Date(event.dateEvent);
        eventDate.setHours(0, 0, 0, 0);

        let displayStatus = event.eventStatus;
        let statusClass = (event.eventStatus || '').toLowerCase();

        if (eventDate < currentDate && event.eventStatus !== 'inactive') {
            displayStatus = 'Concluded';
            statusClass = 'inactive';
        } else if (eventDate.getTime() === currentDate.getTime() && event.eventStatus === 'upcoming') {
            displayStatus = 'Ongoing';
            statusClass = 'active';
        }

        const formattedDate = eventDate.toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
        });

        row.className = 'event-triage-row';
        row.innerHTML = `
            <td class="cell-event-id" data-label="Event ID"><strong>${escH(event.eventID)}</strong></td>
            <td class="cell-event-title" data-label="Title">${escH(event.eventName)}</td>
            <td class="cell-event-venue" data-label="Venue">${escH(event.venue)}</td>
            <td class="cell-event-date" data-label="Date">${escH(formattedDate)}</td>
            <td class="cell-event-org" data-label="Organizer">${escH(event.hostOrg)}</td>
            <td class="cell-event-status" data-label="Status"><span class="status ${escH(statusClass)}">${escH(displayStatus)}</span></td>
            <td class="cell-event-action" data-label="Actions">
                <button type="button" class="view-btn view-event-detail-btn" style="display: inline-flex; align-items: center; gap: 4px; padding: 6px 12px; font-size: 12.5px; font-weight: 600; color: #3b82f6; background: rgba(59, 130, 246, 0.08); border: 1px solid rgba(59, 130, 246, 0.2); border-radius: 6px; cursor: pointer;">
                    <span class="material-icons-outlined" style="font-size: 16px;">visibility</span> View Details
                </button>
            </td>
        `;

        const viewBtn = row.querySelector('.view-event-detail-btn');
        if (viewBtn) {
            viewBtn.addEventListener('click', () => openEventDetailsModal(event, displayStatus, statusClass, formattedDate));
        }

        tbody.appendChild(row);
    });
}

function setupEventSearchFilter() {
    const searchInput = document.querySelector('.event-search');
    const statusSelect = document.getElementById('filterEventStatus');
    const orgSelect = document.getElementById('filterEventOrg');
    const dateInput = document.getElementById('filterEventDate');
    const resetBtn = document.getElementById('resetEventFiltersBtn');
    const pageSizeSelect = document.getElementById('eventPageSize');
    const prevBtn = document.getElementById('eventPrevPage');
    const nextBtn = document.getElementById('eventNextPage');

    if (searchInput) searchInput.addEventListener('input', applyEventFilters);
    if (statusSelect) statusSelect.addEventListener('change', applyEventFilters);
    if (orgSelect) orgSelect.addEventListener('change', applyEventFilters);
    if (dateInput) dateInput.addEventListener('change', applyEventFilters);

    if (resetBtn) {
        resetBtn.addEventListener('click', () => {
            if (searchInput) searchInput.value = '';
            if (statusSelect) statusSelect.value = '';
            if (orgSelect) orgSelect.value = '';
            if (dateInput) dateInput.value = '';
            applyEventFilters();
        });
    }

    if (pageSizeSelect) {
        pageSizeSelect.addEventListener('change', function () {
            eventPageSize = parseInt(this.value, 10) || 10;
            eventCurrentPage = 1;
            renderEventPage();
        });
    }

    if (prevBtn) {
        prevBtn.addEventListener('click', () => {
            if (eventCurrentPage > 1) {
                eventCurrentPage--;
                renderEventPage();
            }
        });
    }

    if (nextBtn) {
        nextBtn.addEventListener('click', () => {
            const totalPages = Math.ceil(eventFilteredList.length / eventPageSize);
            if (eventCurrentPage < totalPages) {
                eventCurrentPage++;
                renderEventPage();
            }
        });
    }
}

function displayEvents(events) {
    allEvents = Array.isArray(events) ? events : [];
    populateEventOrganizerFilter(allEvents);
    applyEventFilters();
}

function openEventDetailsModal(event, displayStatus, statusClass, formattedDate) {
    const modal = document.getElementById('viewEventModal');
    if (!modal) return;

    document.getElementById('viewEventId').textContent = event.eventID || '-';
    document.getElementById('viewEventTitle').textContent = event.eventName || '-';
    document.getElementById('viewEventVenue').textContent = event.venue || '-';
    document.getElementById('viewEventDate').textContent = formattedDate || (event.dateEvent || '-');
    document.getElementById('viewEventOrg').textContent = event.hostOrg || '-';
    document.getElementById('viewEventOrganizerId').textContent = event.organizerID || 'Admin Created';

    const statusEl = document.getElementById('viewEventStatus');
    if (statusEl) {
        statusEl.innerHTML = `<span class="status ${escH(statusClass)}">${escH(displayStatus)}</span>`;
    }

    // Target audience formatting
    const targetEl = document.getElementById('viewEventTarget');
    if (targetEl) {
        let targets = [];
        if (event.targetYearLevels && event.targetYearLevels !== 'all') {
            try {
                const parsedYl = JSON.parse(event.targetYearLevels);
                if (Array.isArray(parsedYl) && parsedYl.length > 0) {
                    targets.push(`Year Levels: ${parsedYl.join(', ')}`);
                }
            } catch (e) {
                targets.push(`Year: ${event.targetYearLevels}`);
            }
        }
        if (event.targetSections && event.targetSections !== 'all') {
            try {
                const parsedSec = JSON.parse(event.targetSections);
                if (Array.isArray(parsedSec) && parsedSec.length > 0) {
                    targets.push(`Sections: ${parsedSec.join(', ')}`);
                }
            } catch (e) {
                targets.push(`Section: ${event.targetSections}`);
            }
        }
        targetEl.textContent = targets.length > 0 ? targets.join(' | ') : 'All Students (Open to all years & sections)';
    }

    // Event Description
    const descEl = document.getElementById('viewEventDescription');
    if (descEl) {
        descEl.textContent = (event.eventDescription && event.eventDescription.trim()) ? event.eventDescription : 'No description provided for this event.';
    }

    // Event Banner
    const bannerContainer = document.getElementById('viewEventBannerContainer');
    const bannerImg = document.getElementById('viewEventBanner');
    if (bannerContainer && bannerImg) {
        let bannerPath = event.imagePath || '';
        if (bannerPath && bannerPath.trim() !== '') {
            if (!bannerPath.startsWith('http') && !bannerPath.startsWith('/')) {
                bannerPath = '/' + bannerPath;
            }
            bannerImg.src = bannerPath;
            bannerContainer.style.display = 'block';
        } else {
            bannerContainer.style.display = 'none';
        }
    }

    modal.style.display = 'block';
}

function setupViewEventModalEvents() {
    const modal = document.getElementById('viewEventModal');
    if (!modal) return;

    const closeBtn = document.getElementById('closeViewEventModal');
    const closeActionBtn = document.getElementById('closeViewEventBtn');

    if (closeBtn) closeBtn.onclick = () => modal.style.display = 'none';
    if (closeActionBtn) closeActionBtn.onclick = () => modal.style.display = 'none';

    window.addEventListener('click', (e) => {
        if (e.target === modal) {
            modal.style.display = 'none';
        }
    });
}

// Initialize when page loads
document.addEventListener('DOMContentLoaded', () => {
    setupEventSearchFilter();
    setupViewEventModalEvents();
    fetchAndDisplayEvents();
});
// Add Admin Modal Handling
const addAdminModal = document.getElementById('addAdminModal');
const openAddAdminBtn = document.getElementById('openAddAdminModal');
const closeAddAdminBtn = document.getElementById('closeAddAdmin');
const addAdminForm = document.getElementById('addAdminForm');

if (openAddAdminBtn && addAdminModal) {
    openAddAdminBtn.addEventListener('click', () => {
        addAdminModal.style.display = 'block';
    });
    
    closeAddAdminBtn.addEventListener('click', () => {
        addAdminModal.style.display = 'none';
    });
    
    addAdminForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const adminData = {
            id: addAdminForm.adminId.value.trim(),
            lastName: addAdminForm.lastName.value.trim(),
            firstName: addAdminForm.firstName.value.trim(),
            middleName: addAdminForm.middleName.value.trim(),
            password: addAdminForm.password.value
        };
        console.log('New Admin Data:', adminData);
        addAdminForm.reset();
        addAdminModal.style.display = 'none';
    });
}
