// portfolio.js - Fetch and Display Verified Student Portfolio

function escapeHtml(text) {
    if (!text) return '';
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

let activeStatusFilter = 'all';
let currentSearchQuery = '';

document.addEventListener('DOMContentLoaded', function() {
    initCertModal();
    initCertFilters();
    showPortfolioSkeletons();
    fetchPortfolioData();
});

function initCertFilters() {
    const searchInput = document.getElementById('cert-search-input');
    const filterChips = document.querySelectorAll('.filter-chip');

    if (searchInput) {
        searchInput.addEventListener('input', function(e) {
            currentSearchQuery = e.target.value.trim().toLowerCase();
            applyCertificateFilters();
        });
    }

    filterChips.forEach(chip => {
        chip.addEventListener('click', function() {
            filterChips.forEach(c => c.classList.remove('active'));
            this.classList.add('active');
            activeStatusFilter = this.dataset.filter || 'all';
            applyCertificateFilters();
        });
    });
}

function applyCertificateFilters() {
    if (!window.currentCertificates) return;

    const filtered = window.currentCertificates.filter(cert => {
        const certName = (cert.certificateName || '').toLowerCase();
        const orgName = (cert.hostOrg || '').toLowerCase();
        const certId = (cert.certificateID || '').toLowerCase();
        const status = (cert.status || 'pending').toLowerCase();

        const matchesSearch = !currentSearchQuery || 
            certName.includes(currentSearchQuery) || 
            orgName.includes(currentSearchQuery) || 
            certId.includes(currentSearchQuery);

        const matchesStatus = activeStatusFilter === 'all' || status === activeStatusFilter;

        return matchesSearch && matchesStatus;
    });

    renderCertificates(filtered, true);
}

function showPortfolioSkeletons() {
    const certContainer = document.getElementById('certificates-container');
    const eventsContainer = document.getElementById('events-container');

    const skeletonCardHTML = `
        <div class="skeleton-card">
            <div class="skeleton skeleton-image"></div>
            <div class="skeleton skeleton-title"></div>
            <div class="skeleton skeleton-text"></div>
            <div class="skeleton skeleton-text short"></div>
        </div>
    `;

    if (certContainer) {
        certContainer.innerHTML = skeletonCardHTML.repeat(3);
    }
    if (eventsContainer) {
        eventsContainer.innerHTML = skeletonCardHTML.repeat(3);
    }
}

async function fetchPortfolioData() {
    let studentID = sessionStorage.getItem('username') || localStorage.getItem('username');

    // Self-heal: look up studentID from live Supabase session if storage is empty
    if (!studentID && window.sb) {
        try {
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
        } catch(e) {}
    }

    if (!studentID) studentID = '_default';

    if (!navigator.onLine) {
        await loadCachedPortfolio(studentID);
        return;
    }

    try {
        if (!window.sb) throw new Error('Supabase not loaded');

        // Fetch certificates
        const { data: certificates, error: certError } = await window.sb
            .from('certificate')
            .select('certificateID, certificateName, hostOrg, issueDate, certificateFile, status, rejectionReason')
            .eq('studentID', studentID)
            .order('submitted_at', { ascending: false });

        if (certError) throw certError;

        // Fetch attended events
        const { data: participation, error: evtError } = await window.sb
            .from('event_participation')
            .select('participationID, role, attendance_time, event(eventID, eventName, dateEvent, venue)')
            .eq('studentID', studentID)
            .order('attendance_time', { ascending: false });

        if (evtError) throw evtError;

        // Flatten nested event data
        const events = (participation || []).map(p => ({
            participationID: p.participationID,
            role: p.role,
            attendance_time: p.attendance_time,
            eventID:   p.event?.eventID,
            eventName: p.event?.eventName,
            dateEvent: p.event?.dateEvent,
            venue:     p.event?.venue,
            hostOrg:   p.event?.organizerID
        }));

        const portfolioData = { certificates: certificates || [], events };

        // Cache for offline
        if (window.PortifyOffline && window.PortifyOffline.cachePortfolioData) {
            window.PortifyOffline.cachePortfolioData(studentID, portfolioData);
        }

        window.currentCertificates = portfolioData.certificates;
        renderCertificates(window.currentCertificates);
        renderEvents(portfolioData.events);

    } catch (error) {
        console.error('Error fetching portfolio:', error);
        const cached = await loadCachedPortfolio(studentID);
        if (!cached) {
            const errorPrompt = `
                <div class="empty-state-box">
                    <i class="ri-error-warning-line empty-state-icon" style="color: #d32f2f;"></i>
                    <h3 class="empty-state-title">Unable to Load Portfolio</h3>
                    <p class="empty-state-subtitle">We ran into an issue. Please try again shortly.</p>
                    <button class="btn" onclick="fetchPortfolioData()">Retry</button>
                </div>
            `;
            document.getElementById('certificates-container').innerHTML = errorPrompt;
            document.getElementById('events-container').innerHTML = errorPrompt;
        }
    }
}

async function loadCachedPortfolio(studentID) {
    let cached = null;
    if (window.PortifyOffline && window.PortifyOffline.getCachedPortfolio) {
        try {
            cached = await window.PortifyOffline.getCachedPortfolio(studentID);
        } catch (e) {
            console.warn('[Portfolio] Offline cache read failed:', e);
        }
    }

    if (!cached) {
        try {
            const raw = localStorage.getItem('portify_cached_portfolio_' + studentID) 
                     || localStorage.getItem('portify_cached_portfolio__latest');
            if (raw) cached = JSON.parse(raw);
        } catch (e) {}
    }

    if (cached) {
        window.currentCertificates = Array.isArray(cached.certificates) ? cached.certificates : [];
        renderCertificates(window.currentCertificates);
        renderEvents(cached.events);
        console.log('[Portfolio] Loaded from offline cache.');
        return true;
    }
    return false;
}

function renderCertificates(certificates, isFiltered = false) {
    const container = document.getElementById('certificates-container');
    if (!container) return;
    
    if (!certificates || certificates.length === 0) {
        if (isFiltered) {
            container.innerHTML = `
                <div class="empty-state-box">
                    <i class="ri-search-line empty-state-icon" style="color: #64748b;"></i>
                    <h3 class="empty-state-title">No Matching Certificates</h3>
                    <p class="empty-state-subtitle">No certificates match your current search query or filter selection.</p>
                </div>
            `;
        } else {
            container.innerHTML = `
                <div class="empty-state-box">
                    <i class="ri-award-line empty-state-icon"></i>
                    <h3 class="empty-state-title">No Certificates Uploaded Yet</h3>
                    <p class="empty-state-subtitle">Upload your verified certificates from competitions, webinars, or school events to build your portfolio.</p>
                    <a href="/upload" class="btn">Upload First Certificate</a>
                </div>
            `;
        }
        return;
    }

    container.innerHTML = '';
    
    certificates.forEach(cert => {
        const card = document.createElement('div');
        card.className = 'portfolio_card';
        
        // Determine badge style
        let statusClass = 'status_pending';
        let statusText = cert.status ? cert.status.toUpperCase() : 'PENDING';
        
        if (statusText === 'APPROVED') {
            statusClass = 'status_approved';
        } else if (statusText === 'REJECTED') {
            statusClass = 'status_rejected';
        }

        // Handle image or document path correctly
        let rawUpload = cert.certificateFile || '';
        let fileSrc = rawUpload;
        if (!fileSrc.startsWith('http')) {
            fileSrc = '/' + fileSrc;
        }

        const ext = fileSrc.split('.').pop().toLowerCase();
        const isPdf = ext === 'pdf';
        const isDoc = ext === 'doc' || ext === 'docx';
        const isImage = ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext);

        let previewThumbSrc = fileSrc;
        if (isPdf) {
            previewThumbSrc = 'https://cdn-icons-png.flaticon.com/512/337/337946.png';
        } else if (isDoc) {
            previewThumbSrc = 'https://cdn-icons-png.flaticon.com/512/337/337932.png';
        }

        const safeCertName = escapeHtml(cert.certificateName);
        const safeOrg = escapeHtml(cert.hostOrg);
        const safeId = escapeHtml(cert.certificateID);
        const issueDateStr = cert.issueDate || cert.submitted_at ? new Date(cert.issueDate || cert.submitted_at).toLocaleDateString() : 'N/A';
        const escapedFileSrc = escapeHtml(fileSrc);
        const escapedThumbSrc = escapeHtml(previewThumbSrc);

        const rejectionNotice = (statusText === 'REJECTED' && cert.rejectionReason) 
            ? `<div style="background: #fee2e2; border-left: 3px solid #ef4444; color: #991b1b; padding: 6px 10px; border-radius: 4px; font-size: 0.82rem; margin-bottom: 0.75rem; line-height: 1.35;">
                <strong>Reason:</strong> ${escapeHtml(cert.rejectionReason)}
               </div>` 
            : '';

        card.innerHTML = `
            <div class="status_badge ${statusClass}">${statusText}</div>
            <div class="card_image_wrapper">
                <img class="card_image ${!isImage ? 'doc_thumb' : ''}" src="${escapedThumbSrc}" alt="${safeCertName}" onerror="this.src='https://via.placeholder.com/400x250?text=Certificate+Preview'">
            </div>
            <div class="card_content">
                <h3>${safeCertName}</h3>
                ${rejectionNotice}
                <div class="card_meta">
                    <p><i class="ri-building-line"></i> ${safeOrg}</p>
                    <p><i class="ri-calendar-line"></i> Issued: ${issueDateStr}</p>
                </div>
                <div class="card_footer">
                    <span class="card_id_badge">ID: ${safeId}</span>
                    <button class="card_view_btn" onclick="openCertModal('${escapedFileSrc}', '${safeCertName}', '${ext}')">
                        <i class="ri-eye-line"></i> View
                    </button>
                </div>
            </div>
        `;
        container.appendChild(card);
    });
}

