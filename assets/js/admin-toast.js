// admin-toast.js - Standardized Global Toast Notification System
(function () {
    let container = null;

    function getOrCreateContainer() {
        if (!container || !document.body.contains(container)) {
            container = document.getElementById('portify-toast-container');
            if (!container) {
                container = document.createElement('div');
                container.id = 'portify-toast-container';
                container.className = 'portify-toast-container';
                container.setAttribute('aria-live', 'polite');
                document.body.appendChild(container);
            }
        }
        return container;
    }

    const icons = {
        success: 'check_circle',
        error: 'error',
        warning: 'warning',
        info: 'info'
    };

    const titles = {
        success: 'Success',
        error: 'Error',
        warning: 'Warning',
        info: 'Notice'
    };

    /**
     * Show a toast notification
     * @param {string} message - Message to display
     * @param {'success'|'error'|'warning'|'info'} type - Type of toast
     * @param {number} duration - Duration in milliseconds (default: 4000)
     */
    function showToast(message, type = 'info', duration = 4000) {
        if (!message) return;
        type = ['success', 'error', 'warning', 'info'].includes(type) ? type : 'info';

        const toastContainer = getOrCreateContainer();
        const toast = document.createElement('div');
        toast.className = `portify-toast portify-toast-${type}`;

        const iconName = icons[type];
        const defaultTitle = titles[type];

        toast.innerHTML = `
            <span class="material-icons-outlined portify-toast-icon">${iconName}</span>
            <div class="portify-toast-content">
                <div class="portify-toast-title">${defaultTitle}</div>
                <p class="portify-toast-message">${escapeHtml(message)}</p>
            </div>
            <button type="button" class="portify-toast-close" aria-label="Close notification">
                <span class="material-icons-outlined" style="font-size: 18px;">close</span>
            </button>
            <div class="portify-toast-progress">
                <div class="portify-toast-progress-bar"></div>
            </div>
        `;

        toastContainer.appendChild(toast);

        // Trigger reflow for slide animation
        toast.offsetHeight;
        toast.classList.add('show');

        // Progress bar animation
        const progressBar = toast.querySelector('.portify-toast-progress-bar');
        if (progressBar && duration > 0) {
            progressBar.style.transition = `transform ${duration}ms linear`;
            progressBar.style.transform = 'scaleX(0)';
        }

        let dismissTimeout = null;

        function dismiss() {
            if (dismissTimeout) clearTimeout(dismissTimeout);
            toast.classList.remove('show');
            toast.classList.add('hide');
            setTimeout(() => {
                if (toast.parentNode) {
                    toast.parentNode.removeChild(toast);
                }
            }, 300);
        }

        if (duration > 0) {
            dismissTimeout = setTimeout(dismiss, duration);
        }

        const closeBtn = toast.querySelector('.portify-toast-close');
        if (closeBtn) {
            closeBtn.addEventListener('click', function (e) {
                e.stopPropagation();
                dismiss();
            });
        }

        toast.addEventListener('click', dismiss);
    }

    function escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    // Expose globally
    window.showToast = showToast;
    window.PortifyToast = {
        show: showToast,
        success: (msg, dur) => showToast(msg, 'success', dur),
        error: (msg, dur) => showToast(msg, 'error', dur),
        warning: (msg, dur) => showToast(msg, 'warning', dur),
        info: (msg, dur) => showToast(msg, 'info', dur)
    };
})();
