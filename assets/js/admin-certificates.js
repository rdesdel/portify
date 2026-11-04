document.addEventListener('DOMContentLoaded', function() {
    let allCertificates = [];
    let currentFilteredCertificates = [];
    let currentPage = 1;
    let pageSize = 25;

    const selectedCertIds = new Set();

    function updateBatchBar() {
        const batchBar = document.getElementById('batchActionBar');
        const countEl = document.getElementById('selectedCertCount');
        const selectAllCb = document.getElementById('selectAllCerts');

        if (!batchBar) return;

        const count = selectedCertIds.size;
        if (countEl) countEl.textContent = count;

        if (count > 0) {
            batchBar.style.display = 'flex';
        } else {
            batchBar.style.display = 'none';
        }

        // Update select all checkbox state
        if (selectAllCb) {
            const tableBody = document.querySelector('.certificate-table tbody');
            const pageCbs = tableBody ? tableBody.querySelectorAll('.cert-row-checkbox') : [];
            if (pageCbs.length > 0 && Array.from(pageCbs).every(cb => cb.checked)) {
                selectAllCb.checked = true;
                selectAllCb.indeterminate = false;
            } else if (Array.from(pageCbs).some(cb => cb.checked)) {
                selectAllCb.checked = false;
                selectAllCb.indeterminate = true;
            } else {
                selectAllCb.checked = false;
                selectAllCb.indeterminate = false;
            }
        }
    }

    function renderCertificates() {
        const tableBody = document.querySelector('.certificate-table tbody');
        if (!tableBody) return;

        tableBody.innerHTML = '';

        const totalItems = currentFilteredCertificates.length;
        const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
        if (currentPage > totalPages) currentPage = totalPages;
        if (currentPage < 1) currentPage = 1;

        // Update pagination indicators
        const rangeEl = document.getElementById('certPaginationRange');
        const totalEl = document.getElementById('certPaginationTotal');
        const indicatorEl = document.getElementById('certPageIndicator');
        const prevBtn = document.getElementById('certPrevPage');
        const nextBtn = document.getElementById('certNextPage');

        if (totalItems === 0) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="8" style="text-align: center; padding: 48px 16px;">
                        <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; color: var(--text-muted, #64748b);">
                            <span class="material-icons-outlined" style="font-size: 48px; opacity: 0.6; margin-bottom: 8px;">verified_user</span>
                            <p style="margin: 0; font-size: 15px; font-weight: 500; color: var(--text-secondary, #475569);">No certificates found matching your criteria</p>
                            <p style="margin: 4px 0 0; font-size: 13px;">Try adjusting your search query or check back later.</p>
                        </div>
                    </td>
                </tr>
            `;
            if (rangeEl) rangeEl.textContent = '0-0';
            if (totalEl) totalEl.textContent = '0';
            if (indicatorEl) indicatorEl.textContent = 'Page 1 of 1';
            if (prevBtn) prevBtn.disabled = true;
            if (nextBtn) nextBtn.disabled = true;
            updateBatchBar();
            return;
        }

        const startIndex = (currentPage - 1) * pageSize;
        const endIndex = Math.min(startIndex + pageSize, totalItems);
        const pagedCertificates = currentFilteredCertificates.slice(startIndex, endIndex);

        if (rangeEl) rangeEl.textContent = `${startIndex + 1}-${endIndex}`;
        if (totalEl) totalEl.textContent = totalItems.toLocaleString();
        if (indicatorEl) indicatorEl.textContent = `Page ${currentPage} of ${totalPages}`;
        if (prevBtn) prevBtn.disabled = (currentPage <= 1);
        if (nextBtn) nextBtn.disabled = (currentPage >= totalPages);

        pagedCertificates.forEach(certificate => {
            const row = tableBody.insertRow();
            row.className = 'cert-triage-row';

            const checkboxCell = row.insertCell();
            const certificateIdCell = row.insertCell();
            const studentNameCell = row.insertCell();
            const issuingOrganizationCell = row.insertCell();
            const certificateNameCell = row.insertCell();
            const issuedDateCell = row.insertCell();
            const statusCell = row.insertCell();
            const actionsCell = row.insertCell();

            // Checkbox Cell
            checkboxCell.className = 'cell-checkbox';
            const cb = document.createElement('input');
            cb.type = 'checkbox';
            cb.className = 'cert-row-checkbox';
            cb.value = certificate.certificateID;
            cb.checked = selectedCertIds.has(certificate.certificateID);
            if (cb.checked) {
                row.classList.add('cert-row-selected');
            }
            cb.addEventListener('change', function () {
                if (this.checked) {
                    selectedCertIds.add(certificate.certificateID);
                    row.classList.add('cert-row-selected');
                } else {
                    selectedCertIds.delete(certificate.certificateID);
                    row.classList.remove('cert-row-selected');
                }
                updateBatchBar();
            });
            checkboxCell.appendChild(cb);

            certificateIdCell.className = 'cell-cert-id';
            certificateIdCell.setAttribute('data-label', 'Certificate ID');
            certificateIdCell.innerHTML = `<strong>${escapeHtml(certificate.certificateID)}</strong>`;

            studentNameCell.className = 'cell-student-name';
            studentNameCell.setAttribute('data-label', 'Student Name');
            studentNameCell.textContent = certificate.studentName || certificate.studentID || '-';

            issuingOrganizationCell.className = 'cell-org';
            issuingOrganizationCell.setAttribute('data-label', 'Organization');
            issuingOrganizationCell.textContent = certificate.hostOrg;

            certificateNameCell.className = 'cell-cert-name';
            certificateNameCell.setAttribute('data-label', 'Certificate Name');
            certificateNameCell.textContent = certificate.certificateName;

            issuedDateCell.className = 'cell-date';
            issuedDateCell.setAttribute('data-label', 'Date');
            issuedDateCell.textContent = certificate.issueDate;

            // Status Badge
            const status = (certificate.status || 'pending').toLowerCase();
            let statusBadgeClass = 'badge-pending';
            if (status === 'approved') statusBadgeClass = 'badge-approved';
            if (status === 'rejected') statusBadgeClass = 'badge-rejected';

            statusCell.className = 'cell-status';
            statusCell.setAttribute('data-label', 'Status');
            statusCell.innerHTML = `<span class="cert-status-badge ${statusBadgeClass}">${status}</span>`;

            // Actions Button (Full-width high-contrast touch target on mobile)
            actionsCell.className = 'cell-actions';
            actionsCell.setAttribute('data-label', 'Actions');

            const viewButton = document.createElement('button');
            viewButton.type = 'button';
            viewButton.className = 'cert-review-btn';
            viewButton.innerHTML = `<span class="material-icons-outlined">rate_review</span> Review`;

            viewButton.addEventListener('click', () => {
                openReviewModal(certificate);
            });
            actionsCell.appendChild(viewButton);
        });

        updateBatchBar();
    }

    function escapeHtml(str) {
        if (!str) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    let currentRotation = 0;
    let currentUploadUrl = '';

    function openReviewModal(certificate) {
        const status = (certificate.status || 'pending').toLowerCase();
        let statusBadgeClass = 'badge-pending';
        if (status === 'approved') statusBadgeClass = 'badge-approved';
        if (status === 'rejected') statusBadgeClass = 'badge-rejected';

        document.getElementById('cert-id').value = certificate.certificateID;
        const studentDisplay = certificate.studentName ? `${certificate.studentName} (${certificate.studentID || ''})` : (certificate.studentID || '-');
        document.getElementById('cert-studentId').textContent = studentDisplay;
        document.getElementById('cert-display-id').textContent = certificate.certificateID || '-';
        document.getElementById('cert-name').textContent = certificate.certificateName || '-';
        document.getElementById('cert-org').textContent = certificate.hostOrg || '-';
        document.getElementById('cert-date').textContent = certificate.issueDate || certificate.submitted_at || '-';
        
        const statusBadgeEl = document.getElementById('cert-current-status');
        if (statusBadgeEl) {
            statusBadgeEl.innerHTML = `<span class="cert-status-badge ${statusBadgeClass}">${status}</span>`;
        }

        // Handle file preview
        const previewContainer = document.getElementById('cert-preview-container');
        const quickControls = document.getElementById('cert-quick-controls');
        const downloadBtn = document.getElementById('ctrl-download-btn');
        const zoomImg = document.getElementById('certZoomImage');

        let uploadPath = certificate.certificateFile || '';
        if (uploadPath && !uploadPath.startsWith('http') && !uploadPath.startsWith('/')) {
            uploadPath = "/" + uploadPath;
        }
        currentUploadUrl = uploadPath;
        currentRotation = 0;

        if (downloadBtn) {
            downloadBtn.href = uploadPath || '#';
            if (!uploadPath) {
                downloadBtn.style.display = 'none';
            } else {
                downloadBtn.style.display = 'inline-flex';
            }
        }

        const fileExt = uploadPath ? uploadPath.split('.').pop().toLowerCase() : '';

        if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(fileExt)) {
            previewContainer.innerHTML = `
                <img id="cert-image" src="${uploadPath}" alt="Certificate Preview" style="max-width: 100%; max-height: 380px; object-fit: contain; border-radius: 6px; transform: rotate(0deg); transition: transform 0.25s ease;" onerror="this.src='https://via.placeholder.com/600x400?text=Preview+Unavailable'">
            `;
            if (quickControls) quickControls.style.display = 'flex';
            if (zoomImg) zoomImg.src = uploadPath;

            // Tap to expand on image
            const imgEl = previewContainer.querySelector('#cert-image');
            if (imgEl) {
                imgEl.addEventListener('click', openZoomLightbox);
            }
        } else if (fileExt === 'pdf') {
            previewContainer.innerHTML = `
                <div style="width: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 24px 12px; text-align: center;">
                    <span class="material-icons-outlined" style="font-size: 3.5rem; color: #ef4444; margin-bottom: 8px;">picture_as_pdf</span>
                    <h4 style="margin: 0 0 6px 0; font-size: 1rem; color: #1E3A5F;">${escapeHtml(certificate.certificateName)}</h4>
                    <p style="color: #64748b; font-size: 0.85rem; margin: 0 0 14px 0;">Official PDF Certificate File</p>
                    <a href="${uploadPath}" target="_blank" class="action-btn" style="background-color: #1E3A5F; color: white; padding: 10px 18px; border-radius: 8px; text-decoration: none; font-size: 0.88rem; font-weight: 600; display: inline-flex; align-items: center; gap: 6px;">
                        <span class="material-icons-outlined">open_in_new</span> Open Full PDF
                    </a>
                </div>
            `;
            if (quickControls) quickControls.style.display = 'none';
        } else {
            // Word / generic doc
            previewContainer.innerHTML = `
                <div style="padding: 30px 16px; text-align: center;">
                    <span class="material-icons-outlined" style="font-size: 3.5rem; color: #1E3A5F; margin-bottom: 8px;">description</span>
                    <h4 style="margin: 0 0 6px 0; font-size: 1rem; color: #1E3A5F;">${escapeHtml(certificate.certificateName)}</h4>
                    <p style="color: #64748b; font-size: 0.85rem; margin: 0 0 14px 0;">Document file (${fileExt ? fileExt.toUpperCase() : 'DOC'})</p>
                    <a href="${uploadPath}" download class="action-btn" style="background-color: #1E3A5F; color: white; padding: 10px 18px; border-radius: 8px; text-decoration: none; font-size: 0.88rem; font-weight: 600; display: inline-flex; align-items: center; gap: 6px;">
                        <span class="material-icons-outlined">download</span> Download Document
                    </a>
                </div>
            `;
            if (quickControls) quickControls.style.display = 'none';
        }
        
        document.getElementById('viewCertModal').style.display = 'block';
    }

    function openZoomLightbox() {
        const overlay = document.getElementById('certZoomOverlay');
        const zoomImg = document.getElementById('certZoomImage');
        if (overlay && zoomImg && currentUploadUrl) {
            zoomImg.src = currentUploadUrl;
            zoomImg.style.transform = `rotate(${currentRotation}deg)`;
            overlay.classList.add('active');
        }
    }

    function closeZoomLightbox() {
        const overlay = document.getElementById('certZoomOverlay');
        if (overlay) {
            overlay.classList.remove('active');
        }
    }

    // Quick control listeners: Zoom, Rotate
    const ctrlZoomBtn = document.getElementById('ctrl-zoom-btn');
    if (ctrlZoomBtn) {
        ctrlZoomBtn.addEventListener('click', openZoomLightbox);
    }

    const certZoomClose = document.getElementById('certZoomClose');
    if (certZoomClose) {
        certZoomClose.addEventListener('click', closeZoomLightbox);
    }

    const certZoomOverlay = document.getElementById('certZoomOverlay');
    if (certZoomOverlay) {
        certZoomOverlay.addEventListener('click', function(e) {
            if (e.target === certZoomOverlay) {
                closeZoomLightbox();
            }
        });
    }

    const ctrlRotateBtn = document.getElementById('ctrl-rotate-btn');
    if (ctrlRotateBtn) {
        ctrlRotateBtn.addEventListener('click', function() {
            currentRotation = (currentRotation + 90) % 360;
            const certImg = document.getElementById('cert-image');
            if (certImg) {
                certImg.style.transform = `rotate(${currentRotation}deg)`;
            }
            const zoomImg = document.getElementById('certZoomImage');
            if (zoomImg) {
                zoomImg.style.transform = `rotate(${currentRotation}deg)`;
            }
        });
    }

    const searchInput = document.querySelector('.event-search, #userSearch');
    if (searchInput) {
        searchInput.addEventListener('input', function () {
            const term = this.value.trim().toLowerCase();

            if (!term) {
                currentFilteredCertificates = [...allCertificates];
            } else {
                currentFilteredCertificates = allCertificates.filter(certificate => {
                    const searchableText = [
                        certificate.certificateID,
                        certificate.studentID,
                        certificate.studentName,
                        certificate.hostOrg,
                        certificate.certificateName,
                        certificate.issueDate,
                        certificate.status
                    ].join(' ').toLowerCase();

                    return searchableText.includes(term);
                });
            }

            currentPage = 1;
            renderCertificates();
        });
    }

    // Pagination Listeners
    const prevPageBtn = document.getElementById('certPrevPage');
    const nextPageBtn = document.getElementById('certNextPage');
    const pageSizeSelect = document.getElementById('certPageSize');

    if (prevPageBtn) {
        prevPageBtn.addEventListener('click', () => {
            if (currentPage > 1) {
                currentPage--;
                renderCertificates();
            }
        });
    }

    if (nextPageBtn) {
        nextPageBtn.addEventListener('click', () => {
            const totalPages = Math.max(1, Math.ceil(currentFilteredCertificates.length / pageSize));
            if (currentPage < totalPages) {
                currentPage++;
                renderCertificates();
            }
        });
    }

    if (pageSizeSelect) {
        pageSizeSelect.addEventListener('change', (e) => {
            pageSize = parseInt(e.target.value, 10) || 25;
            currentPage = 1;
            renderCertificates();
        });
    }

    if (!window.sb) { console.warn('Supabase not loaded'); return; }
    window.sb.from('certificate')
      .select('certificateID, studentID, certificateName, hostOrg, issueDate, certificateFile, status, rejectionReason, submitted_at, student(fName, lName)')
      .order('submitted_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) throw error;
        // Flatten studentName
        const certs = (data || []).map(c => ({
            ...c,
            studentName: c.student ? `${c.student.fName || ''} ${c.student.lName || ''}`.trim() : '',
            student: undefined
        }));
        allCertificates = certs;
        currentFilteredCertificates = [...allCertificates];
        currentPage = 1;
        renderCertificates();
        try { localStorage.setItem('portify_admin_certs_cache', JSON.stringify(allCertificates)); } catch(e) {}
      })
      .catch(error => {
        console.error('Error fetching certificates:', error);
        try {
            const cached = JSON.parse(localStorage.getItem('portify_admin_certs_cache') || 'null');
            if (cached && cached.length > 0) {
                allCertificates = cached; currentFilteredCertificates = [...allCertificates]; currentPage = 1;
                renderCertificates();
                if (typeof window.PortifyOffline !== 'undefined') window.PortifyOffline.showOfflineBanner();
                return;
            }
        } catch(ce) {}
        const tableBody = document.querySelector('.certificate-table tbody');
        if (tableBody) tableBody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:32px;color:${navigator.onLine?'#ef4444':'#f59e0b'};">${navigator.onLine?'Failed to load certificate records.':'You are offline.'}</td></tr>`;
      });

    const closeBtn = document.querySelector('#viewCertModal .close-btn');
    if (closeBtn) {
        closeBtn.onclick = function() {
            document.getElementById('viewCertModal').style.display = 'none';
        }
    }

    window.onclick = function(event) {
        const viewCertModal = document.getElementById('viewCertModal');
        if (event.target == viewCertModal) {
            viewCertModal.style.display = 'none';
        }
    }

    function showResultModal(title, message, isSuccess) {
        const modal = document.getElementById('resultModal');
        if (!modal) return;
        document.getElementById('resultModalTitle').textContent = title;
        document.getElementById('resultModalMessage').textContent = message;
        document.getElementById('resultModalTitle').style.color = isSuccess ? '#5cb85c' : '#d9534f';
        modal.style.display = 'block';

        const closeHandler = () => {
            modal.style.display = 'none';
            if (isSuccess) window.location.reload();
        };

        document.getElementById('ok-result-btn').onclick = closeHandler;
        document.getElementById('close-result-btn').onclick = closeHandler;
    }

    function handleAction(action, rejectionReason = '') {
        const certId = document.getElementById('cert-id').value;
        if (!certId) return;

        if (!window.sb) { showResultModal('Error!', 'Supabase not loaded', false); return; }
        const updateData = { status: action };
        if (action === 'rejected' && rejectionReason) updateData.rejectionReason = rejectionReason;

        window.sb.from('certificate').update(updateData).eq('certificateID', certId)
        .then(({ error }) => {
            document.getElementById('viewCertModal').style.display = 'none';
            if (error) showResultModal('Error!', error.message, false);
            else {
                if (window.logAudit) window.logAudit(
                    action === 'approved' ? 'CERTIFICATE_APPROVED' : 'CERTIFICATE_REJECTED',
                    `Certificate ${certId} ${action}${action === 'rejected' && rejectionReason ? ': ' + rejectionReason : ''}.`
                );
                showResultModal('Success!', 'Certificate marked as ' + action + ' successfully.', true);
            }
        })
        .catch(err => {
            document.getElementById('viewCertModal').style.display = 'none';
            showResultModal('Error!', 'An error occurred during status update.', false);
        });
    }

    const approveBtn = document.getElementById('approve-cert-btn');
    const rejectBtn = document.getElementById('reject-cert-btn');
    const confirmApproveModal = document.getElementById('confirmApproveModal');
    const confirmRejectModal = document.getElementById('confirmRejectModal');

    // Tappable reason chips interaction
    const customTextarea = document.getElementById('reject-reason-custom');
    const reasonChips = document.querySelectorAll('.reason-chip');

    reasonChips.forEach(chip => {
        chip.addEventListener('click', function() {
            reasonChips.forEach(c => c.classList.remove('active'));
            this.classList.add('active');

            const reasonVal = this.getAttribute('data-reason');
            if (reasonVal && reasonVal !== 'other') {
                if (customTextarea) {
                    customTextarea.value = reasonVal;
                }
            } else if (reasonVal === 'other') {
                if (customTextarea) {
                    customTextarea.value = '';
                    customTextarea.focus();
                }
            }
        });
    });

    let pendingActionType = 'single'; // 'single' or 'batch'

    if (approveBtn && confirmApproveModal) {
        approveBtn.onclick = () => {
            pendingActionType = 'single';
            const titleEl = document.getElementById('confirm-approve-title');
            const textEl = document.getElementById('confirm-approve-text');
            const confirmBtn = document.getElementById('confirm-approve-action-btn');
            if (titleEl) titleEl.textContent = 'Approve Certificate';
            if (textEl) textEl.innerHTML = 'Are you sure you want to <strong>verify and approve</strong> this student certificate? It will officially appear on their public portfolio.';
            if (confirmBtn) confirmBtn.textContent = 'Yes, Approve';
            confirmApproveModal.style.display = 'block';
        };
    }

    if (rejectBtn && confirmRejectModal) {
        rejectBtn.onclick = () => {
            pendingActionType = 'single';
            const titleEl = document.getElementById('confirm-reject-title');
            const subtextEl = document.getElementById('confirm-reject-subtext');
            const confirmBtn = document.getElementById('confirm-reject-action-btn');
            if (titleEl) titleEl.textContent = 'Reject Certificate';
            if (subtextEl) subtextEl.textContent = 'Select or provide a reason so the student understands why it was declined:';
            if (confirmBtn) confirmBtn.textContent = 'Confirm Rejection';
            reasonChips.forEach(c => c.classList.remove('active'));
            if (customTextarea) customTextarea.value = '';
            confirmRejectModal.style.display = 'flex';
        };
    }

    const confirmApproveActionBtn = document.getElementById('confirm-approve-action-btn');
    if (confirmApproveActionBtn && confirmApproveModal) {
        confirmApproveActionBtn.onclick = () => {
            confirmApproveModal.style.display = 'none';
            if (pendingActionType === 'batch') {
                executeBatchAction('approved');
            } else {
                handleAction('approved');
            }
        };
    }

    const confirmRejectActionBtn = document.getElementById('confirm-reject-action-btn');
    if (confirmRejectActionBtn && confirmRejectModal) {
        confirmRejectActionBtn.onclick = () => {
            const finalReason = customTextarea ? customTextarea.value.trim() : '';
            confirmRejectModal.style.display = 'none';
            if (pendingActionType === 'batch') {
                executeBatchAction('rejected', finalReason || 'Batch rejected by administrator');
            } else {
                handleAction('rejected', finalReason);
            }
        };
    }

    const closeConfirmModals = () => {
        if (confirmApproveModal) confirmApproveModal.style.display = 'none';
        if (confirmRejectModal) confirmRejectModal.style.display = 'none';
    };

    const attachClose = (id) => {
        const btn = document.getElementById(id);
        if (btn) btn.onclick = closeConfirmModals;
    };

    attachClose('cancel-approve-btn');
    attachClose('cancel-reject-btn');
    attachClose('close-approve-btn');
    attachClose('close-reject-btn');

    window.onclick = function(event) {
        const viewCertModal = document.getElementById('viewCertModal');
        const approveModal = document.getElementById('confirmApproveModal');
        const rejectModal = document.getElementById('confirmRejectModal');

        if (event.target == viewCertModal) {
            viewCertModal.style.display = 'none';
        }
        if (event.target == approveModal) {
            approveModal.style.display = 'none';
        }
        if (event.target == rejectModal) {
            rejectModal.style.display = 'none';
        }
    };

    // =============================================
    // BATCH CERTIFICATE ACTIONS (APPROVE / REJECT)
    // =============================================
    const selectAllCerts = document.getElementById('selectAllCerts');
    const batchClearBtn = document.getElementById('batchClearBtn');
    const batchApproveBtn = document.getElementById('batchApproveBtn');
    const batchRejectBtn = document.getElementById('batchRejectBtn');

    if (selectAllCerts) {
        selectAllCerts.addEventListener('change', function () {
            const tableBody = document.querySelector('.certificate-table tbody');
            const pageCbs = tableBody ? tableBody.querySelectorAll('.cert-row-checkbox') : [];
            pageCbs.forEach(cb => {
                cb.checked = selectAllCerts.checked;
                if (selectAllCerts.checked) {
                    selectedCertIds.add(cb.value);
                } else {
                    selectedCertIds.delete(cb.value);
                }
            });
            updateBatchBar();
        });
    }

    if (batchClearBtn) {
        batchClearBtn.addEventListener('click', () => {
            selectedCertIds.clear();
            const tableBody = document.querySelector('.certificate-table tbody');
            const pageCbs = tableBody ? tableBody.querySelectorAll('.cert-row-checkbox') : [];
            pageCbs.forEach(cb => { cb.checked = false; });
            if (selectAllCerts) {
                selectAllCerts.checked = false;
                selectAllCerts.indeterminate = false;
            }
            updateBatchBar();
        });
    }

    async function executeBatchAction(action, reason = '') {
        const ids = Array.from(selectedCertIds);
        if (ids.length === 0) return;

        try {
            if (!window.sb) throw new Error('Supabase not loaded');
            const updateData = { status: action };
            if (action === 'rejected' && reason) updateData.rejectionReason = reason;

            const { error } = await window.sb.from('certificate').update(updateData).in('certificateID', ids);
            if (error) throw new Error(error.message);

            if (window.logAudit) window.logAudit(
                action === 'approved' ? 'CERTIFICATE_BATCH_APPROVED' : 'CERTIFICATE_BATCH_REJECTED',
                `Batch ${action} ${ids.length} certificate(s)${reason ? ': ' + reason : ''}.`
            );

            const msg = `Successfully ${action} ${ids.length} certificates.`;
            if (window.showToast) window.showToast(msg, 'success');
            else swal("Success", msg, "success");
            selectedCertIds.clear();
            updateBatchBar();
            window.location.reload();
        } catch (err) {
            console.error('Batch update error:', err);
            if (window.showToast) {
                window.showToast('Network error while processing batch certificates.', 'error');
            } else if (typeof swal !== 'undefined') {
                swal("Error", "Network error while processing batch certificates.", "error");
            } else {
                alert('Network error while processing batch certificates.');
            }
        }
    }

    if (batchApproveBtn) {
        batchApproveBtn.addEventListener('click', () => {
            const ids = Array.from(selectedCertIds);
            if (ids.length === 0) return;

            pendingActionType = 'batch';
            const titleEl = document.getElementById('confirm-approve-title');
            const textEl = document.getElementById('confirm-approve-text');
            const confirmBtn = document.getElementById('confirm-approve-action-btn');

            if (titleEl) titleEl.textContent = 'Approve Certificates';
            if (textEl) {
                textEl.innerHTML = `Are you sure you want to <strong>verify and approve</strong> <strong>${ids.length} selected certificate(s)</strong>? They will officially appear on their public portfolios.`;
            }
            if (confirmBtn) {
                confirmBtn.textContent = `Yes, Approve (${ids.length})`;
            }

            if (confirmApproveModal) {
                confirmApproveModal.style.display = 'block';
            }
        });
    }

    if (batchRejectBtn) {
        batchRejectBtn.addEventListener('click', () => {
            const ids = Array.from(selectedCertIds);
            if (ids.length === 0) return;

            pendingActionType = 'batch';
            const titleEl = document.getElementById('confirm-reject-title');
            const subtextEl = document.getElementById('confirm-reject-subtext');
            const confirmBtn = document.getElementById('confirm-reject-action-btn');

            if (titleEl) titleEl.textContent = 'Reject Certificates';
            if (subtextEl) {
                subtextEl.textContent = `Select or provide a reason so the students understand why their ${ids.length} certificate(s) were declined:`;
            }
            if (confirmBtn) {
                confirmBtn.textContent = `Confirm Rejection (${ids.length})`;
            }

            reasonChips.forEach(c => c.classList.remove('active'));
            if (customTextarea) customTextarea.value = '';

            if (confirmRejectModal) {
                confirmRejectModal.style.display = 'flex';
            }
        });
    }
});
