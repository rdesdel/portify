// offline-sync.js - Portify Offline Database & Auto-Sync Engine
(function () {
    // 0. Register Service Worker for Complete Offline App Shell Caching
    if ('serviceWorker' in navigator) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('/sw.js', { scope: '/' })
                .then(reg => {
                    console.log('[SW] Service Worker registered successfully with scope:', reg.scope);
                })
                .catch(err => {
                    console.warn('[SW] Service Worker registration failed:', err);
                });
        });
    }

    const DB_NAME = "PortifyOfflineDB";
    const DB_VERSION = 2;
    const QUEUE_STORE = "attendance_queue";
    const EVENTS_STORE = "cached_events";
    const PORTFOLIO_STORE = "cached_portfolio";
    const PROFILE_STORE = "cached_profile";

    let dbInstance = null;

    // 1. Initialize IndexedDB
    function getDB() {
        return new Promise((resolve, reject) => {
            if (dbInstance) return resolve(dbInstance);

            const request = indexedDB.open(DB_NAME, DB_VERSION);

            request.onupgradeneeded = function (event) {
                const db = event.target.result;
                if (!db.objectStoreNames.contains(QUEUE_STORE)) {
                    const queueStore = db.createObjectStore(QUEUE_STORE, { keyPath: "clientUUID" });
                    queueStore.createIndex("timestamp", "timestamp", { unique: false });
                    queueStore.createIndex("synced", "synced", { unique: false });
                }
                if (!db.objectStoreNames.contains(EVENTS_STORE)) {
                    db.createObjectStore(EVENTS_STORE, { keyPath: "eventID" });
                }
                if (!db.objectStoreNames.contains(PORTFOLIO_STORE)) {
                    db.createObjectStore(PORTFOLIO_STORE, { keyPath: "cacheKey" });
                }
                if (!db.objectStoreNames.contains(PROFILE_STORE)) {
                    db.createObjectStore(PROFILE_STORE, { keyPath: "cacheKey" });
                }
            };

            request.onsuccess = function (event) {
                dbInstance = event.target.result;
                resolve(dbInstance);
            };

            request.onerror = function (event) {
                console.error("IndexedDB error:", event.target.error);
                reject(event.target.error);
            };
        });
    }

    // 2. Queue an attendance record offline (deduped by student + event)
    async function queueAttendance(studentID, eventID, role = "participant") {
        const db = await getDB();

        // Dedupe: don't queue the same student for the same event twice
        const existing = await new Promise((resolve, reject) => {
            const tx = db.transaction([QUEUE_STORE], "readonly");
            const req = tx.objectStore(QUEUE_STORE).getAll();
            req.onsuccess = () => resolve(req.result || []);
            req.onerror = (e) => reject(e.target.error);
        });
        const dup = existing.find(r =>
            String(r.studentID).toLowerCase() === String(studentID).toLowerCase() &&
            String(r.eventID) === String(eventID)
        );
        if (dup) {
            updateOfflineUIBadge();
            return { ...dup, duplicate: true };
        }

        const clientUUID = "OFF_" + Date.now() + "_" + Math.random().toString(36).substr(2, 9);
        const record = {
            clientUUID,
            studentID,
            eventID,
            role,
            timestamp: new Date().toISOString(),
            synced: 0
        };

        return new Promise((resolve, reject) => {
            const tx = db.transaction([QUEUE_STORE], "readwrite");
            const store = tx.objectStore(QUEUE_STORE);
            const req = store.add(record);

            req.onsuccess = () => {
                updateOfflineUIBadge();
                resolve(record);
            };
            req.onerror = (e) => reject(e.target.error);
        });
    }

    // 3. Get all pending offline attendance records
    async function getPendingRecords() {
        const db = await getDB();
        return new Promise((resolve, reject) => {
            const tx = db.transaction([QUEUE_STORE], "readonly");
            const store = tx.objectStore(QUEUE_STORE);
            const req = store.getAll();

            req.onsuccess = () => resolve(req.result || []);
            req.onerror = (e) => reject(e.target.error);
        });
    }

    // 4. Remove successfully synced records
    async function removeRecords(uuids) {
        if (!uuids || !uuids.length) return;
        const db = await getDB();
        return new Promise((resolve, reject) => {
            const tx = db.transaction([QUEUE_STORE], "readwrite");
            const store = tx.objectStore(QUEUE_STORE);
            uuids.forEach(id => store.delete(id));

            tx.oncomplete = () => {
                updateOfflineUIBadge();
                resolve();
            };
            tx.onerror = (e) => reject(e.target.error);
        });
    }

    // 5. Cache events locally for offline selection
    async function cacheEvents(eventsList) {
        if (!Array.isArray(eventsList)) return;
        try {
            // Also store in localStorage as instant sync backup
            try {
                localStorage.setItem("portify_cached_events_backup", JSON.stringify(eventsList));
            } catch (lsErr) {}

            const db = await getDB();
            const tx = db.transaction([EVENTS_STORE], "readwrite");
            const store = tx.objectStore(EVENTS_STORE);
            eventsList.forEach(ev => store.put(ev));
        } catch (e) {
            console.warn("Error caching events offline:", e);
        }
    }

    // 6. Retrieve cached events when offline
    async function getCachedEvents() {
        try {
            const db = await getDB();
            const idbData = await new Promise((resolve) => {
                const tx = db.transaction([EVENTS_STORE], "readonly");
                const store = tx.objectStore(EVENTS_STORE);
                const req = store.getAll();
                req.onsuccess = () => resolve(req.result || []);
                req.onerror = () => resolve([]);
            });

            if (Array.isArray(idbData) && idbData.length > 0) {
                return idbData;
            }
        } catch (e) {
            console.warn("[OfflineCache] IndexedDB events read failed, trying localStorage:", e);
        }

        // Fallback to localStorage backup
        try {
            const raw = localStorage.getItem("portify_cached_events_backup");
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed) && parsed.length > 0) return parsed;
            }
        } catch (e) {}

        return [];
    }

    // 7. Auto-Sync Execution Engine
    let isSyncing = false;

    // Wait up to `maxMs` for window.sb to be initialized (Supabase CDN may load
    // async; on a SW cache hit the page resolves before the network request for
    // supabase-config.js completes).
    function waitForSupabase(maxMs) {
        return new Promise((resolve, reject) => {
            if (window.sb) return resolve(window.sb);
            const start = Date.now();
            const interval = setInterval(() => {
                if (window.sb) {
                    clearInterval(interval);
                    resolve(window.sb);
                } else if (Date.now() - start >= maxMs) {
                    clearInterval(interval);
                    reject(new Error('Supabase not initialised after ' + maxMs + 'ms'));
                }
            }, 150);
        });
    }

    async function triggerAutoSync() {
        if (isSyncing) return;
        if (!navigator.onLine) return;

        const records = await getPendingRecords();
        if (!records.length) {
            updateOfflineUIBadge(0);
            return;
        }

        isSyncing = true;
        setSyncStatusVisual("syncing", `Syncing ${records.length} scan${records.length > 1 ? 's' : ''}...`);

        try {
            // Wait up to 8 seconds for Supabase client to be ready
            const sb = await waitForSupabase(8000);
            if (!sb) throw new Error('Supabase not initialised');

            // Sync row-by-row so one bad record never blocks the rest.
            // Use the same plain INSERT the online scanner uses — no upsert/onConflict
            // because we cannot guarantee the DB has a named unique constraint.
            // Manually check for a duplicate first so the insert doesn't blow up.
            const syncedUUIDs = [];
            const failedRows = [];
            for (const r of records) {
                try {
                    // 1. Check if this student is already checked in for this event
                    const { data: existing, error: checkError } = await sb
                        .from('event_participation')
                        .select('participationID')
                        .eq('eventID', r.eventID)
                        .eq('studentID', r.studentID)
                        .maybeSingle();

                    if (checkError) throw checkError;

                    if (existing) {
                        // Already in DB — treat as synced, remove from queue
                        console.log('[AutoSync] Already exists in DB, removing from queue:', r.studentID, r.eventID);
                        syncedUUIDs.push(r.clientUUID);
                        continue;
                    }

                    // 2. Insert — match exact shape the online scanner uses
                    const { error: insertError } = await sb
                        .from('event_participation')
                        .insert({
                            studentID: r.studentID,
                            eventID: r.eventID,
                            role: r.role || 'participant'
                        });

                    if (insertError) throw insertError;
                    syncedUUIDs.push(r.clientUUID);
                } catch (rowErr) {
                    console.warn("[AutoSync] Row failed:", r.studentID, r.eventID, rowErr);
                    failedRows.push({ record: r, error: rowErr });
                }
            }

            // Drop permanently-failing rows (e.g. unknown studentID, deleted event)
            // so they don't retry forever and poison the queue.
            const fatalCodes = ['23503', '23502', '22P02', '42703', '42P10'];
            const deadUUIDs = failedRows
                .filter(f => {
                    const code = f.error?.code || f.error?.message?.match(/\b(\d{5})\b/)?.[1];
                    return code && fatalCodes.includes(code);
                })
                .map(f => f.record.clientUUID);

            await removeRecords([...syncedUUIDs, ...deadUUIDs]);

            if (syncedUUIDs.length) {
                setSyncStatusVisual("success", `Synced ${syncedUUIDs.length} record${syncedUUIDs.length > 1 ? 's' : ''}!`);
            } else if (records.length) {
                setSyncStatusVisual("error", `${records.length} record(s) failed to sync — will retry`);
            }

            // If on attendance management page, refresh table
            if (typeof window.fetchAttendance === 'function') {
                window.fetchAttendance();
            }

            setTimeout(() => {
                updateOfflineUIBadge();
            }, 3500);
        } catch (err) {
            console.warn("Auto-sync attempt delayed:", err);
            setSyncStatusVisual("error", "Sync will retry automatically");
            setTimeout(() => {
                updateOfflineUIBadge();
            }, 4000);
        } finally {
            isSyncing = false;
        }
    }

    // 8. Visual Offline & Sync Indicator Pill
    function setSyncStatusVisual(type, message) {
        let pill = document.getElementById("portifyOfflineSyncPill");
        if (!pill) {
            pill = document.createElement("div");
            pill.id = "portifyOfflineSyncPill";
            pill.className = "portify-offline-sync-pill";
            document.body.appendChild(pill);
            pill.onclick = triggerAutoSync;
        }

        if (type === "syncing") {
            pill.style.display = "flex";
            pill.className = "portify-offline-sync-pill syncing";
            pill.innerHTML = `
                <span class="material-icons-outlined spin-icon">sync</span>
                <span>${message || "Syncing..."}</span>
            `;
        } else if (type === "success") {
            pill.style.display = "flex";
            pill.className = "portify-offline-sync-pill success";
            pill.innerHTML = `
                <span class="material-icons-outlined">cloud_done</span>
                <span>${message || "All records synced"}</span>
            `;
        } else if (type === "offline") {
            pill.style.display = "flex";
            pill.className = "portify-offline-sync-pill offline";
            pill.innerHTML = `
                <span class="material-icons-outlined">cloud_off</span>
                <span>${message || "Offline Mode"}</span>
            `;
        } else {
            pill.style.display = "none";
        }
    }

    async function updateOfflineUIBadge(forcedCount) {
        const count = typeof forcedCount === 'number' ? forcedCount : (await getPendingRecords()).length;
        if (!navigator.onLine) {
            setSyncStatusVisual("offline", count > 0 ? `Offline (${count} pending)` : "Offline Mode");
        } else if (count > 0) {
            setSyncStatusVisual("offline", `${count} pending sync • Tap`);
        } else {
            setSyncStatusVisual("idle");
        }
    }

    // 9. Listeners for Connection State Changes
    window.addEventListener("online", () => {
        console.log("Device back online. Triggering auto-sync...");
        // Small delay so the page/SW has a moment to re-hydrate scripts
        // before we try to reach window.sb
        setTimeout(triggerAutoSync, 800);
    });

    window.addEventListener("offline", () => {
        console.log("Device went offline.");
        updateOfflineUIBadge();
    });

    // App Resume / Tab Focus auto-sync trigger
    document.addEventListener("visibilitychange", () => {
        if (!document.hidden && navigator.onLine) {
            triggerAutoSync();
        }
    });

    // Capacitor Network Plugin Integration (if running inside native mobile app)
    if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Network) {
        try {
            window.Capacitor.Plugins.Network.addListener("networkStatusChange", status => {
                if (status.connected) {
                    setTimeout(triggerAutoSync, 800);
                } else {
                    updateOfflineUIBadge();
                }
            });
        } catch (e) {}
    }

    // Periodic Heartbeat Auto-Sync every 45 seconds if pending records exist
    setInterval(() => {
        if (navigator.onLine) {
            triggerAutoSync();
        }
    }, 45000);

    // Initial check
    setTimeout(() => {
        triggerAutoSync();
        updateOfflineUIBadge();
    }, 1500);

    // ======= Phase 2: Portfolio Data Caching =======

    async function cachePortfolioData(studentID, data) {
        try {
            // Backup in localStorage
            try {
                localStorage.setItem('portify_cached_portfolio_' + studentID, JSON.stringify(data));
                localStorage.setItem('portify_cached_portfolio__latest', JSON.stringify(data));
            } catch (lsErr) {}

            const db = await getDB();
            const tx = db.transaction([PORTFOLIO_STORE], "readwrite");
            const store = tx.objectStore(PORTFOLIO_STORE);
            store.put({
                cacheKey: studentID,
                data: data,
                cachedAt: new Date().toISOString()
            });
        } catch (e) {
            console.warn("[OfflineCache] Failed to cache portfolio:", e);
        }
    }

    async function getCachedPortfolio(studentID) {
        try {
            const db = await getDB();
            const result = await new Promise((resolve) => {
                const tx = db.transaction([PORTFOLIO_STORE], "readonly");
                const store = tx.objectStore(PORTFOLIO_STORE);
                const req = store.get(studentID);
                req.onsuccess = () => resolve(req.result ? req.result.data : null);
                req.onerror = () => resolve(null);
            });
            if (result) return result;
        } catch (e) {
            console.warn("[OfflineCache] IndexedDB portfolio read failed:", e);
        }

        // Fallback to localStorage backup
        try {
            const raw = localStorage.getItem('portify_cached_portfolio_' + studentID) 
                     || localStorage.getItem('portify_cached_portfolio__latest');
            if (raw) return JSON.parse(raw);
        } catch (e) {}

        return null;
    }

    // ======= Phase 2: Profile Data Caching =======

    async function cacheProfileData(studentID, data) {
        try {
            const db = await getDB();
            const tx = db.transaction([PROFILE_STORE], "readwrite");
            const store = tx.objectStore(PROFILE_STORE);
            store.put({
                cacheKey: studentID,
                data: data,
                cachedAt: new Date().toISOString()
            });
        } catch (e) {
            console.warn("[OfflineCache] Failed to cache profile:", e);
        }
    }

    async function getCachedProfile(studentID) {
        try {
            const db = await getDB();
            return new Promise((resolve) => {
                const tx = db.transaction([PROFILE_STORE], "readonly");
                const store = tx.objectStore(PROFILE_STORE);
                const req = store.get(studentID);
                req.onsuccess = () => resolve(req.result ? req.result.data : null);
                req.onerror = () => resolve(null);
            });
        } catch (e) {
            return null;
        }
    }

    // ======= Phase 5: Offline Mode Banner =======

    function showOfflineBanner() {
        if (document.getElementById('portify-offline-banner')) return;
        const banner = document.createElement('div');
        banner.id = 'portify-offline-banner';
        banner.innerHTML = `
            <i class="ri-wifi-off-line" style="margin-right:6px;"></i>
            You are offline — showing cached data
        `;
        banner.style.cssText = `
            position: fixed; top: 0; left: 0; right: 0; z-index: 99999;
            background: linear-gradient(135deg, #f59e0b, #d97706); color: #fff;
            text-align: center; padding: 8px 16px; font-size: 0.85rem;
            font-weight: 600; letter-spacing: 0.3px;
            display: flex; align-items: center; justify-content: center;
            box-shadow: 0 2px 8px rgba(0,0,0,0.15);
            animation: slideDown 0.3s ease;
        `;
        document.body.prepend(banner);
        // Add padding to body so content isn't hidden
        document.body.style.paddingTop = (banner.offsetHeight || 36) + 'px';
    }

    function hideOfflineBanner() {
        const banner = document.getElementById('portify-offline-banner');
        if (banner) {
            document.body.style.paddingTop = '';
            banner.remove();
        }
    }

    // Monitor connection state for banner
    window.addEventListener("offline", showOfflineBanner);
    window.addEventListener("online", hideOfflineBanner);
    if (!navigator.onLine) {
        document.addEventListener('DOMContentLoaded', showOfflineBanner);
    }

    // Export to global scope
    window.PortifyOffline = {
        queueAttendance,
        getPendingRecords,
        triggerAutoSync,
        cacheEvents,
        getCachedEvents,
        cachePortfolioData,
        getCachedPortfolio,
        cacheProfileData,
        getCachedProfile,
        updateOfflineUIBadge,
        showOfflineBanner,
        hideOfflineBanner
    };
})();
