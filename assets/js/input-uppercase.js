/**
 * input-uppercase.js - Automatic uppercase formatting for Portify
 * Enforces uppercase on user text inputs while strictly excluding
 * password, email, and specific non-text fields (file, date, checkbox, etc.)
 */
(function () {
    function shouldTransform(el) {
        if (!el || !el.tagName) return false;
        var tag = el.tagName.toUpperCase();

        // Only target input and textarea
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') return false;

        // Skip if marked with data-no-uppercase
        if (el.dataset && el.dataset.noUppercase !== undefined) return false;

        // Exclude inputs by type
        var type = (el.getAttribute('type') || (tag === 'INPUT' ? 'text' : '')).toLowerCase();
        var excludedTypes = [
            'password',
            'email',
            'file',
            'date',
            'datetime-local',
            'time',
            'month',
            'week',
            'color',
            'checkbox',
            'radio',
            'range',
            'hidden',
            'submit',
            'button',
            'reset',
            'image'
        ];
        if (excludedTypes.indexOf(type) !== -1) return false;

        // Exclude inputs by ID or name specifically referencing email or password
        var id = (el.id || '').toLowerCase();
        var name = (el.name || '').toLowerCase();
        if (id.indexOf('email') !== -1 || name.indexOf('email') !== -1) return false;
        if (id.indexOf('pass') !== -1 || name.indexOf('pass') !== -1) return false;

        return true;
    }

    function handleInputEvent(e) {
        var el = e.target;
        if (!shouldTransform(el)) return;

        var val = el.value;
        if (typeof val === 'string') {
            var upper = val.toUpperCase();
            if (val !== upper) {
                // Preserve cursor position during transformation
                var start = el.selectionStart;
                var end = el.selectionEnd;
                el.value = upper;
                if (start !== null && end !== null && typeof el.setSelectionRange === 'function') {
                    try {
                        el.setSelectionRange(start, end);
                    } catch (err) {
                        // Some input types might not support selection range
                    }
                }
            }
        }
    }

    // Capture input events early so value transforms immediately as user types
    document.addEventListener('input', handleInputEvent, true);

    // Apply uppercase CSS rules globally to style appearance smoothly
    function injectUppercaseStyles() {
        if (document.getElementById('portify-uppercase-styles')) return;
        var style = document.createElement('style');
        style.id = 'portify-uppercase-styles';
        style.textContent = `
            input:not([type="password"]):not([type="email"]):not([type="file"]):not([type="date"]):not([type="datetime-local"]):not([type="time"]):not([type="checkbox"]):not([type="radio"]):not([type="color"]):not([type="range"]):not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]):not([type="image"]):not([id*="email" i]):not([name*="email" i]):not([id*="pass" i]):not([name*="pass" i]):not([data-no-uppercase]),
            textarea:not([id*="email" i]):not([name*="email" i]):not([id*="pass" i]):not([name*="pass" i]):not([data-no-uppercase]) {
                text-transform: uppercase;
            }
            input[type="password"],
            input[type="email"],
            input[id*="email" i],
            input[name*="email" i],
            input[id*="pass" i],
            input[name*="pass" i],
            [data-no-uppercase] {
                text-transform: none !important;
            }
        `;
        (document.head || document.documentElement).appendChild(style);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', injectUppercaseStyles);
    } else {
        injectUppercaseStyles();
    }
})();
