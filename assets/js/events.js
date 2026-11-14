// ==================== Fetch Events from Database ====================
function escapeHtml(text) {
    if (!text) return '';
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

document.addEventListener('DOMContentLoaded', function() {
    // Initialize tabs first
    initEventTabs();
    
    // Then fetch events
    fetchEvents();
});

// Initialize tab functionality
function initEventTabs() {
    const tabs = document.querySelectorAll('.event-tab');
    tabs.forEach(tab => {
        tab.addEventListener('click', function() {
            // Remove active class from all tabs
            tabs.forEach(t => t.classList.remove('active'));
            
            // Add active class to clicked tab
            this.classList.add('active');
            
            // Get the tab type from data attribute
            const tabType = this.dataset.tab;
            
            // Hide all event containers
            document.querySelectorAll('.event-cards-container').forEach(container => {
                container.classList.remove('active');
            });
            
            // Show the selected container
            const targetContainer = document.getElementById(`${tabType}-events`);
            if (targetContainer) {
                targetContainer.classList.add('active');
            }
        });
    });
    
    // Activate first tab by default
    if (tabs.length > 0) {
        tabs[0].click();
    }
}

function showEventSkeletons() {
    const skeletonHTML = `
        <div class="skeleton-card">
            <div class="skeleton skeleton-image"></div>
            <div class="skeleton skeleton-title"></div>
            <div class="skeleton skeleton-text"></div>
            <div class="skeleton skeleton-text short"></div>
        </div>
    `.repeat(3);

    document.querySelectorAll('.event-cards-container').forEach(container => {
        container.innerHTML = skeletonHTML;
    });
}

async function fetchEvents() {
    try {
        showEventSkeletons();

        // If offline, load from IndexedDB cache
        if (!navigator.onLine) {
            await loadCachedEventsData();
            return;
        }

        if (!window.sb) throw new Error('Supabase not loaded');

    // Fix events.js — eventStatus column name in auto-update queries
        // Auto-update event statuses based on current time
        const now = new Date().toISOString();
        const today = new Date().toISOString().split('T')[0];

        // Set active: started today and time has passed
        await window.sb.from('event')
            .update({ eventStatus: 'active' })
            .eq('eventStatus', 'upcoming')
            .lte('dateEvent', now)
            .gte('dateEvent', today);

        // Set inactive: date was before today
        await window.sb.from('event')
            .update({ eventStatus: 'inactive' })
            .in('eventStatus', ['upcoming', 'active'])
            .lt('dateEvent', today);

        // Fetch all events
        const { data: events, error } = await window.sb
            .from('event')
            .select('*')
            .order('dateEvent', { ascending: false });

        if (error) throw error;

        eventDataCache = events || [];

        // Cache for offline
        if (window.PortifyOffline && window.PortifyOffline.cacheEvents) {
            window.PortifyOffline.cacheEvents(eventDataCache);
        }

        displayEvents(eventDataCache);
        await fetchUserAttendanceStatus();

    } catch (error) {
        console.error('Fetch Error:', error);
        const loaded = await loadCachedEventsData();
        if (!loaded) showError('Failed to load events. Please try again later.');
    }
}

async function loadCachedEventsData() {
    let cached = null;
    if (window.PortifyOffline && window.PortifyOffline.getCachedEvents) {
        try {
            cached = await window.PortifyOffline.getCachedEvents();
        } catch (e) {
            console.warn('[Events] Offline cache read failed:', e);
        }
    }

    if (!cached || !cached.length) {
        try {
            const raw = localStorage.getItem('portify_cached_events_backup');
            if (raw) cached = JSON.parse(raw);
        } catch (e) {}
    }

    if (cached && cached.length > 0) {
        eventDataCache = cached;
        displayEvents(eventDataCache);
        console.log('[Events] Loaded from offline cache.');
        return true;
    }
    return false;
}

function displayEvents(events) {
    // Clear existing content
    document.querySelectorAll('.event-cards-container').forEach(container => {
        container.innerHTML = '';
    });

    // Group events by status dynamically (Solution A)
    const eventsByStatus = {
        upcoming: [],
        active: [],
        inactive: []
    };

    events.forEach(event => {
        const comp = window.getComputedEventStatus ? window.getComputedEventStatus(event) : { status: event.eventStatus || 'upcoming' };
        if (comp.status === 'upcoming') {
            eventsByStatus.upcoming.push(event);
        } else if (comp.status === 'active') {
            eventsByStatus.active.push(event);
        } else {
            eventsByStatus.inactive.push(event);
        }
    });

    // Populate each container
    populateEventContainer('upcoming', eventsByStatus.upcoming);
    populateEventContainer('ongoing', eventsByStatus.active);
    populateEventContainer('concluded', eventsByStatus.inactive);

    // If any container is empty, show rich empty state
    document.querySelectorAll('.event-cards-container').forEach(container => {
        if (container.children.length === 0) {
            const tabType = container.id.replace('-events', '');
            const statusConfig = {
                'upcoming': { title: 'No Upcoming Events', desc: 'There are currently no upcoming events scheduled. Check back soon for new workshops and seminars.' },
                'ongoing': { title: 'No Ongoing Events', desc: 'There are no active events taking place right now. Check the Upcoming tab for future events.' },
                'concluded': { title: 'No Concluded Events', desc: 'Concluded events will be recorded and displayed here once finished.' }
            }[tabType] || { title: 'No Events Found', desc: 'Please check back again later.' };
            
            container.innerHTML = `
                <div class="empty-state-box">
                    <i class="ri-calendar-event-line empty-state-icon"></i>
                    <h3 class="empty-state-title">${statusConfig.title}</h3>
                    <p class="empty-state-subtitle">${statusConfig.desc}</p>
                </div>
            `;
        }
    });
}

function populateEventContainer(type, events) {
    const container = document.getElementById(`${type}-events`);
    if (!container) {
        console.error(`Container not found: ${type}-events`);
        return;
    }

    events.forEach(event => {
        container.appendChild(createEventCard(event));
    });
}

function createEventCard(event) {
    const card = document.createElement('div');
    card.className = 'event-card';
    card.dataset.eventId = event.eventID;
    
    const comp = window.getComputedEventStatus ? window.getComputedEventStatus(event) : { status: event.eventStatus || 'upcoming', label: 'Upcoming' };
    const statusClass = comp.status === 'upcoming' ? 'upcoming' : 
                      comp.status === 'active' ? 'ongoing' : 'concluded';
    
    const statusText = comp.label || (comp.status === 'upcoming' ? 'Upcoming' : 
                     comp.status === 'active' ? 'Ongoing' : 'Concluded');

    // Format date and time
    const eventDate = new Date(event.dateEvent);
    const formattedDate = eventDate.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    });
    const formattedTime = eventDate.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit'
    });

    const safeEventId = JSON.stringify(String(event.eventID));
    const safeTitle = escapeHtml(event.eventName);
    const safeDesc = escapeHtml(event.eventDescription || 'No description available');
    let safeImage = event.imagePath ? event.imagePath.trim() : '';
    if (!safeImage || safeImage === 'Header.png') {
        safeImage = '/assets/img/header-events.png';
    } else if (!safeImage.startsWith('http') && !safeImage.startsWith('/')) {
        safeImage = '/' + safeImage.replace(/^\.\.\//, '');
    }
    safeImage = escapeHtml(safeImage);

    card.innerHTML = `
        <div class="event-card-image">
            <img src="${safeImage}" alt="${safeTitle}" onerror="this.src='/assets/img/header-events.png'">
        </div>
        <div class="event-card-content">
            <span class="event-card-status ${statusClass}">${statusText}</span>
            <h3 class="event-card-title">${safeTitle}</h3>
            <div class="event-card-date">
                <i class="ri-calendar-line"></i>
                <span>${formattedDate} at ${formattedTime}</span>
            </div>
            <p class="event-card-description">
                ${safeDesc}
            </p>
            <div class="event-card-actions">
                <button class="event-card-button secondary" onclick='viewEventDetails(${safeEventId})'>View Details</button>
                ${getActionButton(event)}
            </div>
        </div>
    `;
    
    return card;
}

