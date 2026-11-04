/**
 * Portify — Implementation Plan Manager
 * Handles the tabbed plan modal: Objectives, Timeline, Committees, Budget, Program Flow, Notes
 */
document.addEventListener("DOMContentLoaded", function() {
    const apiBase = window.PORTIFY_API_BASE || '';
    const planModal = document.getElementById("planModal");
    const closePlanBtn = document.getElementById("closePlanModal");
    const savePlanBtn = document.getElementById("savePlanBtn");
    const deletePlanBtn = document.getElementById("deletePlanBtn");

    // ============================
    // TAB SWITCHING
    // ============================
    const tabs = document.querySelectorAll('.plan-tab');
    const panels = document.querySelectorAll('.plan-panel');

    tabs.forEach(tab => {
        tab.addEventListener('click', function() {
            tabs.forEach(t => {
                t.classList.remove('active');
                t.style.color = 'var(--text-secondary)';
                t.style.borderBottomColor = 'transparent';
            });
            panels.forEach(p => p.style.display = 'none');

            this.classList.add('active');
            this.style.color = 'var(--accent-blue)';
            this.style.borderBottomColor = 'var(--accent-blue)';
            document.getElementById(`panel-${this.dataset.tab}`).style.display = 'block';
        });
    });

    // Set initial active tab style
    const firstTab = document.querySelector('.plan-tab.active');
    if (firstTab) {
        firstTab.style.color = 'var(--accent-blue)';
        firstTab.style.borderBottomColor = 'var(--accent-blue)';
    }

    // ============================
    // MODAL OPEN/CLOSE
    // ============================
    closePlanBtn.addEventListener('click', () => planModal.style.display = 'none');
    window.addEventListener('click', (e) => {
        if (e.target === planModal) planModal.style.display = 'none';
    });

    // Global function to open plan modal from event table
    window.openPlanModal = async function(eventId, eventName) {
        document.getElementById('planEventId').value = eventId;
        document.getElementById('planEventLabel').textContent = `— ${eventName}`;

        // Reset tabs to first
        tabs.forEach(t => {
            t.classList.remove('active');
            t.style.color = 'var(--text-secondary)';
            t.style.borderBottomColor = 'transparent';
        });
        panels.forEach(p => p.style.display = 'none');
        const objTab = document.querySelector('.plan-tab[data-tab="objectives"]');
        objTab.classList.add('active');
        objTab.style.color = 'var(--accent-blue)';
        objTab.style.borderBottomColor = 'var(--accent-blue)';
        document.getElementById('panel-objectives').style.display = 'block';

        // Clear all fields
        clearPlanForm();

        // Load existing plan
        await loadPlan(eventId);

        planModal.style.display = 'block';
    };

    // ============================
    // DYNAMIC TABLE ROW HELPERS
    // ============================

    const inputStyle = 'width:100%; padding:6px 8px; border:1px solid #e2e8f0; border-radius:4px; font-family:inherit; font-size:13px; outline:none;';
    const removeBtnStyle = 'background:none; border:none; color:#ef4444; cursor:pointer; font-size:18px; font-weight:bold; padding:2px 6px;';

    // Timeline rows
    window.addTimelineRow = function(data) {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td style="padding:4px; border:1px solid #e2e8f0;"><input type="text" class="tl-time" value="${data?.time || ''}" placeholder="e.g. 8:00 AM" style="${inputStyle}" /></td>
            <td style="padding:4px; border:1px solid #e2e8f0;"><input type="text" class="tl-activity" value="${data?.activity || ''}" placeholder="Activity description" style="${inputStyle}" /></td>
            <td style="padding:4px; border:1px solid #e2e8f0;"><input type="text" class="tl-person" value="${data?.person || ''}" placeholder="Person in charge" style="${inputStyle}" /></td>
            <td style="padding:4px; border:1px solid #e2e8f0; text-align:center;"><button type="button" onclick="this.closest('tr').remove()" style="${removeBtnStyle}">&times;</button></td>
        `;
        document.getElementById('timelineBody').appendChild(row);
    };

    // Committees rows
    window.addCommitteeRow = function(data) {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td style="padding:4px; border:1px solid #e2e8f0;"><input type="text" class="cm-name" value="${data?.name || ''}" placeholder="e.g. Logistics" style="${inputStyle}" /></td>
            <td style="padding:4px; border:1px solid #e2e8f0;"><input type="text" class="cm-head" value="${data?.head || ''}" placeholder="Committee head" style="${inputStyle}" /></td>
            <td style="padding:4px; border:1px solid #e2e8f0;"><input type="text" class="cm-members" value="${data?.members || ''}" placeholder="Member1, Member2..." style="${inputStyle}" /></td>
            <td style="padding:4px; border:1px solid #e2e8f0; text-align:center;"><button type="button" onclick="this.closest('tr').remove()" style="${removeBtnStyle}">&times;</button></td>
        `;
        document.getElementById('committeesBody').appendChild(row);
    };

    // Budget rows
    window.addBudgetRow = function(data) {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td style="padding:4px; border:1px solid #e2e8f0;"><input type="text" class="bg-item" value="${data?.item || ''}" placeholder="Item description" style="${inputStyle}" /></td>
            <td style="padding:4px; border:1px solid #e2e8f0;"><input type="number" class="bg-qty" value="${data?.qty || ''}" placeholder="0" min="0" style="${inputStyle} text-align:center;" oninput="window.recalcBudget()" /></td>
            <td style="padding:4px; border:1px solid #e2e8f0;"><input type="number" class="bg-cost" value="${data?.cost || ''}" placeholder="0.00" min="0" step="0.01" style="${inputStyle} text-align:center;" oninput="window.recalcBudget()" /></td>
            <td class="bg-total" style="padding:8px; border:1px solid #e2e8f0; text-align:center; font-weight:600;">₱ 0.00</td>
            <td style="padding:4px; border:1px solid #e2e8f0; text-align:center;"><button type="button" onclick="this.closest('tr').remove(); window.recalcBudget();" style="${removeBtnStyle}">&times;</button></td>
        `;
        document.getElementById('budgetBody').appendChild(row);
        window.recalcBudget();
    };

    // Program Flow rows
    window.addProgramRow = function(data) {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td style="padding:4px; border:1px solid #e2e8f0;"><input type="text" class="pf-time" value="${data?.time || ''}" placeholder="e.g. 9:00 AM" style="${inputStyle}" /></td>
            <td style="padding:4px; border:1px solid #e2e8f0;"><input type="text" class="pf-activity" value="${data?.activity || ''}" placeholder="Activity" style="${inputStyle}" /></td>
            <td style="padding:4px; border:1px solid #e2e8f0; text-align:center;"><button type="button" onclick="this.closest('tr').remove()" style="${removeBtnStyle}">&times;</button></td>
        `;
        document.getElementById('programBody').appendChild(row);
    };

    // Budget recalculation
    window.recalcBudget = function() {
        let grandTotal = 0;
        const rows = document.querySelectorAll('#budgetBody tr');
        rows.forEach(row => {
            const qty = parseFloat(row.querySelector('.bg-qty')?.value) || 0;
            const cost = parseFloat(row.querySelector('.bg-cost')?.value) || 0;
            const total = qty * cost;
            grandTotal += total;
            const totalCell = row.querySelector('.bg-total');
            if (totalCell) totalCell.textContent = `₱ ${total.toFixed(2)}`;
        });
        document.getElementById('budgetGrandTotal').textContent = `₱ ${grandTotal.toFixed(2)}`;
    };

    // ============================
    // CLEAR / POPULATE FORM
    // ============================
    function clearPlanForm() {
        document.getElementById('planObjectives').value = '';
        document.getElementById('planNotes').value = '';
        document.getElementById('planAttachment').value = '';
        document.getElementById('existingAttachment').style.display = 'none';
        document.getElementById('timelineBody').innerHTML = '';
        document.getElementById('committeesBody').innerHTML = '';
        document.getElementById('budgetBody').innerHTML = '';
        document.getElementById('programBody').innerHTML = '';
        document.getElementById('budgetGrandTotal').textContent = '₱ 0.00';
    }

    function populatePlanForm(plan) {
        document.getElementById('planObjectives').value = plan.objectives || '';
        document.getElementById('planNotes').value = plan.notes || '';

        // Attachment
        if (plan.attachmentPath) {
            const attachDiv = document.getElementById('existingAttachment');
            attachDiv.style.display = 'block';
            attachDiv.innerHTML = `<span class="material-icons-outlined" style="font-size:16px; vertical-align:middle;">attach_file</span> 
                <a href="${plan.attachmentPath}" target="_blank" style="color: var(--accent-blue); text-decoration: underline;">${plan.attachmentPath.split('/').pop()}</a>`;
        }

        // Timeline
        if (Array.isArray(plan.timeline)) {
            plan.timeline.forEach(item => window.addTimelineRow(item));
        }
        // Committees
        if (Array.isArray(plan.committees)) {
            plan.committees.forEach(item => window.addCommitteeRow(item));
        }
        // Budget
        if (Array.isArray(plan.budgetEstimate)) {
            plan.budgetEstimate.forEach(item => window.addBudgetRow(item));
        }
        // Program Flow
        if (Array.isArray(plan.programFlow)) {
            plan.programFlow.forEach(item => window.addProgramRow(item));
        }
    }

    // ============================
    // LOAD PLAN — Supabase
    // ============================
    async function loadPlan(eventId) {
        try {
            const sb = window.sb;
            if (!sb) return;

            const { data, error } = await sb
                .from('event_implementation_plan')
                .select('*')
                .eq('eventID', eventId)
                .single();

            if (error && error.code !== 'PGRST116') {
                console.warn('Could not load plan', error);
                return;
            }

            if (data) {
                // Attachment URL from Supabase Storage if stored
                const plan = {
                    objectives: data.objectives,
                    notes: data.notes,
                    attachmentPath: data.attachmentPath || null,
                    timeline: tryParseJSON(data.timeline),
                    committees: tryParseJSON(data.committees),
                    budgetEstimate: tryParseJSON(data.budgetEstimate),
                    programFlow: tryParseJSON(data.programFlow),
                };
                populatePlanForm(plan);
            }
        } catch (e) {
            console.warn('Could not load plan', e);
        }
    }

    function tryParseJSON(val) {
        if (!val) return [];
        if (Array.isArray(val)) return val;
        try { return JSON.parse(val); } catch { return []; }
    }

    // ============================
    // COLLECT PLAN DATA
    // ============================
    function collectPlanData() {
        const eventID = document.getElementById('planEventId').value;
        const objectives = document.getElementById('planObjectives').value;
        const notes = document.getElementById('planNotes').value;

        // Timeline
        const timeline = [];
        document.querySelectorAll('#timelineBody tr').forEach(row => {
            const time = row.querySelector('.tl-time')?.value || '';
            const activity = row.querySelector('.tl-activity')?.value || '';
            const person = row.querySelector('.tl-person')?.value || '';
            if (time || activity || person) {
                timeline.push({ time, activity, person });
            }
        });

        // Committees
        const committees = [];
        document.querySelectorAll('#committeesBody tr').forEach(row => {
            const name = row.querySelector('.cm-name')?.value || '';
            const head = row.querySelector('.cm-head')?.value || '';
            const members = row.querySelector('.cm-members')?.value || '';
            if (name || head || members) {
                committees.push({ name, head, members });
            }
        });

        // Budget
        const budgetEstimate = [];
        document.querySelectorAll('#budgetBody tr').forEach(row => {
            const item = row.querySelector('.bg-item')?.value || '';
            const qty = parseFloat(row.querySelector('.bg-qty')?.value) || 0;
            const cost = parseFloat(row.querySelector('.bg-cost')?.value) || 0;
            if (item || qty || cost) {
                budgetEstimate.push({ item, qty, cost });
            }
        });

        // Program Flow
        const programFlow = [];
        document.querySelectorAll('#programBody tr').forEach(row => {
            const time = row.querySelector('.pf-time')?.value || '';
            const activity = row.querySelector('.pf-activity')?.value || '';
            if (time || activity) {
                programFlow.push({ time, activity });
            }
        });

        return { eventID, objectives, timeline, committees, budgetEstimate, programFlow, notes };
    }

    // ============================
    // SAVE PLAN — Supabase upsert
    // ============================
    savePlanBtn.addEventListener('click', async function() {
        const planData = collectPlanData();

        if (!planData.eventID) {
            swal("Error", "No event selected.", "error");
            return;
        }

        try {
            const sb = window.sb;
            if (!sb) throw new Error('Supabase not initialised');

            let attachmentPath = null;

            // Upload attachment to Storage if a file was chosen
            const fileInput = document.getElementById('planAttachment');
            if (fileInput && fileInput.files.length > 0) {
                const file = fileInput.files[0];
                const filePath = `plans/${planData.eventID}/${Date.now()}_${file.name}`;
                const { error: uploadError } = await sb.storage
                    .from('events')
                    .upload(filePath, file, { upsert: true });
                if (!uploadError) {
                    const { data: urlData } = sb.storage.from('events').getPublicUrl(filePath);
                    attachmentPath = urlData?.publicUrl || filePath;
                }
            }

            const upsertPayload = {
                eventID: planData.eventID,
                objectives: planData.objectives,
                notes: planData.notes,
                timeline: JSON.stringify(planData.timeline),
                committees: JSON.stringify(planData.committees),
                budgetEstimate: JSON.stringify(planData.budgetEstimate),
                programFlow: JSON.stringify(planData.programFlow),
            };
            if (attachmentPath) upsertPayload.attachmentPath = attachmentPath;

            const { error: upsertError } = await sb
                .from('event_implementation_plan')
                .upsert(upsertPayload, { onConflict: 'eventID' });

            if (upsertError) throw upsertError;

            swal("Saved!", "Implementation plan saved.", "success");
        } catch (err) {
            console.error("Save plan error:", err);
            swal("Error", err.message || "Network error occurred.", "error");
        }
    });

    // ============================
    // DELETE PLAN — Supabase
    // ============================
    deletePlanBtn.addEventListener('click', async function() {
        const eventID = document.getElementById('planEventId').value;
        if (!eventID) return;

        swal({
            title: "Delete Plan?",
            text: "This will permanently delete the implementation plan for this event.",
            icon: "warning",
            buttons: ["Cancel", "Yes, Delete"],
            dangerMode: true,
        }).then(async (willDelete) => {
            if (!willDelete) return;

            try {
                const sb = window.sb;
                if (!sb) throw new Error('Supabase not initialised');

                const { error } = await sb
                    .from('event_implementation_plan')
                    .delete()
                    .eq('eventID', eventID);

                if (error) throw error;

                clearPlanForm();
                swal("Deleted", "Implementation plan removed.", "success");
            } catch (err) {
                console.error("Delete plan error:", err);
                swal("Error", err.message || "Failed to delete.", "error");
            }
        });
    });
});
