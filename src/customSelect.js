// Replaces native <select> menus with a styled dropdown (a bottom sheet on
// phones). The real <select> stays in the page, hidden, so every existing
// form, value and "change" listener keeps working unchanged.

const CHEVRON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>';

let openSelect = null;

function escapeText(value) {
    return String(value).replace(/[&<>]/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[character]);
}

function labelFor(select) {
    const option = select.options[select.selectedIndex];
    return option ? option.textContent.trim() : '';
}

function titleFor(select) {
    const label = select.closest('label');
    if (label) {
        const clone = label.cloneNode(true);
        clone.querySelectorAll('select, .cselect-panel, .cselect-button, svg').forEach(node => node.remove());
        const text = clone.textContent.replace(/\s+/g, ' ').trim();
        if (text) return text;
    }
    return select.getAttribute('aria-label') || 'Choose an option';
}

function closePanel() {
    if (!openSelect) return;
    const { wrapper, panel, backdrop, onKey, onScroll } = openSelect;
    wrapper.classList.remove('open');
    wrapper.querySelector('.cselect-button')?.setAttribute('aria-expanded', 'false');
    panel.remove();
    backdrop?.remove();
    document.removeEventListener('keydown', onKey, true);
    window.removeEventListener('resize', closePanel);
    window.removeEventListener('scroll', onScroll, true);
    document.body.classList.remove('cselect-sheet-open');
    openSelect = null;
}

function choose(select, value) {
    if (select.value !== value) {
        select.value = value;
        select.dispatchEvent(new Event('input', { bubbles: true }));
        select.dispatchEvent(new Event('change', { bubbles: true }));
    }
    closePanel();
}

function optionMarkup(option, index) {
    const text = escapeText(option.textContent) || '&nbsp;';
    return '<button type="button" role="option" class="cselect-option' + (option.selected ? ' selected' : '') + '"'
        + ' data-index="' + index + '" aria-selected="' + option.selected + '"'
        + (option.disabled ? ' disabled' : '') + '>'
        + '<span>' + text + '</span>' + (option.selected ? CHECK : '') + '</button>';
}

function openPanel(select, wrapper) {
    if (select.disabled) return;
    closePanel();
    const button = wrapper.querySelector('.cselect-button');
    const isPhone = window.matchMedia('(max-width: 700px)').matches;
    const options = [...select.options];

    const panel = document.createElement('div');
    panel.className = 'cselect-panel' + (isPhone ? ' cselect-sheet' : '');
    panel.setAttribute('role', 'listbox');
    const header = isPhone
        ? '<div class="cselect-sheet-handle" aria-hidden="true"></div><div class="cselect-sheet-title"></div>'
        : '';
    panel.innerHTML = header + '<div class="cselect-options">' + options.map(optionMarkup).join('') + '</div>';
    if (isPhone) panel.querySelector('.cselect-sheet-title').textContent = titleFor(select);

    let backdrop = null;
    if (isPhone) {
        backdrop = document.createElement('div');
        backdrop.className = 'cselect-backdrop';
        backdrop.addEventListener('click', closePanel);
        document.body.append(backdrop);
        document.body.classList.add('cselect-sheet-open');
    }
    document.body.append(panel);

    if (!isPhone) {
        const rect = button.getBoundingClientRect();
        panel.style.minWidth = rect.width + 'px';
        panel.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - rect.width - 8)) + 'px';
        const below = window.innerHeight - rect.bottom;
        const panelHeight = Math.min(panel.offsetHeight, 300);
        if (below < panelHeight + 12 && rect.top > below) {
            panel.style.bottom = (window.innerHeight - rect.top + 6) + 'px';
            panel.style.maxHeight = Math.min(300, rect.top - 12) + 'px';
        } else {
            panel.style.top = (rect.bottom + 6) + 'px';
            panel.style.maxHeight = Math.min(300, below - 12) + 'px';
        }
    }

    const items = [...panel.querySelectorAll('.cselect-option:not(:disabled)')];
    const onKey = event => {
        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            closePanel();
            button.focus();
        } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            const current = items.indexOf(document.activeElement);
            const next = event.key === 'ArrowDown'
                ? (current + 1) % items.length
                : (current <= 0 ? items.length - 1 : current - 1);
            items[next]?.focus();
        }
    };
    const onScroll = event => {
        if (!isPhone && !panel.contains(event.target)) closePanel();
    };
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', closePanel);
    window.addEventListener('scroll', onScroll, true);

    panel.addEventListener('click', event => {
        const item = event.target.closest('.cselect-option');
        if (!item || item.disabled) return;
        choose(select, select.options[Number(item.dataset.index)].value);
        button.focus();
    });

    wrapper.classList.add('open');
    button.setAttribute('aria-expanded', 'true');
    openSelect = { wrapper, panel, backdrop, onKey, onScroll };
    const first = items.find(item => item.classList.contains('selected')) || items[0];
    first?.focus();
    panel.querySelector('.cselect-option.selected')?.scrollIntoView({ block: 'nearest' });
}

function sync(select) {
    const wrapper = select.closest('.cselect');
    if (!wrapper) return;
    const button = wrapper.querySelector('.cselect-button');
    const label = button.querySelector('.cselect-label');
    label.textContent = labelFor(select) || ' ';
    label.classList.toggle('placeholder', !select.value);
    button.disabled = select.disabled;
    wrapper.classList.toggle('disabled', select.disabled);
}

function enhance(select) {
    if (select.dataset.native !== undefined || select.multiple || select.size > 1 || select.closest('.cselect')) return;
    const style = getComputedStyle(select);
    const wrapper = document.createElement('span');
    wrapper.className = 'cselect';
    wrapper.style.marginTop = style.marginTop;
    wrapper.style.marginBottom = style.marginBottom;
    select.style.margin = '0';
    select.parentNode.insertBefore(wrapper, select);
    wrapper.append(select);

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cselect-button';
    button.setAttribute('aria-haspopup', 'listbox');
    button.setAttribute('aria-expanded', 'false');
    const ariaLabel = select.getAttribute('aria-label');
    if (ariaLabel) button.setAttribute('aria-label', ariaLabel);
    button.innerHTML = '<span class="cselect-label"></span>' + CHEVRON;
    wrapper.append(button);
    select.classList.add('cselect-native');
    select.tabIndex = -1;

    button.addEventListener('click', () => {
        if (openSelect && openSelect.wrapper === wrapper) closePanel();
        else openPanel(select, wrapper);
    });
    select.addEventListener('change', () => sync(select));
    select.addEventListener('focus', () => button.focus());
    new MutationObserver(() => sync(select)).observe(select, {
        childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['disabled']
    });
    sync(select);
}

function enhanceAll(root) {
    root.querySelectorAll('select').forEach(enhance);
}

export function initCustomSelects() {
    // Setting select.value from code must refresh the styled label too.
    const descriptor = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
    if (descriptor && descriptor.set) {
        Object.defineProperty(HTMLSelectElement.prototype, 'value', {
            configurable: true,
            get: descriptor.get,
            set(value) {
                descriptor.set.call(this, value);
                if (this.closest && this.closest('.cselect')) sync(this);
            }
        });
    }

    let queued = false;
    const schedule = () => {
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => {
            queued = false;
            enhanceAll(document);
            if (openSelect && !openSelect.wrapper.isConnected) closePanel();
        });
    };
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
    document.addEventListener('click', event => {
        if (openSelect && !openSelect.panel.contains(event.target) && !openSelect.wrapper.contains(event.target)) {
            closePanel();
        }
    });
    enhanceAll(document);
}