function getActionButton(event) {
    const safeEventId = JSON.stringify(String(event.eventID));
    const comp = window.getComputedEventStatus ? window.getComputedEventStatus(event) : { status: event.eventStatus || 'upcoming', isConcluded: event.eventStatus === 'inactive' };

    if (!comp.isConcluded && comp.status !== 'inactive') {
        return `<button class="event-card-button qr-btn" onclick='showEventQrPass(${safeEventId})'><i class="ri-qr-code-line"></i> QR Pass</button>`;
    } else {
        return `<button class="event-card-button primary" disabled>Event Ended</button>`;
    }
}

function showError(message) {
    document.querySelectorAll('.event-cards-container').forEach(container => {
        container.innerHTML = `<div class="error">${message}</div>`;
    });
}

function showStatusModal(title, message, type = 'info') {
    const modal = document.getElementById('status-modal');
    const titleEl = document.getElementById('status-modal-title');
    const messageEl = document.getElementById('status-modal-message');
    const iconWrap = document.getElementById('status-modal-icon');
    const okBtn = document.getElementById('status-modal-ok-btn');

    if (!modal || !titleEl || !messageEl || !iconWrap || !okBtn) {
        alert(message);
        return;
    }

    titleEl.textContent = title;
    messageEl.textContent = message;
    iconWrap.className = 'status-modal-icon';

    if (type === 'success') {
        iconWrap.classList.add('success');
        iconWrap.innerHTML = '<i class="ri-check-line"></i>';
    } else if (type === 'warning') {
        iconWrap.classList.add('warning');
        iconWrap.innerHTML = '<i class="ri-alert-line"></i>';
    } else if (type === 'error') {
        iconWrap.classList.add('error');
        iconWrap.innerHTML = '<i class="ri-close-line"></i>';
    } else {
        iconWrap.innerHTML = '<i class="ri-information-line"></i>';
    }

    okBtn.onclick = function() {
        modal.classList.remove('active');
    };

    modal.classList.add('active');
}