function renderEvents(events) {
    const container = document.getElementById('events-container');
    if (!container) return;
    
    if (!events || events.length === 0) {
        container.innerHTML = `
            <div class="empty-state-box">
                <i class="ri-calendar-event-line empty-state-icon"></i>
                <h3 class="empty-state-title">No Events Attended Yet</h3>
                <p class="empty-state-subtitle">Browse upcoming events and participate to receive digital attendance verification and build your portfolio.</p>
                <a href="/events" class="btn">Explore Events</a>
            </div>
        `;
        return;
    }

    container.innerHTML = '';
    
    events.forEach(event => {
        const card = document.createElement('div');
        card.className = 'portfolio_card';
        
        const safeEventName = escapeHtml(event.eventName);
        const safeHost = escapeHtml(event.hostOrg);
        const safeVenue = escapeHtml(event.venue);
        const safeRole = escapeHtml(event.role || 'Participant');
        const eventDateStr = event.dateEvent ? new Date(event.dateEvent).toLocaleDateString() : 'N/A';
        const attendedStr = event.attendance_time ? new Date(event.attendance_time).toLocaleString() : 'N/A';

        const safeParticipationId = escapeHtml(event.participationID || 'N/A');

        card.innerHTML = `
            <div class="status_badge status_attended">ATTENDED</div>
            <div class="card_content" style="padding-top: 2rem;">
                <h3>${safeEventName}</h3>
                <div class="card_meta">
                    <p><i class="ri-building-line"></i> Host: ${safeHost}</p>
                    <p><i class="ri-map-pin-line"></i> Venue: ${safeVenue}</p>
                    <p><i class="ri-calendar-event-line"></i> Event Date: ${eventDateStr}</p>
                    <p><i class="ri-time-line"></i> Attended: ${attendedStr}</p>
                </div>
                <div class="card_footer">
                    <span class="card_id_badge">Role: ${safeRole}</span>
                    <span class="card_id_badge" title="Attendance Verification Reference">Ref: ${safeParticipationId}</span>
                </div>
            </div>
        `;
        container.appendChild(card);
    });
}

