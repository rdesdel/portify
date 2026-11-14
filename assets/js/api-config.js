// assets/js/api-config.js
// All API calls now go through Supabase — no remote base URL needed
(function () {
    window.PORTIFY_API_BASE = '';

    /**
     * Compute effective event status dynamically in real-time.
     * An event is:
     * - 'inactive' (Concluded) if:
     *     a) explicit eventStatus is 'inactive', OR
     *     b) now > end of the event day (23:59:59.999), OR
     *     c) now > 4 hours after the scheduled start time
     * - 'active' (Ongoing) if:
     *     explicit status is 'active' OR (now >= start time && now <= end cutoff)
     * - 'upcoming' if:
     *     now < start time and not explicitly inactive
     *
     * @param {Object} event Object containing dateEvent and eventStatus
     * @param {Date|number} [now] Optional reference time (defaults to Date.now())
     * @returns {{ status: 'upcoming'|'active'|'inactive', label: 'Upcoming'|'Ongoing'|'Concluded', isConcluded: boolean, isOngoing: boolean, isUpcoming: boolean, endTime: number }}
     */
    window.getComputedEventStatus = function (event, now) {
        if (!event) {
            return { status: 'inactive', label: 'Concluded', isConcluded: true, isOngoing: false, isUpcoming: false, endTime: 0 };
        }

        const rawStatus = (event.eventStatus || '').toLowerCase();
        if (rawStatus === 'inactive' || rawStatus === 'concluded') {
            return { status: 'inactive', label: 'Concluded', isConcluded: true, isOngoing: false, isUpcoming: false, endTime: 0 };
        }

        if (!event.dateEvent) {
            const fallbackStatus = rawStatus === 'active' ? 'active' : 'upcoming';
            const fallbackLabel = fallbackStatus === 'active' ? 'Ongoing' : 'Upcoming';
            return {
                status: fallbackStatus,
                label: fallbackLabel,
                isConcluded: false,
                isOngoing: fallbackStatus === 'active',
                isUpcoming: fallbackStatus === 'upcoming',
                endTime: 0
            };
        }

        const startTime = new Date(event.dateEvent).getTime();
        if (isNaN(startTime)) {
            const fallbackStatus = rawStatus === 'active' ? 'active' : 'upcoming';
            return {
                status: fallbackStatus,
                label: fallbackStatus === 'active' ? 'Ongoing' : 'Upcoming',
                isConcluded: false,
                isOngoing: fallbackStatus === 'active',
                isUpcoming: fallbackStatus === 'upcoming',
                endTime: 0
            };
        }

        const currentTime = typeof now === 'number' ? now : (now instanceof Date ? now.getTime() : Date.now());

        // Cutoff calculation:
        // 1. 4 hours after start time
        const fourHoursAfter = startTime + (4 * 60 * 60 * 1000);
        // 2. End of the scheduled event day (23:59:59.999 local time)
        const eventDayEnd = new Date(startTime);
        eventDayEnd.setHours(23, 59, 59, 999);
        const dayEndMs = eventDayEnd.getTime();

        // The cutoff is whichever gives students the full activity duration
        const endTime = Math.max(fourHoursAfter, dayEndMs);

        // 30 minutes before start time is when scanners / check-ins open
        const scannerOpenTime = startTime - (30 * 60 * 1000);

        if (currentTime > endTime) {
            return { status: 'inactive', label: 'Concluded', isConcluded: true, isOngoing: false, isUpcoming: false, endTime };
        }

        if (currentTime >= scannerOpenTime || rawStatus === 'active') {
            return { status: 'active', label: 'Ongoing', isConcluded: false, isOngoing: true, isUpcoming: false, endTime };
        }

        return { status: 'upcoming', label: 'Upcoming', isConcluded: false, isOngoing: false, isUpcoming: true, endTime };
    };

    /**
     * Helper to auto-sync expired events to Supabase 'inactive' status in the background.
     * Safe to call from any screen where the user might have write permissions (organizers & admins).
     */
    window.syncExpiredEventsInDatabase = async function (events) {
        if (!window.sb || !Array.isArray(events) || events.length === 0) return;
        try {
            const now = Date.now();
            const expiredIds = events
                .filter(ev => {
                    const rawStatus = (ev.eventStatus || '').toLowerCase();
                    if (rawStatus === 'inactive') return false;
                    const comp = window.getComputedEventStatus(ev, now);
                    return comp.isConcluded;
                })
                .map(ev => ev.eventID)
                .filter(Boolean);

            if (expiredIds.length > 0) {
                await window.sb
                    .from('event')
                    .update({ eventStatus: 'inactive' })
                    .in('eventID', expiredIds);
            }
        } catch (err) {
            // Silently ignore RLS permission errors if current role cannot update
            console.warn('[Portify] Auto-sync expired events status skipped:', err?.message || err);
        }
    };
})();