function closeStatusModal() {
    const modal = document.getElementById('status-modal');
    if (modal) {
        modal.classList.remove('active');
    }
}

let eventDataCache = [];
let userAttendanceMap = new Map();

function getEventById(eventId) {
    const normalizedId = String(eventId);
    return eventDataCache.find(event => String(event.eventID) === normalizedId);
}

async function fetchUserAttendanceStatus() {
    if (sessionStorage.getItem('isLoggedIn') !== 'true' && localStorage.getItem('isLoggedIn') !== 'true') return;
    if (!window.sb) return;

    try {
        const { data: { session } } = await window.sb.auth.getSession();
        if (!session) return;

        let studentID = sessionStorage.getItem('username') || localStorage.getItem('username');

        // Self-heal: look up studentID from Supabase session if storage is empty
        if (!studentID && session.user.email) {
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

        if (!studentID) return;

        const { data: attended, error } = await window.sb
            .from('event_participation')
            .select('eventID, participationID')
            .eq('studentID', studentID);

        if (error) throw error;

        userAttendanceMap = new Map();
        (attended || []).forEach(item => {
            if (item.eventID && item.participationID) {
                userAttendanceMap.set(String(item.eventID), String(item.participationID));
            }
        });

        applyAttendanceStateToCards();
    } catch (error) {
        console.warn('Attendance status unavailable:', error);
    }
}

function applyAttendanceStateToCards() {
    document.querySelectorAll('.event-card').forEach(card => {
        const eventId = String(card.dataset.eventId || '');
        const participationID = userAttendanceMap.get(eventId);

        if (!participationID) {
            return;
        }

        const statusBadge = card.querySelector('.event-card-status');
        if (statusBadge) {
            statusBadge.textContent = 'Attended';
            statusBadge.classList.remove('ongoing', 'upcoming', 'concluded');
            statusBadge.classList.add('attended');
        }

        const actionButton = card.querySelector('.event-card-button.primary, .event-card-button.qr-btn, .attended-badge');
        if (actionButton) {
            actionButton.outerHTML = `
                <span class="attended-badge" title="Verified Attendance | ID: ${participationID}">
                    <i class="ri-checkbox-circle-fill"></i> Attended
                </span>
            `;
        }
    });
}

function viewEventDetails(eventId) {
    const event = getEventById(eventId);
    const modal = document.getElementById('event-modal');

    if (!event || !modal) {
        alert('Event details are not available right now.');
        return;
    }

    const modalImage = document.getElementById('modal-image');
    const modalTitle = document.getElementById('modal-title');
    const modalDate = document.getElementById('modal-date');
    const modalTime = document.getElementById('modal-time');
    const modalLocation = document.getElementById('modal-location');
    const modalSpeaker = document.getElementById('modal-speaker');
    const modalDescription = document.getElementById('modal-description');
    const modalPrimaryBtn = document.getElementById('modal-primary-btn');
    const existingParticipationID = userAttendanceMap.get(String(event.eventID));

    const eventDate = new Date(event.dateEvent);
    const formattedDate = eventDate.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    });
    const formattedTime = eventDate.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit'
    });

    let modalImgSrc = event.imagePath ? event.imagePath.trim() : '';
    if (!modalImgSrc || modalImgSrc === 'Header.png') {
        modalImgSrc = '/assets/img/header-events.png';
    } else if (!modalImgSrc.startsWith('http') && !modalImgSrc.startsWith('/')) {
        modalImgSrc = '/' + modalImgSrc.replace(/^\.\.\//, '');
    }
    modalImage.src = modalImgSrc;
    modalImage.alt = event.eventName;
    modalTitle.textContent = event.eventName;
    modalDate.textContent = formattedDate;
    modalTime.textContent = formattedTime;
    modalLocation.textContent = event.venue || 'Campus';
    modalSpeaker.textContent = event.organizerID || 'PORTIFY';
    modalDescription.textContent = event.eventDescription || 'No description available';

    if (existingParticipationID) {
        modalPrimaryBtn.outerHTML = `
            <div id="modal-primary-btn" class="attended-badge modal-attended-badge" title="Verified Attendance | ID: ${existingParticipationID}">
                <i class="ri-checkbox-circle-fill"></i> Attended
                <span class="attendance-id-hint">ID: ${existingParticipationID}</span>
            </div>
        `;
    } else {
        // In case previous view changed it into a div.attended-badge, restore it as a button if needed
        if (modalPrimaryBtn.tagName.toLowerCase() !== 'button') {
            const newBtn = document.createElement('button');
            newBtn.id = 'modal-primary-btn';
            newBtn.className = 'btn primary';
            modalPrimaryBtn.parentNode.replaceChild(newBtn, modalPrimaryBtn);
            return viewEventDetails(eventId);
        }

        const comp = window.getComputedEventStatus ? window.getComputedEventStatus(event) : { status: event.eventStatus || 'upcoming', isConcluded: event.eventStatus === 'inactive' };

        if (comp.isConcluded || comp.status === 'inactive') {
            modalPrimaryBtn.className = 'btn primary';
            modalPrimaryBtn.textContent = 'Event Ended';
            modalPrimaryBtn.disabled = true;
            modalPrimaryBtn.onclick = null;
        } else {
            // Allow check-in only within 30 minutes before start or when active
            const eventTime = event.dateEvent ? new Date(event.dateEvent).getTime() : null;
            const now = Date.now();
            const thirtyMinBefore = eventTime ? eventTime - (30 * 60 * 1000) : null;
            const canCheckIn = comp.status === 'active' ||
                               (comp.status === 'upcoming' && thirtyMinBefore && now >= thirtyMinBefore);

            if (canCheckIn) {
                modalPrimaryBtn.className = 'btn primary';
                modalPrimaryBtn.innerHTML = `<i class="ri-qr-code-line"></i> View QR Pass`;
                modalPrimaryBtn.disabled = false;
                modalPrimaryBtn.onclick = function() {
                    closeModal();
                    showEventQrPass(event.eventID);
                };
            } else {
                const minsUntil = eventTime ? Math.ceil((eventTime - now) / 60000) : null;
                modalPrimaryBtn.className = 'btn primary';
                modalPrimaryBtn.innerHTML = `<i class="ri-time-line"></i> Not Yet Open`;
                modalPrimaryBtn.disabled = true;
                modalPrimaryBtn.title = minsUntil ? `Check-in opens 30 minutes before the event (${minsUntil} min away)` : '';
                modalPrimaryBtn.onclick = null;
            }
        }
    }

    modal.classList.add('active');
}