// Certificate Modal Logic
function initCertModal() {
    const modal = document.getElementById('cert-preview-modal');
    const closeBtn = document.getElementById('close-cert-modal');
    if (!modal) return;

    if (closeBtn) {
        closeBtn.addEventListener('click', closeCertModal);
    }

    modal.addEventListener('click', function(e) {
        if (e.target === modal) {
            closeCertModal();
        }
    });

    document.addEventListener('keydown', function(e) {
        if (e.key === 'Escape' && modal.classList.contains('active')) {
            closeCertModal();
        }
    });
}

function openCertModal(fileSrc, title, ext) {
    const modal = document.getElementById('cert-preview-modal');
    const modalBody = modal ? modal.querySelector('.cert-preview-body') : null;
    const modalTitle = document.getElementById('modal-cert-title');
    if (!modal || !modalBody) return;

    if (modalTitle) modalTitle.textContent = title || 'Certificate Preview';

    const safeSrc = escapeHtml(fileSrc);
    const fileExt = (ext || fileSrc.split('.').pop() || '').toLowerCase();

    if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(fileExt)) {
        modalBody.innerHTML = `
            <img id="modal-cert-img" src="${safeSrc}" alt="Certificate Preview" style="max-width:100%; max-height:65vh; border-radius:8px; object-fit:contain;">
            <div style="margin-top: 1rem;">
                <a href="${safeSrc}" target="_blank" download class="btn" style="padding: 0.5rem 1rem; font-size: 0.85rem; display: inline-flex; align-items: center; gap: 6px;">
                    <i class="ri-download-line"></i> Download Image
                </a>
            </div>
        `;
    } else if (fileExt === 'pdf') {
        modalBody.innerHTML = `
            <iframe src="${safeSrc}" style="width: 100%; height: 65vh; border: none; border-radius: 8px;"></iframe>
            <div style="margin-top: 1rem;">
                <a href="${safeSrc}" target="_blank" class="btn" style="padding: 0.5rem 1rem; font-size: 0.85rem; display: inline-flex; align-items: center; gap: 6px;">
                    <i class="ri-external-link-line"></i> Open PDF in New Tab
                </a>
            </div>
        `;
    } else {
        modalBody.innerHTML = `
            <div style="padding: 2.5rem 1rem; text-align: center;">
                <i class="ri-file-text-line" style="font-size: 3.5rem; color: var(--primary-color);"></i>
                <h4 style="margin: 1rem 0 0.5rem 0; font-size: 1.1rem;">${escapeHtml(title)}</h4>
                <p style="color: #64748b; font-size: 0.9rem; margin-bottom: 1.5rem;">This document is a Word/document file (${fileExt.toUpperCase()}).</p>
                <a href="${safeSrc}" download class="btn" style="padding: 0.6rem 1.25rem; font-size: 0.9rem; display: inline-flex; align-items: center; gap: 6px;">
                    <i class="ri-download-2-line"></i> Download Document
                </a>
            </div>
        `;
    }

    modal.classList.add('active');
}

function closeCertModal() {
    const modal = document.getElementById('cert-preview-modal');
    if (modal) {
        modal.classList.remove('active');
    }
}
