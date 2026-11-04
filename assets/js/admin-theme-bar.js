// admin-theme-bar.js - Universal Command Palette & Notification Bell for Portify Admin

(function () {
    const apiBase = window.PORTIFY_API_BASE || '';

    // 1. Fetch Notifications (Pending Certificates & Alerts) — Supabase
    async function fetchHeaderNotifications() {
        try {
            const sb = window.sb;
            if (!sb) return;

            const { count: pendingCount, error } = await sb
                .from('certificate')
                .select('*', { count: 'exact', head: true })
                .eq('status', 'pending');

            if (error) return;

            const badge = document.getElementById('headerNotifBadge');
            const pendingLabel = document.getElementById('notifPendingCountText');

            if (badge) {
                if (pendingCount > 0) {
                    badge.textContent = pendingCount > 99 ? '99+' : pendingCount;
                    badge.style.display = 'flex';
                } else {
                    badge.style.display = 'none';
                }
            }

            if (pendingLabel) {
                pendingLabel.textContent = `${pendingCount} certificate${pendingCount === 1 ? '' : 's'} waiting for approval`;
            }
        } catch (e) {
            // Silently fail on network/auth errors
        }
    }

    // 2. Command Palette Modal Markup Injection
    function injectCommandPaletteAndHeader() {
        const header = document.querySelector('.header');
        if (header && !document.getElementById('headerActionsContainer')) {
            const actionsContainer = document.createElement('div');
            actionsContainer.id = 'headerActionsContainer';
            actionsContainer.className = 'header-actions-container';

            actionsContainer.innerHTML = `
                <!-- Global Search Trigger -->
                <div class="header-search-trigger" id="cmdPaletteTrigger" title="Search students, organizers, events (Ctrl+K)">
                    <span class="material-icons-outlined" style="font-size: 18px;">search</span>
                    <span class="header-search-text">Quick Search...</span>
                    <span class="header-search-kbd">Ctrl K</span>
                </div>

                <!-- Notification Bell -->
                <div style="position: relative;">
                    <button type="button" class="header-icon-btn" id="headerNotifBtn" title="Notifications">
                        <span class="material-icons-outlined" style="font-size: 20px;">notifications</span>
                        <span class="notif-badge-count" id="headerNotifBadge" style="display: none;">0</span>
                    </button>

                    <!-- Dropdown -->
                    <div class="notif-dropdown-menu" id="headerNotifDropdown">
                        <div class="notif-header">
                            <span>Notifications</span>
                            <span style="font-size: 11px; color: #64748b; font-weight: normal;">Portify Admin</span>
                        </div>
                        <a href="${apiBase}/admin/certificates" class="notif-item">
                            <div style="width: 32px; height: 32px; border-radius: 6px; background: rgba(239, 68, 68, 0.1); color: #ef4444; display: flex; align-items: center; justify-content: center;">
                                <span class="material-icons-outlined" style="font-size: 18px;">pending_actions</span>
                            </div>
                            <div>
                                <strong style="font-size: 13px; display: block;">Pending Certificates</strong>
                                <span id="notifPendingCountText" style="font-size: 11.5px; color: #64748b;">Checking status...</span>
                            </div>
                        </a>
                        <a href="${apiBase}/admin/users" class="notif-item">
                            <div style="width: 32px; height: 32px; border-radius: 6px; background: rgba(59, 130, 246, 0.1); color: #3b82f6; display: flex; align-items: center; justify-content: center;">
                                <span class="material-icons-outlined" style="font-size: 18px;">people</span>
                            </div>
                            <div>
                                <strong style="font-size: 13px; display: block;">User Directory</strong>
                                <span style="font-size: 11.5px; color: #64748b;">View registered students</span>
                            </div>
                        </a>
                    </div>
                </div>
            `;

            let headerRight = header.querySelector('.header-right');
            if (!headerRight) {
                headerRight = document.createElement('div');
                headerRight.className = 'header-right';
                headerRight.style.cssText = 'display: flex; align-items: center; gap: 8px; margin-left: auto;';
                header.appendChild(headerRight);
            }
            // Prepend actions inside header-right so they sit immediately next to the admin badge
            headerRight.insertBefore(actionsContainer, headerRight.firstChild);

            const notifBtn = document.getElementById('headerNotifBtn');
            const notifDropdown = document.getElementById('headerNotifDropdown');
            notifBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                notifDropdown.classList.toggle('active');
            });

            document.addEventListener('click', (e) => {
                if (!notifDropdown.contains(e.target) && e.target !== notifBtn) {
                    notifDropdown.classList.remove('active');
                }
            });

            document.getElementById('cmdPaletteTrigger').addEventListener('click', (e) => {
                e.stopPropagation();
                openCommandPalette();
            });
        }

        // Inject Command Palette Modal Backdrop if not exists
        if (!document.getElementById('cmdPaletteBackdrop')) {
            const modalEl = document.createElement('div');
            modalEl.id = 'cmdPaletteBackdrop';
            modalEl.className = 'cmd-palette-backdrop';
            modalEl.innerHTML = `
                <div class="cmd-palette-modal" onclick="event.stopPropagation();">
                    <div class="cmd-input-container">
                        <span class="material-icons-outlined">search</span>
                        <input type="text" class="cmd-search-input" id="cmdSearchInput" placeholder="Type a student ID, name, event title, or certificate..." autocomplete="off">
                        <span class="header-search-kbd" style="cursor: pointer;" id="cmdCloseBtn">ESC</span>
                    </div>
                    <div class="cmd-results-list" id="cmdResultsList">
                        <div style="padding: 24px; text-align: center; color: #94a3b8; font-size: 13.5px;">
                            Search across students, organizers, events, and certificates.
                        </div>
                    </div>
                </div>
            `;
            document.body.appendChild(modalEl);

            modalEl.addEventListener('click', closeCommandPalette);
            document.getElementById('cmdCloseBtn').addEventListener('click', closeCommandPalette);

            const input = document.getElementById('cmdSearchInput');
            let debounceTimer = null;
            input.addEventListener('input', function () {
                clearTimeout(debounceTimer);
                const query = this.value.trim();
                if (query.length < 2) {
                    document.getElementById('cmdResultsList').innerHTML = `
                        <div style="padding: 24px; text-align: center; color: #94a3b8; font-size: 13.5px;">
                            Type at least 2 characters to search...
                        </div>
                    `;
                    return;
                }
                debounceTimer = setTimeout(() => executeGlobalSearch(query), 200);
            });
        }
    }

    function openCommandPalette() {
        const backdrop = document.getElementById('cmdPaletteBackdrop');
        if (backdrop) {
            backdrop.classList.add('active');
            const input = document.getElementById('cmdSearchInput');
            if (input) {
                input.value = '';
                input.focus();
            }
        }
    }

    function closeCommandPalette() {
        const backdrop = document.getElementById('cmdPaletteBackdrop');
        if (backdrop) backdrop.classList.remove('active');
    }

    // Keyboard shortcut: Ctrl+K or Cmd+K
    document.addEventListener('keydown', function (e) {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
            e.preventDefault();
            const backdrop = document.getElementById('cmdPaletteBackdrop');
            if (backdrop && backdrop.classList.contains('active')) {
                closeCommandPalette();
            } else {
                openCommandPalette();
            }
        }
        if (e.key === 'Escape') {
            closeCommandPalette();
        }
    });

    // Execute Cross-entity search — Supabase parallel queries
    async function executeGlobalSearch(q) {
        const resultsContainer = document.getElementById('cmdResultsList');
        resultsContainer.innerHTML = '<div style="padding: 20px; text-align: center; color: #94a3b8;">Searching...</div>';

        try {
            const sb = window.sb;
            if (!sb) throw new Error('Supabase not initialised');

            const wildcard = `%${q}%`;

            const [studRes, orgRes, evRes, certRes] = await Promise.all([
                sb.from('student')
                    .select('studentID, fName, lName, course, year, section')
                    .or(`studentID.ilike.${wildcard},fName.ilike.${wildcard},lName.ilike.${wildcard},email.ilike.${wildcard}`)
                    .limit(5),
                sb.from('organizer')
                    .select('organizerID, fName, lName, organization, email')
                    .or(`fName.ilike.${wildcard},lName.ilike.${wildcard},email.ilike.${wildcard},organization.ilike.${wildcard}`)
                    .limit(5),
                sb.from('event')
                    .select('eventID, eventName, dateEvent, venue')
                    .or(`eventName.ilike.${wildcard},venue.ilike.${wildcard}`)
                    .limit(5),
                sb.from('certificate')
                    .select('certificateID, studentID, status, event(eventName)')
                    .or(`studentID.ilike.${wildcard},status.ilike.${wildcard}`)
                    .limit(5),
            ]);

            const students = studRes.data || [];
            const organizers = orgRes.data || [];
            const events = evRes.data || [];
            const certificates = certRes.data || [];

            if (!students.length && !organizers.length && !events.length && !certificates.length) {
                resultsContainer.innerHTML = `
                    <div style="padding: 24px; text-align: center; color: #94a3b8; font-size: 13.5px;">
                        No matches found for "${escapeHtml(q)}".
                    </div>
                `;
                return;
            }

            let html = '';

            // Students
            if (students.length) {
                html += '<div class="cmd-group-label">Students</div>';
                students.forEach(s => {
                    html += `
                        <a href="${apiBase}/admin/users" class="cmd-result-item" onclick="closeCommandPalette()">
                            <div class="cmd-result-icon" style="background: rgba(59, 130, 246, 0.1); color: #2563eb;">
                                <span class="material-icons-outlined">person</span>
                            </div>
                            <div class="cmd-result-text">
                                <div class="cmd-result-title">${escapeHtml(s.fName)} ${escapeHtml(s.lName)}</div>
                                <div class="cmd-result-meta">${escapeHtml(s.studentID)} &bull; ${escapeHtml(s.course || '')} ${escapeHtml(s.year || '')}-${escapeHtml(s.section || '')}</div>
                            </div>
                        </a>
                    `;
                });
            }

            // Organizers
            if (organizers.length) {
                html += '<div class="cmd-group-label">Organizers</div>';
                organizers.forEach(o => {
                    html += `
                        <a href="${apiBase}/admin/organizers" class="cmd-result-item" onclick="closeCommandPalette()">
                            <div class="cmd-result-icon" style="background: rgba(16, 185, 129, 0.1); color: #059669;">
                                <span class="material-icons-outlined">badge</span>
                            </div>
                            <div class="cmd-result-text">
                                <div class="cmd-result-title">${escapeHtml(o.fName)} ${escapeHtml(o.lName)}</div>
                                <div class="cmd-result-meta">${escapeHtml(o.organization || 'Individual')} &bull; ${escapeHtml(o.email)}</div>
                            </div>
                        </a>
                    `;
                });
            }

            // Events
            if (events.length) {
                html += '<div class="cmd-group-label">Events</div>';
                events.forEach(ev => {
                    html += `
                        <a href="${apiBase}/admin/events" class="cmd-result-item" onclick="closeCommandPalette()">
                            <div class="cmd-result-icon" style="background: rgba(245, 158, 11, 0.1); color: #d97706;">
                                <span class="material-icons-outlined">event</span>
                            </div>
                            <div class="cmd-result-text">
                                <div class="cmd-result-title">${escapeHtml(ev.eventName)}</div>
                                <div class="cmd-result-meta">${escapeHtml(ev.dateEvent || 'TBA')} &bull; ${escapeHtml(ev.venue || 'No venue')}</div>
                            </div>
                        </a>
                    `;
                });
            }

            // Certificates
            if (certificates.length) {
                html += '<div class="cmd-group-label">Certificates</div>';
                certificates.forEach(c => {
                    const certEventName = (c.event && c.event.eventName) ? c.event.eventName : 'Certificate';
                    html += `
                        <a href="${apiBase}/admin/certificates" class="cmd-result-item" onclick="closeCommandPalette()">
                            <div class="cmd-result-icon" style="background: rgba(139, 92, 246, 0.1); color: #7c3aed;">
                                <span class="material-icons-outlined">description</span>
                            </div>
                            <div class="cmd-result-text">
                                <div class="cmd-result-title">${escapeHtml(certEventName)}</div>
                                <div class="cmd-result-meta">Student: ${escapeHtml(c.studentID)} &bull; Status: ${escapeHtml(c.status)}</div>
                            </div>
                        </a>
                    `;
                });
            }

            resultsContainer.innerHTML = html;
        } catch (e) {
            resultsContainer.innerHTML = '<div style="padding: 20px; text-align: center; color: #ef4444;">Search request failed.</div>';
        }
    }

    function escapeHtml(str) {
        if (!str) return '';
        return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    // Auto-init on DOM ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            injectCommandPaletteAndHeader();
            fetchHeaderNotifications();
        });
    } else {
        injectCommandPaletteAndHeader();
        fetchHeaderNotifications();
    }
})();