function closeModal() {
    const modal = document.getElementById('event-modal');
    if (modal) {
        modal.classList.remove('active');
    }
}

async function reserveEvent(eventId) {
    const isLoggedIn = sessionStorage.getItem('isLoggedIn');
    if (isLoggedIn !== 'true') {
        showStatusModal('Login Required', 'Please login to view this event.', 'warning');
        setTimeout(() => {
            window.location.href = (window.__PORTIFY_ROOT || '') + 'views/auth/login.html';
        }, 800);
        return;
    }

    const event = getEventById(eventId);
    if (event) {
        showStatusModal('Event Details', `${event.eventName || 'This event'} is upcoming. Please check the details before the event date.`, 'info');
        return;
    }

    showStatusModal('Event Details', 'This event is upcoming.', 'info');
}

function openAttendanceModal(eventId) {
    const isLoggedIn = sessionStorage.getItem('isLoggedIn');
    if (isLoggedIn !== 'true') {
        showStatusModal('Login Required', 'Please login to mark attendance', 'warning');
        setTimeout(() => {
            window.location.href = (window.__PORTIFY_ROOT || '') + 'views/auth/login.html';
        }, 800);
        return;
    }

    const existingParticipationID = userAttendanceMap.get(String(eventId));
    if (existingParticipationID) {
        showStatusModal('Attendance Already Marked', `Your attendance ID is: ${existingParticipationID}`, 'info');
        return;
    }

    const event = getEventById(eventId);
    const modal = document.getElementById('attendance-modal');
    const title = document.getElementById('attendance-event-name');
    const confirmBtn = document.getElementById('confirm-attendance-btn');

    if (!event || !modal || !title || !confirmBtn) {
        alert('Attendance confirmation is not available right now.');
        return;
    }

    title.textContent = event.eventName || 'This event';
    confirmBtn.onclick = function() {
        modal.classList.remove('active');
        attendEvent(eventId);
    };

    modal.classList.add('active');
}

function closeAttendanceModal() {
    const modal = document.getElementById('attendance-modal');
    if (modal) {
        modal.classList.remove('active');
    }
}

// ==================== Event Actions ====================
async function attendEvent(eventId) {
    const isLoggedIn = sessionStorage.getItem('isLoggedIn');
    if (isLoggedIn !== 'true') {
        showStatusModal('Login Required', 'Please login to mark attendance', 'warning');
        setTimeout(() => {
            window.location.href = (window.__PORTIFY_ROOT || '') + 'views/auth/login.html';
        }, 800);
        return;
    }

    const existingParticipationID = userAttendanceMap.get(String(eventId));
    if (existingParticipationID) {
        updateAttendanceUI(eventId, existingParticipationID);
        showStatusModal('Attendance Already Marked', `Your attendance ID is: ${existingParticipationID}`, 'info');
        return;
    }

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
                }
            }
        }
        if (!studentID) throw new Error('No student ID');

        // Check time restriction — 30 min before start
        const event = getEventById(eventId);
        if (event) {
            const eventTime = event.dateEvent ? new Date(event.dateEvent).getTime() : null;
            const now = Date.now();
            if (eventTime) {
                if (eventTime < now) {
                    showStatusModal('Event Passed', 'This event has already concluded.', 'error');
                    return;
                }
                const thirtyMin = eventTime - (30 * 60 * 1000);
                if (now < thirtyMin) {
                    const minsUntil = Math.ceil((eventTime - now) / 60000);
                    showStatusModal('Too Early', `Check-in opens 30 minutes before the event. ${minsUntil} min remaining.`, 'warning');
                    return;
                }
            }
        }

        // Check for duplicate
        const { data: existing } = await window.sb
            .from('event_participation')
            .select('participationID')
            .eq('eventID', String(eventId))
            .eq('studentID', studentID)
            .single();

        if (existing) {
            userAttendanceMap.set(String(eventId), String(existing.participationID));
            updateAttendanceUI(eventId, existing.participationID);
            showStatusModal('Already Attended', `Your attendance ID: ${existing.participationID}`, 'info');
            return;
        }

        // Insert attendance record — let Supabase generate the uuid PK
        const { data: inserted, error } = await window.sb
            .from('event_participation')
            .insert({ eventID: String(eventId), studentID, role: 'participant' })
            .select('participationID')
            .single();

        if (error) throw error;
        const participationID = inserted?.participationID || 'RECORDED';

        userAttendanceMap.set(String(eventId), participationID);
        updateAttendanceUI(eventId, participationID);
        showStatusModal('Success', 'Attendance marked successfully!', 'success');
        if (typeof window.showToast === 'function') {
            window.showToast('Attendance recorded! ID: ' + participationID, 'success');
        }

    } catch (error) {
        console.error('Error:', error);
        showStatusModal('Attendance Error', 'Failed to mark attendance. Please try again.', 'error');
    }
}

function updateAttendanceUI(eventId, participationID) {
    const eventCard = document.querySelector(`.event-card[data-event-id="${eventId}"]`);
    if (eventCard) {
        // Update status badge
        const statusBadge = eventCard.querySelector('.event-card-status');
        if (statusBadge) {
            statusBadge.textContent = 'Attended';
            statusBadge.classList.remove('ongoing', 'upcoming');
            statusBadge.classList.add('attended');
        }
        
        // Update action button to verified badge
        const actionButton = eventCard.querySelector('.event-card-button.primary, .event-card-button.qr-btn, .attended-badge');
        if (actionButton) {
            actionButton.outerHTML = `
                <span class="attended-badge" title="Verified Attendance | ID: ${participationID}">
                    <i class="ri-checkbox-circle-fill"></i> Attended
                </span>
            `;
        }
    }
}

// =====================================
// Digital Event QR Attendance Pass Modal
// =====================================
let currentQrInstance = null;

async function showEventQrPass(eventId) {
    const isLoggedIn = sessionStorage.getItem('isLoggedIn');
    if (isLoggedIn !== 'true') {
        showStatusModal('Login Required', 'Please login to generate your attendance QR pass.', 'warning');
        setTimeout(() => {
            window.location.href = (window.__PORTIFY_ROOT || '') + 'views/auth/login.html';
        }, 800);
        return;
    }

    const event = getEventById(eventId);
    if (event) {
        const comp = window.getComputedEventStatus ? window.getComputedEventStatus(event) : { isConcluded: event.eventStatus === 'inactive' };
        if (comp.isConcluded) {
            showStatusModal('Event Concluded', 'This event has already ended. QR attendance pass is no longer available.', 'warning');
            return;
        }
    }
    const modal = document.getElementById('qr-ticket-modal');
    const qrContainer = document.getElementById('qrcode-container');
    const titleEl = document.getElementById('qr-event-title');
    const metaEl = document.getElementById('qr-event-meta');
    const studentNameEl = document.getElementById('qr-student-name');
    const studentIdEl = document.getElementById('qr-student-id');

    if (!modal || !qrContainer) {
        alert('QR Pass modal unavailable.');
        return;
    }

    // Retrieve active student details
    let studentId = '';
    let studentName = '';

    // Check userData or username in sessionStorage
    try {
        const rawUserData = sessionStorage.getItem('userData');
        if (rawUserData) {
            const parsed = JSON.parse(rawUserData);
            studentId = parsed.id || '';
            studentName = parsed.name || '';
        }
    } catch (e) {}

    if (!studentId) {
        studentId = sessionStorage.getItem('username') || sessionStorage.getItem('userId') || sessionStorage.getItem('user_id') || '';
    }

    // Always fetch latest real profile data to ensure 100% accuracy
    try {
        if (window.sb) {
            const { data: { session } } = await window.sb.auth.getSession();
            if (session) {
                const sbStudentID = sessionStorage.getItem('username') || localStorage.getItem('username');
                if (sbStudentID) {
                    const { data: profile } = await window.sb
                        .from('student')
                        .select('studentID, fName, lName')
                        .eq('studentID', sbStudentID)
                        .single();
                    if (profile) {
                        studentId = profile.studentID || studentId;
                        studentName = `${profile.fName || ''} ${profile.lName || ''}`.trim() || studentName;
                        sessionStorage.setItem('username', studentId);
                        sessionStorage.setItem('userData', JSON.stringify({ id: studentId, name: studentName }));
                    }
                }
            }
        }
    } catch (e) {
        console.warn('Profile fetch error:', e);
    }

    if (!studentId) {
        showStatusModal('Session Expired', 'Please log in again to generate your official pass.', 'warning');
        setTimeout(() => {
            window.location.href = '/login';
        }, 1200);
        return;
    }

    // Set event metadata
    titleEl.textContent = event ? event.eventName : 'Event Pass';
    const eventDate = event ? new Date(event.dateEvent).toLocaleDateString('en-US', {
        month: 'short', day: 'numeric', year: 'numeric'
    }) : 'Scheduled Date';
    const venue = event ? (event.venue || 'Campus Venue') : 'Campus Venue';
    metaEl.innerHTML = `<i class="ri-calendar-line"></i> ${eventDate} &bull; <i class="ri-map-pin-line"></i> ${escapeHtml(venue)}`;

    studentNameEl.textContent = studentName;
    studentIdEl.textContent = `ID: ${studentId}`;

    // Clean previous QR
    qrContainer.innerHTML = '';

    // Create JSON payload for scanner
    const qrPayload = JSON.stringify({
        studentID: String(studentId),
        eventID: String(eventId),
        generatedAt: Math.floor(Date.now() / 1000)
    });

    if (typeof QRCode === 'function') {
        currentQrInstance = new QRCode(qrContainer, {
            text: qrPayload,
            width: 180,
            height: 180,
            colorDark: '#0f1f36',
            colorLight: '#ffffff',
            correctLevel: QRCode.CorrectLevel.H
        });
    } else {
        qrContainer.innerHTML = `<p style="color:red; font-size:12px;">QR library failed to load.</p>`;
    }

    modal.classList.add('active');
}

function closeQrModal() {
    const modal = document.getElementById('qr-ticket-modal');
    if (modal) {
        modal.classList.remove('active');
    }
}

// Modal Backdrop Click & Escape Key Accessibility
document.addEventListener('DOMContentLoaded', function() {
    ['event-modal', 'attendance-modal', 'status-modal', 'qr-ticket-modal'].forEach(id => {
        const modal = document.getElementById(id);
        if (modal) {
            modal.addEventListener('click', function(e) {
                if (e.target === modal) {
                    modal.classList.remove('active');
                }
            });
        }
    });

    document.addEventListener('keydown', function(e) {
        if (e.key === 'Escape') {
            closeModal();
            closeAttendanceModal();
            closeStatusModal();
            closeQrModal();
        }
    });
});