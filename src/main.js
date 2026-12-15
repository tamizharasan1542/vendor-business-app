import { createClient } from '@supabase/supabase-js';
import './style.css';
import { initCustomSelects } from './customSelect.js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

const app = document.getElementById('app');
initCustomSelects();

if (!supabaseUrl || !supabaseKey) {
    app.innerHTML = `
        <div class="center-card">
            <h2>Configuration required</h2>
            <p>Add your Supabase URL and publishable key to .env.local.</p>
        </div>
    `;
    throw new Error('Supabase configuration is missing');
}

const supabase = createClient(supabaseUrl, supabaseKey);

let currentUser = null;
let currentVendor = null;
let currentBusinessRole = null;
let businessMemberships = [];
let currentCustomerRecords = [];
let unreadNotificationCount = 0;
let notificationChannel = null;
let currentRole = 'vendor';
let selectedSection = 'overview';
let selectedProfilePage = 'home';
let pendingPhone = '';
let pendingPhoneChange = '';
let pendingAccountType = 'business';
let accountType = 'customer';
let dashboardPeriod = 'month';
let dashboardDay = '';
let dashboardMonth = '';
let dashboardCustomStart = '';
let dashboardCustomEnd = '';
let vendorLocation = null;
let vendorLocationState = 'idle';
let vendorLocationWatch = null;
let customerSearchText = '';
let customerCategoryFilter = '';
let activeVoiceSearch = null;
let selectedPayVendorId = '';
let customerOrderTab = 'pending';
let editingProductId = null;
let cart = { items: {} };
try {
    const savedCart = JSON.parse(sessionStorage.getItem('vendora-cart-v2') || 'null');
    if (savedCart && savedCart.items) cart = savedCart;
} catch {
    // Ignore unreadable saved carts.
}
let dashboardDrilldown = null;
let editingCustomerId = null;
let activeGuidedTour = null;
let deferredInstallPrompt = null;
let selectedVendorOrdersDate = '';
let selectedBillStartDate = '';
let selectedBillEndDate = '';
let selectedBillVendorId = '';
let appInstalled = window.matchMedia('(display-mode: standalone)').matches
    || window.navigator.standalone === true;

window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferredInstallPrompt = event;
    const button = document.getElementById('installAppButton');
    if (button && !appInstalled) button.hidden = false;
});

window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    appInstalled = true;
    const status = document.getElementById('installStatus');
    const button = document.getElementById('installAppButton');
    if (status) status.textContent = 'Vendora is installed on this device.';
    if (button) button.hidden = true;
});

if ('serviceWorker' in navigator && import.meta.env.MODE !== 'development') {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js')
            .catch(error => console.error('Service worker registration failed:', error));
    });
}

const iconPaths = {
    overview: '<path d="m3 10 9-7 9 7"/><path d="M5 9v12h14V9"/><path d="M9 21v-7h6v7"/>',
    products: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5"/><path d="m3 16 9 5 9-5"/>',
    customers: '<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    purchases: '<path d="M3 3h2l2.4 12.4a2 2 0 0 0 2 1.6h8.8a2 2 0 0 0 2-1.6L22 8H6"/><circle cx="10" cy="21" r="1"/><circle cx="18" cy="21" r="1"/>',
    expenses: '<path d="M4 5h16v14H4z"/><path d="M8 9h8M8 13h5"/><path d="m16 16 2 2"/>',
    sales: '<path d="M4 20V4m0 16h16"/><path d="m7 14 4-4 4 4 6-7"/><path d="M16 7h5v5"/>',
    wallet: '<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 9h18"/><path d="M16 14h2"/>',
    paymentPaid: '<circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16 9"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    remove: '<path d="M3 6h18"/><path d="M8 6V4h8v2m3 0-1 14H6L5 6"/><path d="M10 11v5m4-5v5"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/>',
    bills: '<path d="M4 3h16v18l-3-2-3 2-4-2-3 2-3-2V3Z"/><path d="M8 8h8M8 12h8M8 16h4"/>',
    orders: '<path d="M4 4h16v16H4z"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    investment: '<path d="M3 3h2l2.4 12.4a2 2 0 0 0 2 1.6h8.8a2 2 0 0 0 2-1.6L22 8H6"/><circle cx="10" cy="21" r="1"/><circle cx="18" cy="21" r="1"/>',
    profit: '<path d="M3 17 9 11l4 4 8-9"/><path d="M15 6h6v6"/>',
    payments: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18"/><path d="M7 15h3"/>',
    unpaid: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    due: '<path d="M3 6h18v13H3z"/><path d="M3 10h18"/><path d="M7 15h3"/>',
    notifications: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    cart: '<path d="M3 3h2l2.4 12.4a2 2 0 0 0 2 1.6h8.8a2 2 0 0 0 2-1.6L22 8H6"/><circle cx="10" cy="21" r="1"/><circle cx="18" cy="21" r="1"/>',
    vendors: '<path d="M3 10h18"/><path d="M5 10v10h14V10"/><path d="m3 10 2-6h14l2 6"/><path d="M9 20v-5h6v5"/>',
    edit: '<path d="M21.2 6.8a2.8 2.8 0 0 0-4-4L3.8 16.2a2 2 0 0 0-.5.8l-1.3 4.4a.5.5 0 0 0 .6.6l4.4-1.3a2 2 0 0 0 .8-.5Z"/><path d="m15 5 4 4"/>',
    trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m19 6-1 14H6L5 6"/><path d="M10 11v5M14 11v5"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    mic: '<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/>',
    map: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11Z"/><circle cx="12" cy="10" r="2.5"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v12H4z"/><circle cx="12" cy="13" r="3.5"/>',
    orderPending: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    orderAccepted: '<circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16 9"/>',
    orderDelivered: '<path d="M3 12.5 8.5 18 21 5"/>',
    orderCancelled: '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6m0-6-6 6"/>',
    orderActive: '<circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16 9"/>',
    directory: '<path d="M3 10h18"/><path d="M5 10v10h14V10"/><path d="m3 10 2-6h14l2 6"/><path d="M9 20v-5h6v5"/>',
    requests: '<path d="M4 5h16v14H4z"/><path d="m7 9 5 3 5-3"/><path d="m9 15 2 2 4-4"/>',
    chevron: '<path d="m9 18 6-6-6-6"/>',
    workspace: '<path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/><path d="M9 21v-6h6v6"/><path d="M9 9h.01M15 9h.01"/>',
    team: '<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    account: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    settings: '<path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.7-1.4-2.4 1.4-1.1a8 8 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.7-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.7 1.4 2.4-1.4 1.1a8 8 0 0 1 0 2Z"/>',
    guide: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21V5.5Z"/><path d="M4 17a2.5 2.5 0 0 1 2.5-2.5H20"/><path d="M9 7h6"/>',
    install: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
    logout: '<path d="M10 17l5-5-5-5"/><path d="M15 12H3"/><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/>',
    moon: '<path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z"/>'
};

function iconSvg(name, className = '') {
    return `<svg class="${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[name] || ''}</svg>`;
}

function orderStatusMarkup(status) {
    const statusDetails = {
        pending: ['Pending', 'orderPending'],
        accepted: ['Accepted', 'orderAccepted'],
        completed: ['Delivered', 'orderDelivered'],
        cancelled: ['Cancelled', 'orderCancelled'],
        active: ['Active', 'orderActive']
    };
    const [label, icon] = statusDetails[status] || [status, 'orders'];
    return `<span class="order-status ${escapeHtml(status)}" role="status">${iconSvg(icon, 'order-status-icon')}<span>${escapeHtml(label)}</span></span>`;
}

function brandLockup() {
    return '<div class="brand"><img src="/icon.svg" alt=""><span class="brand-copy"><strong>Vendora</strong><small>Shop local. Sell smart.</small></span></div>';
}

function dateFieldMarkup(id, label, value = localDateString(new Date()), min = '', max = '') {
    return `<label>${label}
        <span class="date-input-wrap">
            <input id="${id}" type="date" value="${escapeHtml(value)}" ${min ? `min="${escapeHtml(min)}"` : ''} ${max ? `max="${escapeHtml(max)}"` : ''} required>
            <span class="date-input-icon">${iconSvg('calendar')}</span>
        </span>
    </label>`;
}

function escapeHtml(value = '') {
    return String(value).replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    })[character]);
}

// Plain-language messages for people who are not technical.
const friendlyMessages = [
    [/token has expired or is invalid|otp.*(expired|invalid)|invalid.*otp|verification.*(failed|invalid)/i,
        "That code isn't right or has expired. Please check it, or go back and ask for a new code."],
    [/only request this after (\d+) seconds?/i, null],
    [/rate limit|too many requests|over_sms_send_rate_limit|over_request_rate_limit/i,
        'Too many attempts. Please wait a few minutes and try again.'],
    [/signups? not allowed|user not found|user.*not.*registered/i,
        "We couldn't find an account for this number. Tap Create account first."],
    [/error sending (confirmation )?otp|error running hook|failed to send sms|sms.*(provider|failed)|hook.*(timeout|failed)/i,
        "We couldn't send the SMS code right now. Please try again in a minute."],
    [/failed to fetch|networkerror|load failed|network request failed|failed to send a request to the edge function/i,
        'No internet connection. Please check your network and try again.'],
    [/jwt expired|invalid refresh token|session (has )?expired|auth session missing|sign in again|sign in before/i,
        'Your session has ended. Please sign in again.'],
    [/orders must be placed at least one day in advance|daily orders must start at least one day in advance/i,
        'Orders can only be placed for tomorrow or a later date.'],
    [/not enough stock/i, "There isn't enough stock for one of the items. Please try a smaller quantity."],
    [/order item is unavailable/i, 'One of the items is no longer available from this business.'],
    [/choose one of your saved delivery locations/i, 'Please choose a delivery location.'],
    [/linked customer account is required/i, 'Please connect with this business before placing an order.'],
    [/belongs to a business account and cannot be used as a customer/i,
        "This number is registered as a vendor, so it can't be used as a customer."],
    [/registered as a customer and cannot create a business/i,
        "This number is registered as a customer, so it can't create a business."],
    [/already linked to this business/i, 'You are already connected to this business.'],
    [/has not configured razorpay|not enabled online payments/i,
        "This business hasn't turned on online payments yet. Please pay them directly."],
    [/only this business owner can configure payments|only a business owner/i,
        'Only the business owner can do this.'],
    [/duplicate key|already exists/i, 'That already exists.'],
    [/row-level security|permission denied|not authorized|forbidden/i,
        "You don't have permission to do that."]
];

// Text that is clearly meant for developers, not for the people using the app.
const technicalMessage = /violates|relation "|column .* (does not exist|of relation)|could not find the (table|function)|schema cache|syntax error|function public\.|null value in column|invalid input syntax|uuid|pgrst|postgres|sql|stack|undefined|\[object/i;

function readableError(error) {
    const message = error?.message?.trim() || error?.details?.trim() || '';
    if (message || error?.code) console.error('App error:', error);

    const waitMatch = message.match(/only request this after (\d+) seconds?/i);
    if (waitMatch) return `Please wait ${waitMatch[1]} seconds before asking for another code.`;

    for (const [pattern, friendly] of friendlyMessages) {
        if (friendly && pattern.test(message)) return friendly;
    }
    if (Number(error?.status) === 429) return 'Too many attempts. Please wait a few minutes and try again.';
    if (Number(error?.status) === 403 || error?.code === '42501') {
        return "You don't have permission to do that.";
    }

    if (technicalMessage.test(message) || !message) {
        // Business owners can fix a missing database update; customers cannot.
        if (currentRole === 'vendor' && /schema|column|function|relation|table/i.test(message)) {
            return `Your database needs an update. Run the latest supabase/schema.sql in the Supabase SQL Editor, then refresh the app. (${message.slice(0, 140)})`;
        }
        return 'Something went wrong on our side. Please try again in a moment.';
    }
    return message;
}

// supabase.functions.invoke hides the function's own message behind
// "Edge Function returned a non-2xx status code". Read the real reason from
// the response body so users see what went wrong.
async function edgeFunctionError(error, fallback) {
    const response = error?.context;
    let reason = '';
    if (response && typeof response.text === 'function') {
        try {
            const text = (await response.text()).trim();
            try {
                const body = JSON.parse(text);
                reason = String(body?.error?.message || body?.error || body?.message || body?.msg || '');
            } catch {
                reason = text.slice(0, 200);
            }
        } catch {
            // The body could not be read; use the generic message below.
        }
    }
    return readableError({
        message: reason || error?.message || fallback,
        status: response?.status
    });
}

function formatMoney(value) {
    return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 2
    }).format(Number(value) || 0);
}

let audioContext = null;

function playTing() {
    try {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return;
        audioContext = audioContext || new AudioContextClass();
        if (audioContext.state === 'suspended') audioContext.resume();
        const start = audioContext.currentTime;
        [[1318.5, 0], [1975.5, 0.11]].forEach(([frequency, delay]) => {
            const oscillator = audioContext.createOscillator();
            const gain = audioContext.createGain();
            oscillator.type = 'sine';
            oscillator.frequency.value = frequency;
            gain.gain.setValueAtTime(0.0001, start + delay);
            gain.gain.exponentialRampToValueAtTime(0.3, start + delay + 0.012);
            gain.gain.exponentialRampToValueAtTime(0.0001, start + delay + 1);
            oscillator.connect(gain).connect(audioContext.destination);
            oscillator.start(start + delay);
            oscillator.stop(start + delay + 1.05);
        });
    } catch {
        // Sound is a nice-to-have; ignore browsers that block it.
    }
}

// Customised pop-up. Resolves with the id of the button the user chose.
function showPopup({ title, message = '', type = 'success', actions = null, autoClose = 0, sound = null, art = '' }) {
    return new Promise(resolve => {
        const buttons = actions || [{ id: 'ok', label: 'OK', variant: 'primary' }];
        const icons = { success: 'orderDelivered', error: 'orderCancelled', warning: 'notifications', info: 'notifications' };
        const backdrop = document.createElement('div');
        backdrop.className = 'popup-backdrop';
        backdrop.innerHTML = `
            <div class="popup popup-${escapeHtml(type)}" role="alertdialog" aria-modal="true" aria-labelledby="popupTitle" aria-describedby="popupMessage">
                ${art
                    ? `<span class="popup-art" aria-hidden="true">${art}</span>`
                    : `<span class="popup-icon">${iconSvg(icons[type] || 'notifications')}</span>`}
                <h3 id="popupTitle">${escapeHtml(title)}</h3>
                <p id="popupMessage">${escapeHtml(message)}</p>
                <div class="popup-actions">
                    ${buttons.map(button => `<button type="button" class="${button.variant === 'secondary' ? 'secondary-button' : 'primary-button'}" data-popup-action="${escapeHtml(button.id)}">${escapeHtml(button.label)}</button>`).join('')}
                </div>
            </div>
        `;
        let timer = null;
        const finish = result => {
            clearTimeout(timer);
            document.removeEventListener('keydown', onKey);
            backdrop.remove();
            resolve(result);
        };
        const onKey = event => { if (event.key === 'Escape') finish(buttons[0].id); };
        document.addEventListener('keydown', onKey);
        backdrop.addEventListener('click', event => {
            const button = event.target.closest('[data-popup-action]');
            if (button) finish(button.dataset.popupAction);
            else if (event.target === backdrop) finish(buttons[0].id);
        });
        document.body.append(backdrop);
        backdrop.querySelector('button')?.focus();
        if ((sound ?? (type === 'success' || type === 'info'))) playTing();
        if (autoClose) timer = setTimeout(() => finish(buttons[0].id), autoClose);
    });
}

let lastPaymentPopupAt = 0;

// Shown once per payment, whether the Razorpay confirmation or the realtime
// notification arrives first.
function showPaymentSuccessPopup(title, message) {
    if (Date.now() - lastPaymentPopupAt < 15000) return;
    lastPaymentPopupAt = Date.now();
    showPopup({
        type: 'success',
        art: '🤝',
        title,
        message,
        autoClose: 7000
    });
}

function subscribeToNotifications() {
    if (notificationChannel) supabase.removeChannel(notificationChannel);
    if (!currentUser) return;

    notificationChannel = supabase.channel(`user-notifications-${currentUser.id}`)
        .on('postgres_changes', {
            event: 'INSERT',
            schema: 'public',
            table: 'notifications',
            filter: `recipient_user_id=eq.${currentUser.id}`
        }, payload => {
            unreadNotificationCount += 1;
            if (payload?.new?.type === 'customer_order_created' && currentRole === 'vendor' && selectedSection === 'orders') {
                const scrollY = window.scrollY;
                renderDailyOrders().then(() => window.scrollTo(0, scrollY));
            }
            if (['bill_paid', 'customer_bill_paid'].includes(payload?.new?.type)) {
                showPaymentSuccessPopup(
                    payload.new.type === 'bill_paid' ? 'Payment made successfully!' : 'Payment received!',
                    payload.new.body || ''
                );
            } else if (payload?.new?.title) {
                showPopup({
                    type: 'info',
                    title: payload.new.title,
                    message: payload.new.body || '',
                    autoClose: 7000
                });
            }
            document.querySelectorAll('[data-section="notifications"] .notification-count')
                .forEach(badge => {
                    badge.textContent = String(unreadNotificationCount);
                    badge.hidden = false;
                });
            if (selectedSection === 'notifications') renderNotifications();
        })
        .subscribe(status => {
            if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
                console.error('Notification subscription failed:', status);
            }
        });
}

function stopNotificationSubscription() {
    stopVendorLocationTracking();
    vendorLocation = null;
    vendorLocationState = 'idle';
    if (notificationChannel) supabase.removeChannel(notificationChannel);
    notificationChannel = null;
    unreadNotificationCount = 0;
}

async function loadOutstandingSales(vendorId) {
    const pageSize = 1000;
    const sales = [];

    for (let offset = 0; ; offset += pageSize) {
        const { data, error } = await supabase.from('sales')
            .select('customer_id, total_amount, paid_amount, customers(name)')
            .eq('vendor_id', vendorId)
            .neq('payment_status', 'paid')
            .order('sale_date', { ascending: false })
            .range(offset, offset + pageSize - 1);
        if (error) return { data: null, error };

        const page = data || [];
        sales.push(...page);
        if (page.length < pageSize) return { data: sales, error: null };
    }
}

function summarizeOutstandingCustomers(sales) {
    const customers = new Map();
    for (const sale of sales) {
        const balance = Math.max(0, Number(sale.total_amount) - Number(sale.paid_amount));
        if (!balance) continue;

        const customer = customers.get(sale.customer_id) || {
            id: sale.customer_id,
            name: sale.customers?.name || 'Customer',
            balance: 0,
            billCount: 0
        };
        customer.balance += balance;
        customer.billCount += 1;
        customers.set(sale.customer_id, customer);
    }
    return [...customers.values()].sort((first, second) => second.balance - first.balance);
}

function salePaymentStatus(sale) {
    if (sale.payment_status === 'paid') return { label: 'Payment made', className: 'paid', icon: 'paymentPaid' };
    if (sale.payment_status === 'partial' || Number(sale.paid_amount) > 0) {
        return { label: 'Partially paid', className: 'partial', icon: 'payments' };
    }
    return { label: 'Payment not yet made', className: 'unpaid', icon: 'unpaid' };
}

function e164Phone(value) {
    const digits = String(value || '').replace(/\D/g, '');
    return digits ? `+${digits}` : '';
}

function vapidApplicationKey(value) {
    const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    return Uint8Array.from(atob(padded), character => character.charCodeAt(0));
}

function localDateString(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function dateRange(period) {
    const today = localDateString(new Date());
    if (period === 'day') {
        const day = dashboardDay || today;
        return { start: day, end: day };
    }
    if (period === 'month' && dashboardMonth) {
        const [year, month] = dashboardMonth.split('-').map(Number);
        return {
            start: localDateString(new Date(year, month - 1, 1)),
            end: localDateString(new Date(year, month, 0))
        };
    }
    if (period === 'custom') {
        const start = dashboardCustomStart || today;
        const end = dashboardCustomEnd || today;
        return start <= end ? { start, end } : { start: end, end: start };
    }
    const end = new Date();
    const start = new Date(end);
    if (period === 'week') {
        const daysSinceMonday = (end.getDay() + 6) % 7;
        start.setDate(end.getDate() - daysSinceMonday);
    } else {
        start.setDate(1);
    }
    return { start: localDateString(start), end: localDateString(end) };
}

function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('business-tracker-theme', theme);
}

applyTheme(
    localStorage.getItem('business-tracker-theme')
    || localStorage.getItem('vendor-manager-theme')
    || 'light'
);

function showMessage(message, type = 'success') {
    const element = document.getElementById('message');

    if (!element) {
        alert(message);
        return;
    }

    element.textContent = message;
    element.className = `message ${type}`;
    element.hidden = false;
}

// Full-screen loading screen with the logo, shown while a slow step runs.
function showBusy(text = 'Please wait…') {
    let overlay = document.getElementById('busyOverlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'busyOverlay';
        overlay.className = 'busy-overlay';
        overlay.setAttribute('role', 'status');
        overlay.setAttribute('aria-live', 'polite');
        overlay.innerHTML = `
            <div class="busy-card">
                <div class="busy-logo"><img src="/icon.svg" alt=""><span class="busy-ring" aria-hidden="true"></span></div>
                <strong class="busy-text"></strong>
                <div class="startup-loading-bar" aria-hidden="true"><span></span></div>
            </div>`;
        document.body.append(overlay);
    }
    overlay.querySelector('.busy-text').textContent = text;
}

function hideBusy() {
    document.getElementById('busyOverlay')?.remove();
}

function renderAuth(message = '') {
    app.innerHTML = `
        <div class="auth-wrapper">
            <div class="auth-card">
                ${brandLockup()}
                <div class="tabs audience-tabs" role="group" aria-label="Account type">
                    <button id="audienceCustomer" type="button" class="tab">I'm a customer</button>
                    <button id="audienceVendor" type="button" class="tab">I'm a vendor</button>
                </div>
                <h1 id="authHeading"></h1>
                <p id="authSubheading" class="muted"></p>

                <div class="tabs">
                    <button id="loginTab" class="tab active">Login</button>
                    <button id="signupTab" class="tab">Create account</button>
                </div>

                <form id="phoneForm">
                    <p id="accountTypeField" class="form-hint" hidden></p>
                    <label for="phone">Mobile number</label>
                    <div class="phone-field">
                        <span class="phone-prefix" aria-hidden="true">🇮🇳 +91</span>
                        <input
                            id="phone"
                            type="tel"
                            inputmode="numeric"
                            placeholder="98765 43210"
                            autocomplete="tel-national"
                            maxlength="14"
                            aria-label="10-digit mobile number"
                            required
                        >
                    </div>
                    <button class="primary-button" type="submit">
                        Send OTP
                    </button>
                </form>

                <form id="otpForm" hidden>
                    <label>Enter OTP</label>
                    <input
                        id="otp"
                        type="text"
                        inputmode="numeric"
                        maxlength="6"
                        placeholder="6-digit OTP"
                        required
                    >
                    <button class="primary-button" type="submit">
                        Verify and continue
                    </button>
                    <button id="changePhone" class="text-button" type="button">
                        Change mobile number
                    </button>
                </form>

                <div id="message" class="message ${message ? 'error' : ''}" ${message ? '' : 'hidden'}>${escapeHtml(message)}</div>
            </div>
        </div>
    `;

    let authMode = 'login';

    const loginTab = document.getElementById('loginTab');
    const signupTab = document.getElementById('signupTab');
    const phoneForm = document.getElementById('phoneForm');
    const otpForm = document.getElementById('otpForm');
    const copy = {
        customer: {
            heading: 'Fresh orders, delivered tomorrow.',
            sub: 'Pick your local vendor, add products to your cart and order in a few taps. Pay your bills in one place.',
            note: 'You are creating a customer account. A number is either a customer or a vendor, never both.'
        },
        business: {
            heading: 'Run your business with clarity.',
            sub: 'Stock, sales, customers and expenses in one mobile-friendly workspace.',
            note: 'You are creating a vendor account. A number is either a vendor or a customer, never both.'
        }
    };
    const applyAudience = () => {
        const text = copy[accountType] || copy.customer;
        document.getElementById('authHeading').textContent = text.heading;
        document.getElementById('authSubheading').textContent = text.sub;
        document.getElementById('accountTypeField').textContent = text.note;
        document.getElementById('audienceCustomer').classList.toggle('active', accountType === 'customer');
        document.getElementById('audienceVendor').classList.toggle('active', accountType === 'business');
    };
    document.getElementById('audienceCustomer').addEventListener('click', () => {
        accountType = 'customer';
        applyAudience();
    });
    document.getElementById('audienceVendor').addEventListener('click', () => {
        accountType = 'business';
        applyAudience();
    });
    applyAudience();

    const accountTypeField = document.getElementById('accountTypeField');

    loginTab.addEventListener('click', () => {
        authMode = 'login';
        accountTypeField.hidden = true;
        loginTab.classList.add('active');
        signupTab.classList.remove('active');
    });

    signupTab.addEventListener('click', () => {
        authMode = 'signup';
        accountTypeField.hidden = false;
        signupTab.classList.add('active');
        loginTab.classList.remove('active');
    });

    phoneForm.addEventListener('submit', async event => {
        event.preventDefault();

        // +91 is fixed, so only the 10-digit number is typed. A pasted number
        // that already has +91, 91 or a leading 0 is cleaned up.
        let digits = document.getElementById('phone').value.replace(/\D/g, '');
        if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
        else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
        if (!/^[6-9]\d{9}$/.test(digits)) {
            showMessage('Enter a valid 10-digit mobile number.', 'error');
            return;
        }
        const phone = `+91${digits}`;

        pendingPhone = phone;
        pendingAccountType = authMode === 'signup' ? accountType : '';

        const button = phoneForm.querySelector('button[type="submit"]');
        button.disabled = true;
        button.textContent = 'Sending OTP...';

        const { error } = await supabase.auth.signInWithOtp({
            phone,
            options: {
                shouldCreateUser: authMode === 'signup',
                ...(authMode === 'signup' ? { data: { account_type: pendingAccountType } } : {})
            }
        });

        button.disabled = false;
        button.textContent = 'Send OTP';

        if (error) {
            showMessage(readableError(error), 'error');
            return;
        }

        phoneForm.hidden = true;
        otpForm.hidden = false;
        showMessage(`We've sent a 6-digit code to +91 ${phone.slice(3, 8)} ${phone.slice(8)}. Enter it below.`);
    });

    otpForm.addEventListener('submit', async event => {
        event.preventDefault();

        const token = document.getElementById('otp').value.replace(/\D/g, '');
        if (token.length !== 6) {
            showMessage('Enter the 6-digit code from your SMS.', 'error');
            return;
        }

        const button = otpForm.querySelector('button[type="submit"]');
        button.disabled = true;
        button.textContent = 'Verifying...';
        showBusy('Verifying your code…');

        try {
            const { error } = await supabase.auth.verifyOtp({
                phone: pendingPhone,
                token,
                type: 'sms'
            });

            if (error) {
                showMessage(readableError(error), 'error');
                return;
            }

            showBusy('Signing you in…');
            await loadApplication(pendingAccountType);
        } finally {
            hideBusy();
            if (button.isConnected) {
                button.disabled = false;
                button.textContent = 'Verify and continue';
            }
        }
    });

    document.getElementById('changePhone').addEventListener('click', () => {
        otpForm.hidden = true;
        phoneForm.hidden = false;
    });
}

async function loadApplication(
    continueAs = localStorage.getItem('business-tracker-active-role') || 'business',
    preferredBusinessId = null
) {
    const { data: { user }, error } = await supabase.auth.getUser();

    if (!user) {
        stopNotificationSubscription();
        currentUser = null;
        currentVendor = null;
        currentBusinessRole = null;
        businessMemberships = [];
        currentCustomerRecords = [];
        renderAuth(error?.name === 'AuthSessionMissingError' ? '' : error?.message || '');
        return;
    }

    if (error) {
        renderAuth(readableError(error));
        return;
    }

    currentUser = user;
    subscribeToNotifications();

    const { error: invitationError } = await supabase.rpc('accept_business_invitations');
    if (invitationError) {
        app.innerHTML = `<div class="center-card">
            <h2>Unable to check business invitations</h2>
            <p>${escapeHtml(readableError(invitationError))}</p>
        </div>`;
        return;
    }

    const { data: memberships, error: membershipError } = await supabase
        .from('business_members')
        .select('vendor_id, role, vendors(id, owner_name, business_name, business_description, phone, address, upi_id, bank_account_name, bank_account_number, bank_ifsc, razorpay_enabled, created_at)')
        .eq('user_id', user.id);

    if (membershipError) {
        app.innerHTML = `<div class="center-card">
            <h2>Unable to load your businesses</h2>
            <p>${escapeHtml(readableError(membershipError))}</p>
            <button id="retry" class="primary-button">Retry</button>
        </div>`;

        document.getElementById('retry').addEventListener('click', () => loadApplication(continueAs));
        return;
    }

    businessMemberships = (memberships || [])
        .filter(membership => membership.vendors)
        .map(membership => ({
            business: membership.vendors,
            role: membership.role
        }));

    const { error: claimError } = await supabase.rpc('claim_customer_records');
    if (claimError) {
        app.innerHTML = `<div class="center-card">
            <h2>Database update required</h2>
            <p>${escapeHtml(readableError(claimError))}</p>
            <p>Run the latest <code>supabase/schema.sql</code> in your Supabase SQL Editor, then retry.</p>
            <button id="retry" class="primary-button">Retry</button>
        </div>`;
        document.getElementById('retry').addEventListener('click', () => loadApplication(continueAs));
        return;
    }

    const { data: customerRecords, error: customerError } = await supabase
        .from('customers')
        .select('id, name, phone, vendor_id, vendors(id, business_name, business_description, phone, upi_id, bank_account_name, bank_account_number, bank_ifsc, razorpay_enabled)')
        .eq('auth_user_id', user.id);

    if (customerError) {
        app.innerHTML = `<div class="center-card">
            <h2>Unable to load customer bills</h2>
            <p>${escapeHtml(readableError(customerError))}</p>
        </div>`;
        return;
    }

    currentCustomerRecords = customerRecords || [];

    const { count: unreadCount, error: notificationCountError } = await supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .is('read_at', null);
    if (notificationCountError) {
        app.innerHTML = `<div class="center-card">
            <h2>Unable to load notifications</h2>
            <p>${escapeHtml(readableError(notificationCountError))}</p>
        </div>`;
        return;
    }
    unreadNotificationCount = unreadCount || 0;

    // A number is either a vendor or a customer. Existing links decide first;
    // brand-new accounts follow the type chosen at sign-up.
    const savedType = user.user_metadata?.account_type;
    const role = businessMemberships.length
        ? 'business'
        : currentCustomerRecords.length
            ? 'customer'
            : savedType || 'customer';

    if (role === 'customer') {
        currentRole = 'customer';
        currentVendor = null;
        currentBusinessRole = null;
        businessMemberships = [];
        localStorage.setItem('business-tracker-active-role', 'customer');
        selectedSection = 'products';
        await renderDashboard();
        return;
    }
    currentCustomerRecords = [];

    if (businessMemberships.length) {
        const preferredId = preferredBusinessId
            || localStorage.getItem('business-tracker-active-business');
        const selectedMembership = businessMemberships.find(
            membership => membership.business.id === preferredId
        ) || businessMemberships[0];
        currentRole = 'vendor';
        currentVendor = selectedMembership.business;
        currentBusinessRole = selectedMembership.role;
        localStorage.setItem('business-tracker-active-business', currentVendor.id);
        localStorage.setItem('business-tracker-active-role', 'vendor');
        selectedSection = 'overview';
        startVendorLocationTracking();
        await renderDashboard();
        return;
    }

    currentRole = 'vendor';
    localStorage.setItem('business-tracker-active-role', 'vendor');
    currentBusinessRole = null;
    currentCustomerRecords = [];
    renderVendorRegistration();
}

function renderVendorRegistration() {
    app.innerHTML = `
        <div class="auth-wrapper">
            <form id="vendorForm" class="auth-card">
                ${brandLockup()}
                <h1>Set up your business</h1>
                <p class="muted">Tell us a little about your business.</p>

                <label>Owner name</label>
                <input id="ownerName" required placeholder="Your name">

                <label>Business name</label>
                <input id="businessName" required placeholder="Your enterprise name">

                <label>Business address</label>
                <textarea id="address" placeholder="Business address"></textarea>

                <label>Business description</label>
                <textarea id="businessDescription" placeholder="What does your business offer?"></textarea>

                <label>UPI ID (optional)</label>
                <input id="upiId" placeholder="business@upi">

                <button class="primary-button" type="submit">
                    Create business profile
                </button>

                <div id="message" class="message" hidden></div>
            </form>
        </div>
    `;

    document.getElementById('vendorForm').addEventListener('submit', async event => {
        event.preventDefault();

        const { data: businessId, error } = await supabase.rpc('create_business', {
            p_owner_name: document.getElementById('ownerName').value.trim(),
            p_business_name: document.getElementById('businessName').value.trim(),
            p_phone: e164Phone(currentUser.phone),
            p_address: document.getElementById('address').value.trim() || null,
            p_upi_id: document.getElementById('upiId').value.trim() || null,
            p_business_description: document.getElementById('businessDescription').value.trim() || null
        });

        if (error || !businessId) {
            showMessage(error ? readableError(error) : 'The business could not be created.', 'error');
            return;
        }

        await loadApplication('business', businessId);
    });
}

function renderLayout(content) {
    const navigation = currentRole === 'customer'
        ? [['products', 'Products', 'Shop'], ['cart', 'Cart', 'Cart'], ['orders', 'Orders', 'Orders'], ['payments', 'Payment', 'Payment'], ['notifications', 'Notifications', 'Alerts']]
        : currentBusinessRole === 'operations'
            ? [
                ['overview', 'Today', 'Home'],
                ['products', 'Stock', 'Stock'],
                ['orders', 'Daily orders', 'Orders'],
                ['sales', 'Add sale', 'Sales'],
                ['notifications', 'Notifications', 'Alerts']
            ]
            : [
            ['overview', 'Overview', 'Home'],
            ['products', 'Products', 'Stock'],
            ['customers', 'Customers', 'Customers'],
            ['purchases', 'Stock purchases', 'Buy'],
            ['orders', 'Daily orders', 'Orders'],
            ['requests', 'Customer requests', 'Requests'],
            ['sales', 'Sales', 'Sales'],
            ['expenses', 'Expenses', 'Expenses'],
            ['notifications', 'Notifications', 'Alerts']
        ];
    const mobilePrimarySections = currentRole === 'customer'
        ? ['products', 'cart', 'orders', 'payments', 'notifications']
        : currentBusinessRole === 'operations'
            ? ['products', 'orders', 'overview', 'sales', 'notifications']
            : ['products', 'customers', 'overview', 'purchases', 'orders'];
    const overflowNavigation = navigation.filter(([section]) => !mobilePrimarySections.includes(section));
    const heading = currentRole === 'customer'
        ? 'Vendora'
        : currentVendor.business_name;
    const businessSwitcher = currentRole === 'vendor' && businessMemberships.length > 1
        ? `<label class="business-switcher">
            <span>Business</span>
            <select id="businessSwitcher" aria-label="Switch business">
                ${businessMemberships.map(membership => `
                    <option value="${membership.business.id}" ${membership.business.id === currentVendor.id ? 'selected' : ''}>
                        ${escapeHtml(membership.business.business_name)}
                    </option>
                `).join('')}
            </select>
        </label>`
        : '';

    app.innerHTML = `
        <div class="layout" data-role="${currentRole}" data-access="${currentBusinessRole || currentRole}">
            <aside class="sidebar">
                ${brandLockup()}

                <nav>
                    ${navigation.map(([section, title, shortTitle]) => `
                        <button data-section="${section}" data-mobile-primary="${mobilePrimarySections.includes(section)}" aria-label="${title}" title="${title}">
                            ${iconSvg(section, 'nav-icon')}
                            <span class="nav-label"><span class="nav-label-full">${title}</span><span class="nav-label-short">${shortTitle}</span></span>
                            ${section === 'notifications' ? `<span class="notification-count" ${unreadNotificationCount ? '' : 'hidden'}>${unreadNotificationCount}</span>` : ''}
                            ${section === 'cart' ? `<span class="notification-count cart-count" ${cartCount() ? '' : 'hidden'}>${cartCount()}</span>` : ''}
                        </button>
                    `).join('')}
                </nav>

            </aside>

            <main class="main-content">
                <header class="topbar">
                    <div class="topbar-mobile-brand">
                        ${brandLockup()}
                        <span class="mobile-business-name">${escapeHtml(heading)}</span>
                    </div>
                    <div class="topbar-heading">
                        <h2>${escapeHtml(heading)}</h2>
                        <p class="muted">${currentRole === 'customer' ? 'Shop from your businesses' : 'Shop local. Sell smart.'}</p>
                    </div>
                    <div class="topbar-actions">
                        ${businessSwitcher}
                        <div class="mobile-top-actions">
                            ${overflowNavigation.length ? `
                                <div class="mobile-menu-container">
                                    <button id="mobileMenuButton" class="icon-button mobile-menu-button" type="button" aria-label="More sections" aria-expanded="false" aria-controls="mobileNavMenu">
                                        ${iconSvg('menu')}
                                    </button>
                                    <div id="mobileNavMenu" class="mobile-nav-menu" aria-label="More sections" hidden>
                                        <strong>More</strong>
                                        ${overflowNavigation.map(([section, title]) => `
                                            <button type="button" data-section="${section}">
                                                ${iconSvg(section, 'nav-icon')}
                                                <span>${title}</span>
                                                ${section === 'notifications' ? `<span class="notification-count" ${unreadNotificationCount ? '' : 'hidden'}>${unreadNotificationCount}</span>` : ''}
                                            </button>
                                        `).join('')}
                                    </div>
                                </div>
                            ` : ''}
                            <button id="profileButton" class="icon-button profile-button" type="button" aria-label="Profile" title="Profile">
                                <span class="profile-avatar">
                                    <svg viewBox="0 0 24 24" aria-hidden="true">
                                        <circle cx="12" cy="8" r="4"></circle>
                                        <path d="M4 21a8 8 0 0 1 16 0"></path>
                                    </svg>
                                </span>
                            </button>
                        </div>
                    </div>
                </header>

                <section id="content">${content}</section>
            </main>
        </div>
    `;

    document.querySelectorAll('[data-section]').forEach(button => {
        button.classList.toggle(
            'selected',
            button.dataset.section === (selectedSection === 'profit' ? 'overview' : selectedSection)
        );

        button.addEventListener('click', () => {
            selectedSection = button.dataset.section;
            dashboardDrilldown = null;
            renderDashboard();
        });
    });

    const mobileMenuButton = document.getElementById('mobileMenuButton');
    const mobileNavMenu = document.getElementById('mobileNavMenu');
    if (mobileMenuButton && mobileNavMenu) {
        mobileMenuButton.addEventListener('click', () => {
            mobileNavMenu.hidden = !mobileNavMenu.hidden;
            mobileMenuButton.setAttribute('aria-expanded', String(!mobileNavMenu.hidden));
        });
    }

    document.getElementById('profileButton').addEventListener('click', () => {
        selectedProfilePage = 'home';
        renderProfile();
    });
    const switcher = document.getElementById('businessSwitcher');
    if (switcher) {
        switcher.addEventListener('change', () => {
            switchBusiness(switcher.value);
        });
    }
}

async function switchBusiness(businessId) {
    const membership = businessMemberships.find(item => item.business.id === businessId);
    if (!membership) {
        const content = document.getElementById('content');
        if (content) {
            content.innerHTML = '<p class="error-text">That business is no longer available to your account. Refresh and try again.</p>';
        }
        return;
    }

    currentVendor = membership.business;
    currentBusinessRole = membership.role;
    localStorage.setItem('business-tracker-active-business', currentVendor.id);
    selectedSection = 'overview';
    dashboardDrilldown = null;

    const heading = document.querySelector('.topbar h2');
    if (heading) heading.textContent = currentVendor.business_name;
    const content = document.getElementById('content');
    if (content) {
        content.innerHTML = `<div class="panel workspace-loading" role="status">
            <span class="workspace-spinner" aria-hidden="true"></span>
            <span>Switching to ${escapeHtml(currentVendor.business_name)}…</span>
        </div>`;
    }

    await renderDashboard();
}

async function renderDashboard() {
    if (currentRole === 'customer') {
        if (selectedSection === 'products') {
            await renderCustomerProducts();
        } else if (selectedSection === 'cart') {
            await renderCustomerCart();
        } else if (selectedSection === 'orders') {
            await renderCustomerOrders();
        } else if (selectedSection === 'payments') {
            await renderCustomerPayments();
        } else if (selectedSection === 'notifications') {
            await renderNotifications();
        } else {
            selectedSection = 'products';
            await renderCustomerProducts();
        }
        return;
    }

    if (selectedSection === 'products') {
        await renderProducts();
        return;
    }

    if (selectedSection === 'customers') {
        await renderCustomers();
        return;
    }
    if (selectedSection === 'purchases') {
        await renderPurchases();
        return;
    }
    if (selectedSection === 'orders') {
        await renderDailyOrders();
        return;
    }
    if (selectedSection === 'requests') {
        await renderCustomerRequests();
        return;
    }
    if (selectedSection === 'notifications') {
        await renderNotifications();
        return;
    }
    if (selectedSection === 'sales') {
        await renderSales();
        return;
    }
    if (selectedSection === 'expenses') {
        await renderExpenses();
        return;
    }
    if (selectedSection === 'profit' && currentBusinessRole !== 'operations') {
        await renderProfitBreakdown();
        return;
    }

    if (currentBusinessRole === 'operations') {
        await renderOperationsDashboard();
        return;
    }

    const range = dateRange(dashboardPeriod);
    const [productsResult, customersResult, purchasesResult, salesResult, expensesResult, outstandingSalesResult] = await Promise.all([
        supabase.from('products').select('id', { count: 'exact', head: true }).eq('vendor_id', currentVendor.id).eq('is_active', true),
        supabase.from('customers').select('id', { count: 'exact', head: true }).eq('vendor_id', currentVendor.id),
        supabase.from('purchases').select('total_amount, purchase_date')
            .eq('vendor_id', currentVendor.id).gte('purchase_date', range.start).lte('purchase_date', range.end),
        supabase.from('sales').select('id, total_amount, paid_amount, sale_date')
            .eq('vendor_id', currentVendor.id).gte('sale_date', range.start).lte('sale_date', range.end),
        supabase.from('expenses').select('id, amount, expense_date')
            .eq('vendor_id', currentVendor.id).gte('expense_date', range.start).lte('expense_date', range.end),
        loadOutstandingSales(currentVendor.id)
    ]);

    const failedResult = [productsResult, customersResult, purchasesResult, salesResult, expensesResult, outstandingSalesResult]
        .find(result => result.error);
    if (failedResult) {
        renderLayout(`<p class="error-text">${escapeHtml(readableError(failedResult.error))}</p>`);
        return;
    }

    const sales = salesResult.data || [];
    let profit = 0;
    if (sales.length) {
        const { data, error } = await supabase.rpc('get_realized_profit', {
            p_vendor_id: currentVendor.id,
            p_sale_ids: sales.map(sale => sale.id)
        });
        if (error) {
            renderLayout(`<p class="error-text">${escapeHtml(readableError(error))}</p>`);
            return;
        }
        profit = Number(data) || 0;
    }

    const investment = (purchasesResult.data || []).reduce(
        (total, purchase) => total + Number(purchase.total_amount), 0
    );
    const expenses = (expensesResult.data || []).reduce(
        (total, expense) => total + Number(expense.amount), 0
    );
    const netProfit = profit - expenses;
    const collected = sales.reduce(
        (total, sale) => total + Number(sale.paid_amount), 0
    );
    const revenue = sales.reduce(
        (total, sale) => total + Number(sale.total_amount), 0
    );
    const unpaidSales = sales.filter(sale => Number(sale.total_amount) > Number(sale.paid_amount));
    const unpaid = sales.reduce(
        (total, sale) => total + Math.max(0, Number(sale.total_amount) - Number(sale.paid_amount)), 0
    );
    const outstandingCustomers = summarizeOutstandingCustomers(outstandingSalesResult.data || []);
    const totalOutstandingBalance = outstandingCustomers.reduce(
        (total, customer) => total + customer.balance, 0
    );
    const chartMetrics = [
        { label: 'Sales', value: revenue, className: 'sales' },
        { label: 'Stock purchases', value: investment, className: 'investment' },
        { label: 'Operating expenses', value: expenses, className: 'expenses' },
        { label: 'Net profit', value: netProfit, className: 'profit' }
    ];
    const chartScale = Math.max(1, ...chartMetrics.map(metric => Math.abs(metric.value)));
    const periodLabel = dashboardPeriod === 'day'
        ? (range.start === localDateString(new Date()) ? 'Today' : range.start)
        : dashboardPeriod === 'week'
            ? 'This week'
            : dashboardPeriod === 'month'
                ? new Date(`${range.start}T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
                : `${range.start} to ${range.end}`;

    renderLayout(`
        <div class="section-heading dashboard-heading">
            <div>
                <h1>Dashboard</h1>
                <p class="muted">${range.start} to ${range.end}</p>
            </div>
            <div class="period-controls">
                <label class="period-filter">
                    Period
                    <select id="dashboardPeriod">
                        <option value="day" ${dashboardPeriod === 'day' ? 'selected' : ''}>Day</option>
                        <option value="week" ${dashboardPeriod === 'week' ? 'selected' : ''}>This week</option>
                        <option value="month" ${dashboardPeriod === 'month' ? 'selected' : ''}>Month</option>
                        <option value="custom" ${dashboardPeriod === 'custom' ? 'selected' : ''}>Custom range</option>
                    </select>
                </label>
                ${dashboardPeriod === 'day' ? `<label class="period-filter">Date
                    <span class="date-input-wrap">
                        <input id="dashboardDay" type="date" value="${escapeHtml(range.start)}" max="${escapeHtml(localDateString(new Date()))}">
                        <span class="date-input-icon">${iconSvg('calendar')}</span>
                    </span>
                </label>` : ''}
                ${dashboardPeriod === 'month' ? `<div class="period-filter month-picker" role="group" aria-label="Month">
                    <span>Month</span>
                    <div class="month-picker-selects">
                        <select id="dashboardMonthName" aria-label="Month name">
                            ${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
                                .map((name, index) => `<option value="${String(index + 1).padStart(2, '0')}" ${Number(range.start.slice(5, 7)) === index + 1 ? 'selected' : ''}>${name}</option>`).join('')}
                        </select>
                        <select id="dashboardMonthYear" aria-label="Year">
                            ${(() => {
                                const currentYear = new Date().getFullYear();
                                const selectedYear = Number(range.start.slice(0, 4));
                                const years = new Set([selectedYear]);
                                for (let year = currentYear; year >= currentYear - 4; year -= 1) years.add(year);
                                return [...years].sort((first, second) => second - first)
                                    .map(year => `<option value="${year}" ${year === selectedYear ? 'selected' : ''}>${year}</option>`).join('');
                            })()}
                        </select>
                    </div>
                </div>` : ''}
                ${dashboardPeriod === 'custom' ? `
                    <label class="period-filter">From
                        <span class="date-input-wrap">
                            <input id="dashboardCustomStart" type="date" value="${escapeHtml(range.start)}">
                            <span class="date-input-icon">${iconSvg('calendar')}</span>
                        </span>
                    </label>
                    <label class="period-filter">To
                        <span class="date-input-wrap">
                            <input id="dashboardCustomEnd" type="date" value="${escapeHtml(range.end)}">
                            <span class="date-input-icon">${iconSvg('calendar')}</span>
                        </span>
                    </label>
                ` : ''}
            </div>
        </div>
        <p class="muted">${currentBusinessRole === 'manager'
            ? `Business Manager · ${escapeHtml(e164Phone(currentUser.phone) || 'verified account')}`
            : `Welcome, ${escapeHtml(currentVendor.owner_name)}.`}</p>

        ${outstandingCustomers.length ? `
            <section class="payment-reminder" role="status">
                <span class="payment-reminder-icon">${iconSvg('notifications')}</span>
                <div class="payment-reminder-copy">
                    <strong>Payment follow-up</strong>
                    <p>${outstandingCustomers.length} ${outstandingCustomers.length === 1 ? 'customer has' : 'customers have'} unpaid bills totaling ${formatMoney(totalOutstandingBalance)}.</p>
                </div>
                <button class="secondary-button" type="button" data-dashboard-target="sales" data-dashboard-filter="unpaid" data-dashboard-all-time="true">Review payments</button>
            </section>
        ` : ''}

        <div class="stats dashboard-stats">
            <button type="button" class="stat-card dashboard-stat-card" data-dashboard-target="products" aria-label="Open products">
                <div class="stat-label">${iconSvg('products')}<span>Products</span></div>
                <strong>${productsResult.count ?? 0}</strong>
            </button>
            <button type="button" class="stat-card dashboard-stat-card" data-dashboard-target="customers" aria-label="Open customers">
                <div class="stat-label">${iconSvg('customers')}<span>Customers</span></div>
                <strong>${customersResult.count ?? 0}</strong>
            </button>
            <button type="button" class="stat-card dashboard-stat-card" data-dashboard-target="purchases" aria-label="Open stock purchases">
                <div class="stat-label">${iconSvg('investment')}<span>Stock investment</span></div>
                <strong>${formatMoney(investment)}</strong>
            </button>
            <button type="button" class="stat-card dashboard-stat-card" data-dashboard-target="sales" aria-label="Open sales">
                <div class="stat-label">${iconSvg('profit')}<span>Realized product profit</span></div>
                <strong>${formatMoney(profit)}</strong>
            </button>
            <button type="button" class="stat-card dashboard-stat-card" data-dashboard-target="sales" data-dashboard-filter="payments" aria-label="Open sales with payments">
                <div class="stat-label">${iconSvg('payments')}<span>Payments received</span></div>
                <strong>${formatMoney(collected)}</strong>
            </button>
            <button type="button" class="stat-card dashboard-stat-card" data-dashboard-target="sales" data-dashboard-filter="unpaid" aria-label="Open unpaid sales">
                <div class="stat-label">${iconSvg('unpaid')}<span>Unpaid bills</span></div>
                <strong>${unpaidSales.length}</strong>
            </button>
            <button type="button" class="stat-card dashboard-stat-card" data-dashboard-target="sales" data-dashboard-filter="unpaid" aria-label="Open sales with outstanding balance">
                <div class="stat-label">${iconSvg('due')}<span>Customer balance due</span></div>
                <strong>${formatMoney(unpaid)}</strong>
            </button>
            <button type="button" class="stat-card dashboard-stat-card" data-dashboard-target="expenses" aria-label="Open business expenses">
                <div class="stat-label">${iconSvg('expenses')}<span>Business expenses</span></div>
                <strong>${formatMoney(expenses)}</strong>
            </button>
            <button type="button" class="stat-card dashboard-stat-card" data-dashboard-target="profit" aria-label="See the profit of each order and the expenses">
                <div class="stat-label">${iconSvg('profit')}<span>Net profit after expenses</span></div>
                <strong>${formatMoney(netProfit)}</strong>
            </button>
        </div>

        <section class="panel finance-chart" aria-labelledby="financeChartTitle">
            <div class="records-heading">
                <div>
                    <h3 id="financeChartTitle">Period financial overview</h3>
                    <p class="muted">Sales, stock investment, expenses and net profit.</p>
                </div>
                <span class="chart-period">${periodLabel}</span>
            </div>
            <div class="chart-bars">
                ${chartMetrics.map(metric => {
                    const width = Math.max(0, Math.round(Math.abs(metric.value) / chartScale * 100));
                    return `
                        <div class="chart-row">
                            <div class="chart-label">
                                <span>${metric.label}</span>
                                <strong>${formatMoney(metric.value)}</strong>
                            </div>
                            <div class="chart-track" role="img" aria-label="${metric.label}: ${formatMoney(metric.value)}">
                                <span class="chart-fill ${metric.className}" style="width:${width}%"></span>
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        </section>

        <section class="panel tutorial-panel" aria-label="Guided tutorials">
            <div>
                <h3>Want a quick walkthrough?</h3>
                <p class="muted">Follow a visual, step-by-step guide for common tasks.</p>
            </div>
            <button id="dashboardTutorialButton" class="secondary-button" type="button">Click here to start a tutorial</button>
        </section>
    `);

    document.getElementById('dashboardTutorialButton').addEventListener('click', () => {
        selectedProfilePage = 'tutorial';
        renderProfile('', 'success', 'tutorial');
    });

    document.getElementById('dashboardPeriod').addEventListener('change', event => {
        dashboardPeriod = event.target.value;
        if (dashboardPeriod === 'month' && !dashboardMonth) dashboardMonth = localDateString(new Date()).slice(0, 7);
        renderDashboard();
    });
    document.getElementById('dashboardDay')?.addEventListener('change', event => {
        if (!event.target.value) return;
        dashboardDay = event.target.value;
        renderDashboard();
    });
    const applyMonth = () => {
        dashboardMonth = `${document.getElementById('dashboardMonthYear').value}-${document.getElementById('dashboardMonthName').value}`;
        renderDashboard();
    };
    document.getElementById('dashboardMonthName')?.addEventListener('change', applyMonth);
    document.getElementById('dashboardMonthYear')?.addEventListener('change', applyMonth);
    const applyCustomRange = () => {
        const start = document.getElementById('dashboardCustomStart').value;
        const end = document.getElementById('dashboardCustomEnd').value;
        if (!start || !end) return;
        dashboardCustomStart = start;
        dashboardCustomEnd = end;
        renderDashboard();
    };
    document.getElementById('dashboardCustomStart')?.addEventListener('change', applyCustomRange);
    document.getElementById('dashboardCustomEnd')?.addEventListener('change', applyCustomRange);

    document.querySelectorAll('[data-dashboard-target]').forEach(card => {
        card.addEventListener('click', () => {
            selectedSection = card.dataset.dashboardTarget;
            dashboardDrilldown = {
                section: selectedSection,
                filter: card.dataset.dashboardFilter || 'all',
                start: range.start,
                end: range.end,
                allTime: card.dataset.dashboardAllTime === 'true'
            };
            renderDashboard();
        });
    });
}

async function renderProfitBreakdown() {
    const range = dashboardDrilldown?.section === 'profit' && dashboardDrilldown.start
        ? { start: dashboardDrilldown.start, end: dashboardDrilldown.end }
        : dateRange(dashboardPeriod);
    const [salesResult, expensesResult] = await Promise.all([
        supabase.from('sales')
            .select('id, sale_date, total_amount, paid_amount, payment_status, customers(name), sale_items(quantity, unit_price, total_amount, products(name, unit))')
            .eq('vendor_id', currentVendor.id)
            .gte('sale_date', range.start).lte('sale_date', range.end)
            .order('sale_date', { ascending: false })
            .order('created_at', { ascending: false }),
        supabase.from('expenses')
            .select('id, category, description, amount, expense_date')
            .eq('vendor_id', currentVendor.id)
            .gte('expense_date', range.start).lte('expense_date', range.end)
            .order('expense_date', { ascending: false })
    ]);
    const failedResult = [salesResult, expensesResult].find(result => result.error);
    if (failedResult) {
        renderLayout(`<p class="error-text">${escapeHtml(readableError(failedResult.error))}</p>`);
        return;
    }
    const sales = salesResult.data || [];
    const expenses = expensesResult.data || [];

    const profitBySale = new Map();
    for (let index = 0; index < sales.length; index += 100) {
        const { data, error } = await supabase.rpc('get_sale_profits', {
            p_vendor_id: currentVendor.id,
            p_sale_ids: sales.slice(index, index + 100).map(sale => sale.id)
        });
        if (error) {
            renderLayout(`<p class="error-text">${escapeHtml(readableError(error))}</p>`);
            return;
        }
        (data || []).forEach(row => profitBySale.set(row.order_sale_id, Number(row.profit)));
    }

    const productProfit = sales.reduce((total, sale) => total + (profitBySale.get(sale.id) || 0), 0);
    const expenseTotal = expenses.reduce((total, expense) => total + Number(expense.amount), 0);
    const netProfit = productProfit - expenseTotal;
    const tone = value => value < 0 ? 'negative' : 'positive';

    renderLayout(`
        <div class="section-heading">
            <div>
                <h1>Net profit</h1>
                <p class="muted">${escapeHtml(range.start)} to ${escapeHtml(range.end)}</p>
            </div>
            <button id="backToDashboard" class="secondary-button" type="button">Back to dashboard</button>
        </div>

        <div class="stats dashboard-stats">
            <div class="stat-card">
                <div class="stat-label">${iconSvg('profit')}<span>Profit from orders</span></div>
                <strong class="profit-${tone(productProfit)}">${formatMoney(productProfit)}</strong>
            </div>
            <div class="stat-card">
                <div class="stat-label">${iconSvg('expenses')}<span>Expenses</span></div>
                <strong>− ${formatMoney(expenseTotal)}</strong>
            </div>
            <div class="stat-card net-profit-card">
                <div class="stat-label">${iconSvg('profit')}<span>Net profit</span></div>
                <strong class="profit-${tone(netProfit)}">${formatMoney(netProfit)}</strong>
            </div>
        </div>

        <section class="panel">
            <h3>Profit by order (${sales.length})</h3>
            <p class="muted">Selling price minus the purchase cost recorded when the order was billed.</p>
            ${sales.length ? `<div class="profit-card-list">${sales.map(sale => {
                const profit = profitBySale.get(sale.id) || 0;
                const cost = Number(sale.total_amount) - profit;
                const status = salePaymentStatus(sale);
                return `<article class="profit-card">
                    <div class="sale-card-heading">
                        <div><strong>${escapeHtml(sale.customers?.name || 'Customer')}</strong><span>${escapeHtml(sale.sale_date)}</span></div>
                        <span class="payment-badge ${status.className}">${iconSvg(status.icon, 'payment-badge-icon')}<span>${status.label}</span></span>
                    </div>
                    <ul>${(sale.sale_items || []).map(item => `
                        <li>${escapeHtml(item.products?.name || 'Product')} · ${Number(item.quantity).toLocaleString('en-IN')} ${escapeHtml(item.products?.unit || '')} × ${formatMoney(item.unit_price)}</li>
                    `).join('')}</ul>
                    <div class="profit-figures">
                        <span>Sold<strong>${formatMoney(sale.total_amount)}</strong></span>
                        <span>Cost<strong>${formatMoney(cost)}</strong></span>
                        <span>Profit<strong class="profit-${tone(profit)}">${formatMoney(profit)}</strong></span>
                    </div>
                </article>`;
            }).join('')}</div>` : '<p class="muted">No orders in this period.</p>'}
        </section>

        <section class="panel">
            <h3>Expenses (${expenses.length})</h3>
            ${expenses.length ? `<div class="profit-card-list">${expenses.map(expense => `
                <article class="profit-card expense-card">
                    <div class="sale-card-heading">
                        <div><strong>${escapeHtml(expense.category || 'Expense')}</strong><span>${escapeHtml(expense.expense_date)}${expense.description ? ` · ${escapeHtml(expense.description)}` : ''}</span></div>
                        <strong class="profit-negative">− ${formatMoney(expense.amount)}</strong>
                    </div>
                </article>
            `).join('')}</div>` : '<p class="muted">No expenses in this period.</p>'}
        </section>
    `);

    document.getElementById('backToDashboard').addEventListener('click', () => {
        selectedSection = 'overview';
        dashboardDrilldown = null;
        renderDashboard();
    });
}

async function renderOperationsDashboard() {
    const today = localDateString(new Date());
    const [productsResult, ordersResult, salesResult] = await Promise.all([
        supabase.from('products')
            .select('id', { count: 'exact', head: true })
            .eq('vendor_id', currentVendor.id)
            .eq('is_active', true),
        supabase.from('customer_orders')
            .select('id', { count: 'exact', head: true })
            .eq('vendor_id', currentVendor.id)
            .eq('scheduled_for', today)
            .neq('status', 'cancelled'),
        supabase.from('sales')
            .select('id, total_amount', { count: 'exact' })
            .eq('vendor_id', currentVendor.id)
            .eq('sale_date', today)
    ]);
    const failedResult = [productsResult, ordersResult, salesResult].find(result => result.error);
    if (failedResult) {
        renderLayout(`<p class="error-text">${escapeHtml(readableError(failedResult.error))}</p>`);
        return;
    }

    const salesTotal = (salesResult.data || [])
        .reduce((sum, sale) => sum + Number(sale.total_amount), 0);
    renderLayout(`
        <div class="section-heading dashboard-heading">
            <div>
                <h1>Today's operations</h1>
                <p class="muted">${escapeHtml(today)} · Operations Staff access</p>
            </div>
        </div>
        <div class="stats-grid">
            <button type="button" class="stat-card dashboard-stat-card" data-dashboard-target="products">
                <div class="stat-label">${iconSvg('products')}<span>Products in stock</span></div>
                <strong>${productsResult.count ?? 0}</strong>
            </button>
            <button type="button" class="stat-card dashboard-stat-card" data-dashboard-target="orders">
                <div class="stat-label">${iconSvg('orders')}<span>Today's orders</span></div>
                <strong>${ordersResult.count ?? 0}</strong>
            </button>
            <button type="button" class="stat-card dashboard-stat-card" data-dashboard-target="sales">
                <div class="stat-label">${iconSvg('sales')}<span>Today's sales</span></div>
                <strong>${formatMoney(salesTotal)}</strong>
            </button>
        </div>
        <section class="panel">
            <h3>Daily work</h3>
            <p class="muted">Check stock, update today’s order statuses, or record a sale. Purchase amounts, profit and older sales are restricted to the owner and manager.</p>
            <button class="primary-button" type="button" data-dashboard-target="sales">Record a sale</button>
        </section>
    `);
    document.querySelectorAll('[data-dashboard-target]').forEach(button => {
        button.addEventListener('click', () => {
            selectedSection = button.dataset.dashboardTarget;
            dashboardDrilldown = null;
            renderDashboard();
        });
    });
}

function resizeImageFile(file, maxSize = 900) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const image = new Image();
        image.onload = () => {
            URL.revokeObjectURL(url);
            const scale = Math.min(1, maxSize / Math.max(image.width, image.height));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(image.width * scale));
            canvas.height = Math.max(1, Math.round(image.height * scale));
            const context = canvas.getContext('2d');
            context.fillStyle = '#ffffff';
            context.fillRect(0, 0, canvas.width, canvas.height);
            context.drawImage(image, 0, 0, canvas.width, canvas.height);
            canvas.toBlob(
                blob => blob ? resolve(blob) : reject(new Error('Could not process this image.')),
                'image/jpeg',
                0.85
            );
        };
        image.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('Choose a valid JPG, PNG or WebP image.'));
        };
        image.src = url;
    });
}

async function uploadProductImage(file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
        throw new Error('Choose a JPG, PNG or WebP image.');
    }
    const blob = await resizeImageFile(file);
    const path = `${currentVendor.id}/${crypto.randomUUID()}.jpg`;
    const { error } = await supabase.storage.from('product-images')
        .upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
    if (error) {
        throw new Error(/bucket not found/i.test(error.message || '')
            ? 'Product photo storage is not set up. Run the latest supabase/schema.sql in the Supabase SQL Editor.'
            : readableError(error));
    }
    return supabase.storage.from('product-images').getPublicUrl(path).data.publicUrl;
}

const productUnits = ['Litre', 'Kg', 'Packet'];
const productCategories = [
    'Dairy', 'Grocery', 'Fruits & Vegetables', 'Beverages', 'Snacks & Sweets', 'Bakery',
    'Meat & Fish', 'Household', 'Personal care', 'Electronics', 'Stationery', 'Other'
];

async function renderProducts() {
    const canManageProducts = currentBusinessRole !== 'operations';
    const [productsResult, catalogResult] = await Promise.all([
        supabase.from('products').select('id, vendor_id, name, unit, selling_price, current_stock, is_active, created_at, description, image_url, category')
            .eq('vendor_id', currentVendor.id).eq('is_active', true).order('created_at', { ascending: false }),
        canManageProducts
            ? supabase.rpc('get_purchase_catalog', { p_vendor_id: currentVendor.id })
            : Promise.resolve({ data: [], error: null })
    ]);
    const failedResult = [productsResult, catalogResult].find(result => result.error);
    if (failedResult) {
        renderLayout(`<p class="error-text">${escapeHtml(readableError(failedResult.error))}</p>`);
        return;
    }
    const data = productsResult.data || [];
    const costs = new Map((catalogResult.data || []).map(item => [item.id, Number(item.cost_price)]));
    const productToEdit = data.find(product => product.id === editingProductId);
    if (editingProductId && !productToEdit) editingProductId = null;
    const showForm = canManageProducts && dashboardDrilldown?.section !== 'products';
    const unitOptions = productToEdit && !productUnits.some(unit => unit.toLowerCase() === productToEdit.unit.toLowerCase())
        ? [...productUnits, productToEdit.unit]
        : productUnits;
    const selectedUnit = productToEdit
        ? unitOptions.find(unit => unit.toLowerCase() === productToEdit.unit.toLowerCase()) || unitOptions[0]
        : 'Packet';

    renderLayout(`
        <div class="section-heading">
            <div>
                <h1>${canManageProducts ? 'Products' : 'Current stock'}</h1>
                <p class="muted">${canManageProducts ? 'Add products with a photo, description, purchase price and customer price.' : 'Stock levels for your business. Product details and purchase costs are managed by an owner or manager.'}</p>
            </div>
        </div>

        ${showForm ? `<form id="productForm" class="panel product-form">
            <h3>${productToEdit ? 'Edit product' : 'Add a product'}</h3>
            <div class="product-photo-field">
                <div id="productPhotoPreview" class="product-photo-preview">
                    ${productToEdit?.image_url
                        ? `<img src="${escapeHtml(productToEdit.image_url)}" alt="Product photo">`
                        : `<span>${iconSvg('camera')}<small>Add photo</small></span>`}
                </div>
                <label class="photo-upload-button secondary-button">
                    ${iconSvg('camera')}<span>${productToEdit?.image_url ? 'Change photo' : 'Upload photo'}</span>
                    <input id="productPhoto" type="file" accept="image/jpeg,image/png,image/webp" hidden>
                </label>
            </div>
            <div class="form-grid">
                <label>Product name<input id="productName" placeholder="e.g. Fresh milk" value="${escapeHtml(productToEdit?.name || '')}" required></label>
                <label>Unit
                    <select id="productUnit">
                        ${unitOptions.map(unit => `<option value="${escapeHtml(unit)}" ${unit === selectedUnit ? 'selected' : ''}>${escapeHtml(unit)}</option>`).join('')}
                    </select>
                </label>
                <label class="form-grid-full">Category
                    <select id="productCategory">
                        ${(productToEdit?.category && !productCategories.includes(productToEdit.category)
                            ? [...productCategories, productToEdit.category]
                            : productCategories).map(category => `<option value="${escapeHtml(category)}" ${(productToEdit?.category || 'Grocery') === category ? 'selected' : ''}>${escapeHtml(category)}</option>`).join('')}
                    </select>
                    <small class="form-hint">Customers use the category when they search for products.</small>
                </label>
                <label>Purchase price (per unit)
                    <input id="productCost" type="number" min="0" step="0.01" placeholder="What you pay" value="${productToEdit ? costs.get(productToEdit.id) ?? 0 : ''}" required>
                </label>
                <label>Customer price (per unit)
                    <input id="productPrice" type="number" min="0" step="0.01" placeholder="What customers pay" value="${productToEdit ? productToEdit.selling_price : ''}" required>
                </label>
                <label class="form-grid-full">Description
                    <textarea id="productDescription" placeholder="Short description customers will see">${escapeHtml(productToEdit?.description || '')}</textarea>
                </label>
            </div>
            <p class="form-hint">Stock quantity is added through Stock purchases. The same price applies to every customer.</p>
            <button id="productSubmit" class="primary-button" type="submit">${productToEdit ? 'Save changes' : 'Add product'}</button>
            ${productToEdit ? '<button id="cancelProductEdit" class="secondary-button" type="button">Cancel</button>' : ''}
        </form>` : ''}

        <div class="panel">
            <h3>Product list (${data.length})</h3>
            ${data.length ? `<div class="vendor-product-list">${data.map(product => `
                <article class="vendor-product-card">
                    ${productImageMarkup(product, 'vendor-product-thumb')}
                    <div class="vendor-product-info">
                        <strong>${escapeHtml(product.name)}</strong>
                        ${product.description ? `<p>${escapeHtml(product.description)}</p>` : ''}
                        <div class="vendor-product-meta">
                            ${product.category ? `<span class="category-chip">${escapeHtml(product.category)}</span>` : ''}
                            <span>Unit: ${escapeHtml(product.unit)}</span>
                            ${canManageProducts ? `<span>Purchase: ${formatMoney(costs.get(product.id) ?? 0)}</span>` : ''}
                            <span>Customer price: ${formatMoney(product.selling_price)}</span>
                            <span>Stock: ${Number(product.current_stock).toLocaleString('en-IN')}</span>
                        </div>
                    </div>
                    ${showForm ? `<div class="product-card-actions">
                        <button class="product-edit-button" type="button" data-edit-product="${product.id}" aria-label="Edit ${escapeHtml(product.name)}" title="Edit">${iconSvg('edit')}</button>
                        <button class="product-edit-button product-delete-button" type="button" data-delete-product="${product.id}" aria-label="Delete ${escapeHtml(product.name)}" title="Delete">${iconSvg('trash')}</button>
                    </div>` : ''}
                </article>
            `).join('')}</div>` : '<p class="muted">No products added yet.</p>'}
        </div>

        <div id="message" class="message" hidden></div>
    `);

    const productForm = document.getElementById('productForm');
    if (!productForm) return;
    let pendingFile = null;
    document.getElementById('productPhoto').addEventListener('change', event => {
        const file = event.target.files[0];
        if (!file) return;
        if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
            showMessage('Choose a JPG, PNG or WebP image.', 'error');
            event.target.value = '';
            return;
        }
        if (file.size > 15 * 1024 * 1024) {
            showMessage('Choose an image smaller than 15 MB.', 'error');
            event.target.value = '';
            return;
        }
        pendingFile = file;
        const preview = document.getElementById('productPhotoPreview');
        preview.innerHTML = '';
        const image = document.createElement('img');
        image.alt = 'Product photo preview';
        image.src = URL.createObjectURL(file);
        preview.append(image);
    });

    productForm.addEventListener('submit', async event => {
        event.preventDefault();
        const submit = document.getElementById('productSubmit');
        submit.disabled = true;
        submit.textContent = 'Saving…';
        try {
            const imageUrl = pendingFile ? await uploadProductImage(pendingFile) : productToEdit?.image_url || null;
            const product = {
                name: document.getElementById('productName').value.trim(),
                unit: document.getElementById('productUnit').value,
                cost_price: Number(document.getElementById('productCost').value),
                selling_price: Number(document.getElementById('productPrice').value),
                description: document.getElementById('productDescription').value.trim() || null,
                category: document.getElementById('productCategory').value,
                image_url: imageUrl
            };
            const { error } = productToEdit
                ? await supabase.from('products').update(product)
                    .eq('id', productToEdit.id).eq('vendor_id', currentVendor.id)
                : await supabase.from('products').insert({ ...product, vendor_id: currentVendor.id });
            if (error) throw error;
            const wasEditing = Boolean(productToEdit);
            editingProductId = null;
            await renderProducts();
            showMessage(wasEditing ? 'Product updated.' : 'Product added.');
        } catch (error) {
            submit.disabled = false;
            submit.textContent = productToEdit ? 'Save changes' : 'Add product';
            showMessage(error.message ? readableError(error) : 'The product could not be saved.', 'error');
        }
    });
    document.getElementById('cancelProductEdit')?.addEventListener('click', () => {
        editingProductId = null;
        renderProducts();
    });
    document.querySelectorAll('[data-delete-product]').forEach(button => {
        button.addEventListener('click', async () => {
            const product = data.find(item => item.id === button.dataset.deleteProduct);
            if (!product) return;
            if (Number(product.current_stock) > 0) {
                showPopup({
                    type: 'warning',
                    title: 'This product still has stock',
                    message: `${product.name} has ${Number(product.current_stock).toLocaleString('en-IN')} ${product.unit} in stock. A product can only be deleted when its stock is 0.`
                });
                return;
            }
            const choice = await showPopup({
                type: 'warning',
                title: `Delete ${product.name}?`,
                message: 'Customers will no longer see this product. This cannot be undone.',
                sound: false,
                actions: [
                    { id: 'cancel', label: 'Keep it', variant: 'secondary' },
                    { id: 'delete', label: 'Delete', variant: 'primary' }
                ]
            });
            if (choice !== 'delete') return;
            button.disabled = true;
            const { data: result, error } = await supabase.rpc('delete_product', { p_product_id: product.id });
            if (error) {
                button.disabled = false;
                showPopup({ type: 'error', title: 'Could not delete the product', message: readableError(error) });
                return;
            }
            if (result?.status === 'blocked_stock') {
                button.disabled = false;
                showPopup({
                    type: 'warning',
                    title: 'This product still has stock',
                    message: `${product.name} still has ${Number(result.stock).toLocaleString('en-IN')} ${product.unit} in stock. Sell or adjust the stock to 0 first.`
                });
            } else if (result?.status === 'blocked_routine') {
                button.disabled = false;
                const names = (result.names || []).join(', ');
                const more = Number(result.customers) - (result.names || []).length;
                showPopup({
                    type: 'warning',
                    title: 'Daily routine customers',
                    message: `${product.name} is part of the daily routine order of ${result.customers} customer${Number(result.customers) === 1 ? '' : 's'}${names ? ` (${names}${more > 0 ? ` and ${more} more` : ''})` : ''}. Ask them to stop or change their routine order, then try again.`
                });
            } else if (result?.status === 'blocked_orders') {
                button.disabled = false;
                showPopup({
                    type: 'warning',
                    title: 'Upcoming orders include this product',
                    message: `${product.name} is on ${result.orders} upcoming order${Number(result.orders) === 1 ? '' : 's'}. Deliver or cancel ${Number(result.orders) === 1 ? 'it' : 'them'} first, then delete the product.`
                });
            } else {
                await renderProducts();
                showMessage(`${product.name} was deleted.`);
            }
        });
    });
    document.querySelectorAll('[data-edit-product]').forEach(button => {
        button.addEventListener('click', async () => {
            editingProductId = button.dataset.editProduct;
            await renderProducts();
            document.getElementById('productForm')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
    });
}

async function renderCustomers() {
    const { data, error } = await supabase
        .from('customers')
        .select('*')
        .eq('vendor_id', currentVendor.id)
        .order('created_at', { ascending: false });

    if (error) {
        renderLayout(`<p class="error-text">${escapeHtml(readableError(error))}</p>`);
        return;
    }
    const customerToEdit = data.find(customer => customer.id === editingCustomerId);

    renderLayout(`
        <div class="section-heading">
            <div>
                <h1>Customers</h1>
                <p class="muted">Manage your customer details.</p>
            </div>
        </div>

        ${dashboardDrilldown?.section === 'customers' ? '' : `<form id="customerForm" class="panel inline-form">
            <input id="customerName" placeholder="Customer name" value="${escapeHtml(customerToEdit?.name || '')}" required>
            <input id="customerPhone" type="tel" placeholder="Verified mobile, e.g. +919876543210" value="${escapeHtml(customerToEdit?.phone || '')}" required>
            <select id="billingCycle">
                <option value="daily" ${customerToEdit?.billing_cycle === 'daily' ? 'selected' : ''}>Daily billing</option>
                <option value="weekly" ${customerToEdit?.billing_cycle === 'weekly' ? 'selected' : ''}>Weekly billing</option>
                <option value="monthly" ${customerToEdit?.billing_cycle === 'monthly' ? 'selected' : ''}>Monthly billing</option>
            </select>
            <button class="primary-button" type="submit">${customerToEdit ? 'Save customer changes' : 'Add customer'}</button>
            ${customerToEdit ? '<button id="cancelCustomerEdit" class="secondary-button" type="button">Cancel edit</button>' : ''}
        </form>`}

        <div class="panel">
            <h3>Customer list (${data.length})</h3>
            ${data.length ? `
                <div class="table-wrap">
                    <table>
                        <thead>
                            <tr><th>Name</th><th>Phone</th><th>Billing</th><th>Action</th></tr>
                        </thead>
                        <tbody>
                            ${data.map(customer => `
                                <tr>
                                    <td>
                                        <button class="customer-name-button" type="button" data-customer-bills="${customer.id}">
                                            <span>${escapeHtml(customer.name)}</span>
                                            <small>View bills</small>
                                        </button>
                                    </td>
                                    <td>${escapeHtml(customer.phone || '-')}</td>
                                    <td>${escapeHtml(customer.billing_cycle.charAt(0).toUpperCase() + customer.billing_cycle.slice(1))}</td>
                                    <td><button class="text-button" type="button" data-edit-customer="${customer.id}">Edit</button></td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            ` : '<p class="muted">No customers added yet.</p>'}
        </div>

        <div id="message" class="message" hidden></div>
    `);

    const customerForm = document.getElementById('customerForm');
    if (customerForm) customerForm.addEventListener('submit', async event => {
        event.preventDefault();

        const customer = {
            vendor_id: currentVendor.id,
            name: document.getElementById('customerName').value.trim(),
            phone: document.getElementById('customerPhone').value.trim(),
            billing_cycle: document.getElementById('billingCycle').value
        };

        if (!/^\+[1-9]\d{7,14}$/.test(customer.phone)) {
            showMessage('Enter the customer phone in international format, e.g. +919876543210.', 'error');
            return;
        }

        const { error } = customerToEdit
            ? await supabase.from('customers').update({
                name: customer.name,
                phone: customer.phone,
                billing_cycle: customer.billing_cycle
            }).eq('id', customerToEdit.id).eq('vendor_id', currentVendor.id)
            : await supabase.from('customers').insert(customer);

        if (error) {
            showMessage(readableError(error), 'error');
            return;
        }

        editingCustomerId = null;
        await renderCustomers();
    });

    document.querySelectorAll('[data-edit-customer]').forEach(button => {
        button.addEventListener('click', async () => {
            editingCustomerId = button.dataset.editCustomer;
            dashboardDrilldown = null;
            await renderCustomers();
            document.getElementById('customerName')?.focus();
        });
    });
    document.getElementById('cancelCustomerEdit')?.addEventListener('click', async () => {
        editingCustomerId = null;
        await renderCustomers();
    });

    document.querySelectorAll('[data-customer-bills]').forEach(button => {
        button.addEventListener('click', () => {
            selectedSection = 'sales';
            dashboardDrilldown = {
                section: 'sales',
                filter: 'customer',
                customerId: button.dataset.customerBills,
                allTime: true
            };
            renderDashboard();
        });
    });
}

function vendorContactMarkup(vendor) {
    const phone = e164Phone(vendor?.phone);
    const bankDetails = vendor?.bank_account_number
        ? `<div class="vendor-bank-details">
            <strong>Bank transfer</strong>
            ${vendor.bank_account_name ? `<span>Account name: ${escapeHtml(vendor.bank_account_name)}</span>` : ''}
            <span>Account number: <code>${escapeHtml(vendor.bank_account_number)}</code></span>
            ${vendor.bank_ifsc ? `<span>IFSC: <code>${escapeHtml(vendor.bank_ifsc)}</code></span>` : ''}
        </div>`
        : '';
    return `<div class="vendor-contact-details">
        ${phone ? `<a class="vendor-contact" href="tel:${escapeHtml(phone)}">Call ${escapeHtml(phone)}</a>` : ''}
        ${vendor?.upi_id ? `<span><strong>UPI ID:</strong> <code>${escapeHtml(vendor.upi_id)}</code></span>` : ''}
        ${bankDetails}
        ${!phone && !vendor?.upi_id && !vendor?.bank_account_number
            ? '<span class="form-hint">No payment or contact details listed.</span>'
            : ''}
    </div>`;
}

function addTransactionLine(container, products, mode, onSaleProductChange = null) {
    const row = document.createElement('div');
    row.className = `transaction-line ${mode}-line`;

    const productSelect = document.createElement('select');
    productSelect.className = 'item-product';
    productSelect.setAttribute('aria-label', mode === 'purchase' ? 'Purchased product' : 'Product sold');
    productSelect.required = true;
    productSelect.innerHTML = '<option value="">Choose product</option>';
    products.forEach(product => {
        const option = document.createElement('option');
        option.value = product.id;
        option.textContent = mode === 'sale'
            ? `${product.name} · ${Number(product.current_stock)} ${product.unit} available`
            : `${product.name} · stock ${Number(product.current_stock)} ${product.unit}`;
        option.dataset.cost = String(product.cost_price || 0);
        option.dataset.price = String(product.selling_price || 0);
        productSelect.append(option);
    });

    const quantity = document.createElement('input');
    quantity.className = 'item-quantity';
    quantity.type = 'number';
    quantity.min = '0.01';
    quantity.step = '0.01';
    quantity.placeholder = 'Quantity';
    quantity.setAttribute('aria-label', mode === 'purchase' ? 'Purchase quantity' : 'Sale quantity');
    quantity.required = true;

    const details = document.createElement('div');
    details.className = 'item-details';

    if (mode === 'purchase') {
        const cost = document.createElement('input');
        cost.className = 'item-cost';
        cost.type = 'number';
        cost.min = '0';
        cost.step = '0.01';
        cost.placeholder = 'Cost per unit';
        cost.setAttribute('aria-label', 'Cost per unit');
        cost.required = true;
        productSelect.addEventListener('change', () => {
            const suggestedCost = Number(productSelect.selectedOptions[0]?.dataset.cost || 0);
            cost.value = suggestedCost > 0 ? String(suggestedCost) : '';
        });
        details.append(cost);
    } else {
        const price = document.createElement('span');
        price.className = 'item-price muted';
        price.textContent = 'Select a product';
        productSelect.addEventListener('change', () => {
            if (onSaleProductChange) {
                onSaleProductChange(row);
                return;
            }
            const option = productSelect.selectedOptions[0];
            price.textContent = option?.value
                ? `Default price ${formatMoney(option.dataset.price)}`
                : 'Select a product';
        });
        details.append(price);
    }

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'remove-line';
    remove.setAttribute('aria-label', mode === 'purchase' ? 'Remove product from purchase' : 'Remove product from sale');
    remove.innerHTML = `${iconSvg('remove', 'remove-line-icon')}<span>Remove</span>`;
    remove.addEventListener('click', () => {
        if (container.children.length > 1) {
            row.remove();
        }
    });

    row.append(productSelect, quantity, details, remove);
    container.append(row);
}

async function renderPurchases() {
    let purchasesQuery = supabase.from('purchases')
        .select('id, purchase_date, supplier_name, total_amount, purchase_items(quantity, unit_cost, total_amount, products(name, unit))', { count: 'exact' })
        .eq('vendor_id', currentVendor.id)
        .order('purchase_date', { ascending: false });
    if (dashboardDrilldown?.section === 'purchases') {
        purchasesQuery = purchasesQuery
            .gte('purchase_date', dashboardDrilldown.start)
            .lte('purchase_date', dashboardDrilldown.end);
    }

    const [productsResult, purchasesResult] = await Promise.all([
        supabase.rpc('get_purchase_catalog', { p_vendor_id: currentVendor.id }),
        purchasesQuery.limit(50)
    ]);

    const failedResult = [productsResult, purchasesResult].find(result => result.error);
    if (failedResult) {
        renderLayout(`<p class="error-text">${escapeHtml(readableError(failedResult.error))}</p>`);
        return;
    }

    const products = productsResult.data || [];
    const purchases = purchasesResult.data || [];
    renderLayout(`
        <div class="section-heading">
            <div>
                <h1>Stock purchases</h1>
                <p class="muted">${dashboardDrilldown?.section === 'purchases'
                    ? `Purchases from ${dashboardDrilldown.start} to ${dashboardDrilldown.end}.`
                    : 'Record stock investments by date.'} Quantity updates inventory and product cost tracking.</p>
            </div>
        </div>
        ${products.length ? dashboardDrilldown?.section === 'purchases' ? '' : `
            <form id="purchaseForm" class="panel transaction-form">
                <div class="form-grid">
                    ${dateFieldMarkup('purchaseDate', 'Purchase date')}
                    <label>Supplier (optional)<input id="supplierName" placeholder="Supplier name"></label>
                </div>
                <h3>Purchased products</h3>
                <div id="purchaseItems" class="transaction-lines"></div>
                <div class="purchase-actions">
                    <button id="addPurchaseItem" class="secondary-button" type="button">${iconSvg('plus', 'button-icon')}Add another product</button>
                    <button class="primary-button" type="submit">${iconSvg('purchases', 'button-icon')}Save stock purchase</button>
                </div>
            </form>
        ` : dashboardDrilldown?.section === 'purchases' ? '' : '<div class="panel"><p>Add products first, then record stock purchases.</p></div>'}
        <div class="panel">
            <h3>Recent stock investments (${purchases.length === 50 ? `showing 50 of ${purchasesResult.count ?? purchases.length}` : purchasesResult.count ?? purchases.length})</h3>
            ${purchases.length ? `
                <div class="transaction-list">
                    ${purchases.map(purchase => `
                        <article class="transaction-card">
                            <div>
                                <strong>${escapeHtml(purchase.supplier_name || 'Stock purchase')}</strong>
                                <span>${escapeHtml(purchase.purchase_date)}</span>
                                <ul>${(purchase.purchase_items || []).map(item => `
                                    <li>${escapeHtml(item.products?.name || 'Product')} · ${Number(item.quantity)} ${escapeHtml(item.products?.unit || '')} × ${formatMoney(item.unit_cost)}</li>
                                `).join('')}</ul>
                            </div>
                            <strong>${formatMoney(purchase.total_amount)}</strong>
                        </article>
                    `).join('')}
                </div>
            ` : '<p class="muted">No purchases recorded yet.</p>'}
        </div>
        <div id="message" class="message" hidden></div>
    `);

    if (!products.length || dashboardDrilldown?.section === 'purchases') return;

    const itemContainer = document.getElementById('purchaseItems');
    addTransactionLine(itemContainer, products, 'purchase');
    document.getElementById('addPurchaseItem').addEventListener('click', () => {
        addTransactionLine(itemContainer, products, 'purchase');
    });
    document.getElementById('purchaseForm').addEventListener('submit', async event => {
        event.preventDefault();
        const items = [...itemContainer.querySelectorAll('.transaction-line')].map(row => ({
            product_id: row.querySelector('.item-product').value,
            quantity: Number(row.querySelector('.item-quantity').value),
            unit_cost: Number(row.querySelector('.item-cost').value)
        }));
        if (items.some(item => !item.product_id || item.quantity <= 0 || item.unit_cost < 0)) {
            showMessage('Choose a product and enter a positive quantity and valid unit cost.', 'error');
            return;
        }

        const { error } = await supabase.rpc('record_purchase', {
            p_vendor_id: currentVendor.id,
            p_purchase_date: document.getElementById('purchaseDate').value,
            p_supplier_name: document.getElementById('supplierName').value.trim() || null,
            p_items: items
        });
        if (error) {
            showMessage(readableError(error), 'error');
            return;
        }
        await renderPurchases();
    });
}

async function renderExpenses() {
    let expensesQuery = supabase
        .from('expenses')
        .select('id, category, description, amount, expense_date', { count: 'exact' })
        .eq('vendor_id', currentVendor.id)
        .order('expense_date', { ascending: false });
    if (dashboardDrilldown?.section === 'expenses') {
        expensesQuery = expensesQuery
            .gte('expense_date', dashboardDrilldown.start)
            .lte('expense_date', dashboardDrilldown.end);
    }
    const { data, error, count } = await expensesQuery.limit(100);

    if (error) {
        renderLayout(`<p class="error-text">${escapeHtml(readableError(error))}</p>`);
        return;
    }

    const expenses = data || [];
    renderLayout(`
        <div class="section-heading">
            <div>
                <h1>Business expenses</h1>
                <p class="muted">${dashboardDrilldown?.section === 'expenses'
                    ? `Expenses from ${dashboardDrilldown.start} to ${dashboardDrilldown.end}.`
                    : 'Record vendor costs and other operating expenses by date.'}</p>
                <p class="form-hint">Record inventory stock under Stock purchases instead, so its cost is not counted twice.</p>
            </div>
        </div>
        ${dashboardDrilldown?.section === 'expenses' ? '' : `<form id="expenseForm" class="panel transaction-form">
            <div class="form-grid">
                ${dateFieldMarkup('expenseDate', 'Date')}
                <label>Category<input id="expenseCategory" placeholder="Vendor cost, transport, rent..." required></label>
                <label>Amount<input id="expenseAmount" type="number" min="0.01" step="0.01" placeholder="Amount" required></label>
                <label>Description<input id="expenseDescription" placeholder="Optional details"></label>
            </div>
            <button class="primary-button" type="submit">Add expense</button>
        </form>`}
        <div class="panel">
            <h3>Recent expenses (${expenses.length === 100 ? `showing 100 of ${count ?? expenses.length}` : count ?? expenses.length})</h3>
            ${expenses.length ? `
                <div class="transaction-list">
                    ${expenses.map(expense => `
                        <article class="transaction-card">
                            <div>
                                <strong>${escapeHtml(expense.category || 'Business expense')}</strong>
                                <span>${escapeHtml(expense.expense_date)}${expense.description ? ` · ${escapeHtml(expense.description)}` : ''}</span>
                            </div>
                            <strong>${formatMoney(expense.amount)}</strong>
                        </article>
                    `).join('')}
                </div>
            ` : '<p class="muted">No expenses recorded yet.</p>'}
        </div>
        <div id="message" class="message" hidden></div>
    `);

    const expenseForm = document.getElementById('expenseForm');
    if (expenseForm) expenseForm.addEventListener('submit', async event => {
        event.preventDefault();
        const expense = {
            vendor_id: currentVendor.id,
            expense_date: document.getElementById('expenseDate').value,
            category: document.getElementById('expenseCategory').value.trim(),
            description: document.getElementById('expenseDescription').value.trim() || null,
            amount: Number(document.getElementById('expenseAmount').value)
        };
        if (!expense.category || !Number.isFinite(expense.amount) || expense.amount <= 0) {
            showMessage('Enter an expense category and an amount greater than zero.', 'error');
            return;
        }
        const { error: insertError } = await supabase.from('expenses').insert(expense);
        if (insertError) {
            showMessage(readableError(insertError), 'error');
            return;
        }
        await renderExpenses();
    });
}

function bindCustomerAutocomplete(customers, onSelect) {
    const input = document.getElementById('saleCustomerSearch');
    const selected = document.getElementById('saleCustomer');
    const list = document.getElementById('saleCustomerOptions');
    let matches = [];
    let activeIndex = -1;

    const close = () => {
        list.hidden = true;
        input.setAttribute('aria-expanded', 'false');
        activeIndex = -1;
    };
    const selectCustomer = customer => {
        selected.value = customer.id;
        input.value = `${customer.name}${customer.phone ? ` · ${customer.phone}` : ''}`;
        close();
        onSelect(customer.id);
    };
    const renderMatches = () => {
        const query = input.value.trim().toLocaleLowerCase();
        const digits = query.replace(/\D/g, '');
        const ranked = customers.map(customer => {
            const name = customer.name.toLocaleLowerCase();
            const phone = String(customer.phone || '').toLocaleLowerCase();
            const phoneDigits = phone.replace(/\D/g, '');
            let rank = 0;
            if (query) {
                if (name.startsWith(query)) rank = 0;
                else if (digits && phoneDigits.startsWith(digits)) rank = 1;
                else if (name.includes(query)) rank = 2;
                else if (digits && phoneDigits.includes(digits)) rank = 3;
                else rank = Number.POSITIVE_INFINITY;
            }
            return { customer, rank };
        }).filter(item => Number.isFinite(item.rank))
            .sort((first, second) => first.rank - second.rank
                || first.customer.name.localeCompare(second.customer.name));
        matches = ranked.map(item => item.customer);
        activeIndex = -1;
        list.innerHTML = matches.length
            ? matches.map((customer, index) => `
                <button class="customer-suggestion" type="button" role="option"
                    aria-selected="false" data-customer-index="${index}">
                    <strong>${escapeHtml(customer.name)}</strong>
                    <small>${escapeHtml(customer.phone || 'No phone number')}</small>
                </button>
            `).join('')
            : '<span class="customer-suggestions-empty">No matching customer</span>';
        list.hidden = false;
        input.setAttribute('aria-expanded', 'true');
    };
    const activate = index => {
        const options = [...list.querySelectorAll('.customer-suggestion')];
        if (!options.length) return;
        activeIndex = (index + options.length) % options.length;
        options.forEach((option, optionIndex) => {
            option.classList.toggle('active', optionIndex === activeIndex);
            option.setAttribute('aria-selected', String(optionIndex === activeIndex));
        });
        options[activeIndex].scrollIntoView({ block: 'nearest' });
    };

    input.addEventListener('focus', renderMatches);
    input.addEventListener('input', () => {
        selected.value = '';
        onSelect('');
        renderMatches();
    });
    input.addEventListener('keydown', event => {
        if (event.key === 'ArrowDown') {
            event.preventDefault();
            if (list.hidden) renderMatches();
            activate(activeIndex + 1);
        } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            activate(activeIndex < 0 ? matches.length - 1 : activeIndex - 1);
        } else if (event.key === 'Enter' && !list.hidden) {
            event.preventDefault();
            const customer = matches[activeIndex < 0 ? 0 : activeIndex];
            if (customer) selectCustomer(customer);
        } else if (event.key === 'Escape') {
            close();
        }
    });
    list.addEventListener('click', event => {
        const option = event.target.closest('[data-customer-index]');
        if (option) selectCustomer(matches[Number(option.dataset.customerIndex)]);
    });
    input.addEventListener('blur', () => window.setTimeout(close, 120));
}

async function renderSales() {
    const isOperationsStaff = currentBusinessRole === 'operations';
    const customerId = dashboardDrilldown?.section === 'sales'
        ? dashboardDrilldown.customerId
        : null;
    let salesQuery = supabase.from('sales')
        .select('id, sale_date, total_amount, paid_amount, payment_status, customers(name), sale_items(quantity, unit_price, total_amount, products(name, unit))', { count: 'exact' })
        .eq('vendor_id', currentVendor.id)
        .order('sale_date', { ascending: false });
    if (dashboardDrilldown?.section === 'sales') {
        if (!dashboardDrilldown.allTime) {
            salesQuery = salesQuery
                .gte('sale_date', dashboardDrilldown.start)
                .lte('sale_date', dashboardDrilldown.end);
        }
        if (dashboardDrilldown.filter === 'unpaid') {
            salesQuery = salesQuery.neq('payment_status', 'paid');
        } else if (dashboardDrilldown.filter === 'payments') {
            salesQuery = salesQuery.gt('paid_amount', 0);
        }
    }
    if (customerId) salesQuery = salesQuery.eq('customer_id', customerId);
    if (isOperationsStaff) {
        salesQuery = salesQuery.eq('sale_date', localDateString(new Date()));
    }

    const [productsResult, customersResult, salesResult] = await Promise.all([
        supabase.from('products').select('id, name, unit, selling_price, current_stock')
            .eq('vendor_id', currentVendor.id).eq('is_active', true).order('name'),
        supabase.from('customers').select('id, name, phone')
            .eq('vendor_id', currentVendor.id).order('name'),
        salesQuery
    ]);
    const failedResult = [productsResult, customersResult, salesResult]
        .find(result => result.error);
    if (failedResult) {
        renderLayout(`<p class="error-text">${escapeHtml(readableError(failedResult.error))}</p>`);
        return;
    }

    const products = productsResult.data || [];
    const customers = customersResult.data || [];
    const sales = salesResult.data || [];
    const selectedCustomer = customerId
        ? customers.find(customer => customer.id === customerId)
        : null;
    renderLayout(`
        <div class="section-heading">
            <div>
                ${customerId ? '<button id="backToCustomers" class="secondary-button customer-bills-back" type="button">Back to customers</button>' : ''}
                <h1>${isOperationsStaff ? 'Record a sale' : customerId
                    ? `Bills for ${escapeHtml(selectedCustomer?.name || 'customer')}`
                    : dashboardDrilldown?.section === 'sales' && dashboardDrilldown.filter === 'unpaid'
                    ? `Unpaid bills (${salesResult.count ?? sales.length})`
                    : dashboardDrilldown?.section === 'sales' && dashboardDrilldown.filter === 'payments'
                        ? `Sales with payments (${salesResult.count ?? sales.length})`
                        : `Sales and bills (${salesResult.count ?? sales.length})`}</h1>
                <p class="muted">${isOperationsStaff
                    ? 'Record today’s sale. Older sales and profit reports are available to the owner and manager.'
                    : customerId
                    ? `${salesResult.count ?? sales.length} bills · ${escapeHtml(selectedCustomer?.phone || 'No phone number on file')}`
                    : dashboardDrilldown?.section === 'sales'
                    ? dashboardDrilldown.allTime
                        ? 'All bills with an outstanding balance.'
                        : `Showing ${dashboardDrilldown.start} to ${dashboardDrilldown.end}.`
                    : 'Choose a customer and record each product sold.'}</p>
            </div>
        </div>
        ${dashboardDrilldown?.section === 'sales' ? '' : products.length && customers.length ? `
            <form id="saleForm" class="panel transaction-form">
                <div class="form-grid">
                    ${dateFieldMarkup(
                        'saleDate', 'Sale date', localDateString(new Date()),
                        isOperationsStaff ? localDateString(new Date()) : '',
                        isOperationsStaff ? localDateString(new Date()) : ''
                    )}
                    <label>Customer
                        <div class="customer-autocomplete">
                            <input id="saleCustomerSearch" type="search" role="combobox"
                                aria-autocomplete="list" aria-expanded="false"
                                aria-controls="saleCustomerOptions" placeholder="Search name or phone" autocomplete="off">
                            <input id="saleCustomer" type="hidden" required>
                            <div id="saleCustomerOptions" class="customer-suggestions" role="listbox" hidden></div>
                        </div>
                    </label>
                </div>
                <h3>Products sold</h3>
                <div id="saleItems" class="transaction-lines"></div>
                <button id="addSaleItem" class="secondary-button" type="button">Add another product</button>
                <fieldset class="payment-status-field">
                    <legend>Payment status</legend>
                    <div class="payment-status-toggle">
                        <input id="saleNotPaid" name="salePaymentStatus" type="radio" value="false" checked>
                        <label for="saleNotPaid">${iconSvg('unpaid', 'payment-option-icon')}<span>Payment not made</span></label>
                        <input id="salePaid" name="salePaymentStatus" type="radio" value="true">
                        <label for="salePaid">${iconSvg('paymentPaid', 'payment-option-icon')}<span>Payment made</span></label>
                        <span class="payment-toggle-indicator" aria-hidden="true">
                            <span class="payment-toggle-coin">₹</span>
                            ${iconSvg('wallet', 'payment-toggle-wallet')}
                        </span>
                    </div>
                </fieldset>
                <p class="form-hint">Mark payment made only after you have confirmed receipt. UPI links do not verify payment automatically.</p>
                <button class="primary-button" type="submit">Save bill and update stock</button>
            </form>
        ` : '<div class="panel"><p>Add at least one product and one customer before recording a sale.</p></div>'}
        <div class="panel">
            <h3>${isOperationsStaff ? 'Today’s bills' : 'Recent bills'} (${salesResult.count ?? sales.length})</h3>
            ${sales.length ? `
                <div class="transaction-list">
                    ${sales.map(sale => {
                        const paymentStatus = salePaymentStatus(sale);
                        return `
                            <article class="sale-card">
                                <div class="sale-card-heading">
                                    <div><strong>${escapeHtml(sale.customers?.name || 'Customer')}</strong><span>${escapeHtml(sale.sale_date)}</span></div>
                                    <div class="sale-total">
                                        <strong>${formatMoney(sale.total_amount)}</strong>
                                        <span class="payment-badge ${paymentStatus.className}">
                                            ${iconSvg(paymentStatus.icon, 'payment-badge-icon')}
                                            <span>${paymentStatus.label}</span>
                                        </span>
                                    </div>
                                </div>
                                <ul>${(sale.sale_items || []).map(item => `
                                    <li>${escapeHtml(item.products?.name || 'Product')} · ${Number(item.quantity)} ${escapeHtml(item.products?.unit || '')} × ${formatMoney(item.unit_price)}</li>
                                `).join('')}</ul>
                                ${!isOperationsStaff && sale.payment_status !== 'paid' ? `
                                    <button class="secondary-button payment-confirm-button" data-confirm-sale="${sale.id}" type="button" aria-label="${paymentStatus.className === 'partial' ? 'Confirm remaining payment received' : 'Confirm payment received'}">
                                        ${iconSvg('wallet', 'payment-confirm-icon')}
                                        <span class="payment-confirm-label">${paymentStatus.className === 'partial' ? 'Confirm remaining payment received' : 'Confirm payment received'}</span>
                                        <span class="payment-confirm-animation" aria-hidden="true">
                                            <span class="payment-animation-coin">₹</span>
                                            ${iconSvg('wallet', 'payment-animation-wallet')}
                                        </span>
                                    </button>
                                ` : ''}
                            </article>
                        `;
                    }).join('')}
                </div>
            ` : '<p class="muted">No bills recorded yet.</p>'}
        </div>
        <div id="message" class="message" hidden></div>
    `);

    document.getElementById('backToCustomers')?.addEventListener('click', () => {
        selectedSection = 'customers';
        dashboardDrilldown = null;
        renderDashboard();
    });

    if (products.length && customers.length && dashboardDrilldown?.section !== 'sales') {
        const itemContainer = document.getElementById('saleItems');
        const updateSalePrice = row => {
            const productId = row.querySelector('.item-product').value;
            const product = products.find(item => item.id === productId);
            const priceLabel = row.querySelector('.item-price');
            const customerId = document.getElementById('saleCustomer').value;
            if (!product) {
                priceLabel.textContent = 'Select a product';
                return;
            }
            priceLabel.textContent = `Price ${formatMoney(product.selling_price)}`;
        };
        addTransactionLine(itemContainer, products, 'sale', updateSalePrice);
        document.getElementById('addSaleItem').addEventListener('click', () => {
            addTransactionLine(itemContainer, products, 'sale', updateSalePrice);
        });
        bindCustomerAutocomplete(customers, () => {
            itemContainer.querySelectorAll('.transaction-line').forEach(updateSalePrice);
        });
        document.getElementById('saleForm').addEventListener('submit', async event => {
            event.preventDefault();
            const selectedCustomerId = document.getElementById('saleCustomer').value;
            if (!selectedCustomerId) {
                showMessage('Choose a customer from the matching list before saving the bill.', 'error');
                document.getElementById('saleCustomerSearch').focus();
                return;
            }
            const items = [...itemContainer.querySelectorAll('.transaction-line')].map(row => ({
                product_id: row.querySelector('.item-product').value,
                quantity: Number(row.querySelector('.item-quantity').value)
            }));
            if (items.some(item => !item.product_id || item.quantity <= 0)) {
                showMessage('Choose a product and enter a positive quantity.', 'error');
                return;
            }

            const { error } = await supabase.rpc('record_sale', {
                p_vendor_id: currentVendor.id,
                p_customer_id: selectedCustomerId,
                p_sale_date: document.getElementById('saleDate').value,
                p_items: items,
                p_paid: document.getElementById('salePaid').checked
            });
            if (error) {
                showMessage(readableError(error), 'error');
                return;
            }
            await renderSales();
        });
    }

    document.querySelectorAll('[data-confirm-sale]').forEach(button => {
        button.addEventListener('click', async () => {
            if (button.disabled) return;
            button.disabled = true;
            button.classList.add('payment-confirming');
            const { error } = await supabase.rpc('confirm_sale_paid', {
                p_sale_id: button.dataset.confirmSale
            });
            if (error) {
                if (button.isConnected) {
                    showMessage(readableError(error), 'error');
                    button.classList.remove('payment-confirming');
                    button.disabled = false;
                }
                return;
            }
            await new Promise(resolve => window.setTimeout(resolve, 700));
            if (button.isConnected) await renderSales();
        });
    });
}

function upiPaymentLink(sale, vendor, dueAmount) {
    if (!vendor?.upi_id || dueAmount <= 0) return '';
    const parameters = new URLSearchParams({
        pa: vendor.upi_id,
        pn: vendor.business_name,
        am: dueAmount.toFixed(2),
        cu: 'INR',
        tn: `Bill ${sale.id.slice(0, 8)}`
    });
    return `upi://pay?${parameters.toString()}`;
}

function tomorrowDateString() {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return localDateString(tomorrow);
}

function googleMapsLink(latitude, longitude, address = '') {
    const query = Number.isFinite(Number(latitude)) && Number.isFinite(Number(longitude))
        ? `${latitude},${longitude}`
        : address;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

function loadRazorpayCheckout() {
    if (window.Razorpay) return Promise.resolve();
    return new Promise((resolve, reject) => {
        const existingScript = document.querySelector('script[data-razorpay-checkout]');
        if (existingScript) {
            existingScript.addEventListener('load', resolve, { once: true });
            existingScript.addEventListener('error', () => reject(new Error('Could not load Razorpay Checkout.')), { once: true });
            return;
        }
        const script = document.createElement('script');
        script.src = 'https://checkout.razorpay.com/v1/checkout.js';
        script.dataset.razorpayCheckout = 'true';
        script.onload = () => resolve();
        script.onerror = () => reject(new Error('Could not load Razorpay Checkout.'));
        document.head.append(script);
    });
}

async function startRazorpayPayment(vendorId, saleIds, button) {
    if (button?.disabled) return;
    if (button) {
        button.disabled = true;
        button.dataset.originalLabel = button.textContent.trim();
        button.textContent = 'Connecting to Razorpay…';
    }

    try {
        const { data: order, error } = await supabase.functions.invoke('create-razorpay-order', {
            body: { vendorId, saleIds }
        });
        if (error) throw new Error(await edgeFunctionError(error, 'Could not start the Razorpay payment.'));
        await loadRazorpayCheckout();
        const checkout = new window.Razorpay({
            key: order.keyId,
            amount: order.amount,
            currency: order.currency,
            name: currentCustomerRecords.find(record => record.vendor_id === vendorId)?.vendors?.business_name || 'Vendora',
            description: saleIds.length === 1 ? 'Customer bill payment' : 'Outstanding bills payment',
            order_id: order.orderId,
            prefill: {
                contact: e164Phone(currentUser?.phone) || ''
            },
            method: { upi: true },
            theme: { color: '#6d28d9' },
            handler: async response => {
                const { data, error: verifyError } = await supabase.functions.invoke('verify-razorpay-payment', {
                    body: {
                        intentId: order.intentId,
                        orderId: response.razorpay_order_id,
                        paymentId: response.razorpay_payment_id,
                        signature: response.razorpay_signature
                    }
                });
                if (verifyError) {
                    showPopup({
                        type: 'warning',
                        title: 'Confirming your payment',
                        message: `Razorpay is confirming the payment. The bill will update after verification. ${await edgeFunctionError(verifyError, '')}`.trim()
                    });
                    return;
                }
                if (data?.pending) {
                    showPopup({ type: 'info', title: 'Payment received', message: data.message || 'We are confirming your payment.' });
                    return;
                }
                await renderDashboard();
                showPaymentSuccessPopup(
                    'Payment made successfully!',
                    saleIds.length === 1
                        ? 'Thank you! Your bill is marked as paid.'
                        : `Thank you! All ${saleIds.length} pending bills are marked as paid.`
                );
            }
        });
        checkout.on('payment.failed', response => {
            showPopup({
                type: 'error',
                title: 'Payment failed',
                message: response.error?.description || 'Razorpay could not complete the payment.'
            });
        });
        checkout.open();
    } catch (error) {
        showMessage(error.message || 'Could not start the Razorpay payment.', 'error');
    } finally {
        if (button?.isConnected) {
            button.disabled = false;
            button.textContent = button.dataset.originalLabel || 'Pay with Razorpay UPI';
        }
    }
}

// ---------------------------------------------------------------------------
// Customer shopping: global product search, multi-vendor cart and checkout
// ---------------------------------------------------------------------------

function linkedBusinesses() {
    return [...new Map(currentCustomerRecords.map(record => [
        record.vendor_id,
        {
            id: record.vendor_id,
            name: record.vendors?.business_name || 'Business',
            customerId: record.id,
            vendor: record.vendors
        }
    ])).values()];
}

function customerRecordFor(vendorId) {
    return currentCustomerRecords.find(record => record.vendor_id === vendorId);
}

function quantityStep(unit = '') {
    return /^(kg|kgs|kilo|litre|litres|liter|liters|l|ltr)$/i.test(String(unit).trim()) ? 0.5 : 1;
}

function formatQuantity(value) {
    return Number(value).toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

function productImageMarkup(product, className = 'product-image') {
    if (product?.image_url) {
        return `<img class="${className}" src="${escapeHtml(product.image_url)}" alt="${escapeHtml(product.name || 'Product')}" loading="lazy">`;
    }
    return `<span class="${className} product-image-placeholder" aria-hidden="true">${iconSvg('products')}</span>`;
}

function productSnapshot(product, vendorName) {
    return {
        id: product.id,
        vendorId: product.vendor_id,
        vendorName,
        name: product.name,
        unit: product.unit,
        price: Number(product.selling_price),
        image_url: product.image_url || null,
        category: product.category || ''
    };
}

// ----- cart (items from any number of vendors) -----

function cartLines() {
    return Object.values(cart.items);
}

function cartCount() {
    return cartLines().length;
}

function cartTotal() {
    return cartLines().reduce((total, line) => total + line.qty * line.product.price, 0);
}

function groupLinesByVendor(lines) {
    const groups = new Map();
    for (const line of lines) {
        const group = groups.get(line.product.vendorId) || {
            vendorId: line.product.vendorId,
            vendorName: line.product.vendorName || 'Vendor',
            lines: [],
            subtotal: 0
        };
        group.lines.push(line);
        group.subtotal += line.qty * line.product.price;
        groups.set(line.product.vendorId, group);
    }
    return [...groups.values()];
}

function persistCart() {
    try {
        sessionStorage.setItem('vendora-cart-v2', JSON.stringify(cart));
    } catch {
        // Session storage can be unavailable in private browsing.
    }
    updateCartBadge();
}

function clearCart() {
    cart = { items: {} };
    persistCart();
}

function updateCartBadge() {
    document.querySelectorAll('.cart-count').forEach(badge => {
        badge.textContent = String(cartCount());
        badge.hidden = !cartCount();
    });
}

function addToCart(product, vendorName) {
    const existing = cart.items[product.id];
    cart.items[product.id] = {
        product: productSnapshot(product, vendorName),
        qty: (existing?.qty || 0) + quantityStep(product.unit)
    };
    persistCart();
}

function changeCartQuantity(productId, direction) {
    const line = cart.items[productId];
    if (!line) return;
    const step = quantityStep(line.product.unit);
    line.qty = Math.round((line.qty + direction * step) * 100) / 100;
    if (line.qty <= 0) delete cart.items[productId];
    persistCart();
}

function cartBarMarkup() {
    const count = cartCount();
    if (!count) return '';
    const vendors = groupLinesByVendor(cartLines()).length;
    return `<button id="openCartButton" class="cart-bar" type="button">
        <span class="cart-bar-icon">${iconSvg('cart')}<b class="cart-bar-badge">${count}</b></span>
        <span class="cart-bar-info">
            <strong>${formatMoney(cartTotal())}</strong>
            <small>${count} ${count === 1 ? 'item' : 'items'} · ${vendors} ${vendors === 1 ? 'vendor' : 'vendors'}</small>
        </span>
        <span class="cart-bar-cta">View cart ›</span>
    </button>`;
}

function quantityControlMarkup(productId, qty, disabled = false) {
    return `<div class="qty-control" role="group" aria-label="Quantity">
        <button type="button" data-qty-change="-1" data-product-id="${productId}" aria-label="Decrease quantity" ${disabled ? 'disabled' : ''}>−</button>
        <span>${formatQuantity(qty)}</span>
        <button type="button" data-qty-change="1" data-product-id="${productId}" aria-label="Increase quantity" ${disabled ? 'disabled' : ''}>+</button>
    </div>`;
}

// ----- search (text and voice) -----

function productMatches(product, query) {
    const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (!tokens.length) return true;
    const haystack = [
        product.name, product.description, product.category, product.vendorName,
        product.unit, String(product.selling_price)
    ].join(' ').toLowerCase();
    return tokens.every(token => haystack.includes(token));
}

function startVoiceSearch(button, input, onText) {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
        showPopup({
            type: 'info',
            sound: false,
            title: 'Voice search is not available',
            message: 'This browser does not support voice search. You can still type in the search box. Chrome and Safari on most phones support it.'
        });
        return;
    }
    if (activeVoiceSearch) {
        activeVoiceSearch.stop();
        return;
    }
    const recognition = new Recognition();
    recognition.lang = 'en-IN';
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    activeVoiceSearch = recognition;
    button.classList.add('listening');
    button.setAttribute('aria-pressed', 'true');
    input.placeholder = 'Listening… say a product name';

    recognition.onresult = event => {
        const transcript = [...event.results].map(result => result[0].transcript).join(' ').trim();
        input.value = transcript;
        onText();
    };
    recognition.onerror = event => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
            showPopup({
                type: 'warning',
                sound: false,
                title: 'Microphone is blocked',
                message: 'Allow microphone access for this site in your browser settings, then try again.'
            });
        } else if (event.error === 'no-speech') {
            showMessage("We didn't hear anything. Tap the mic and try again.", 'error');
        } else if (event.error !== 'aborted') {
            showMessage('Voice search did not work. Please type your search instead.', 'error');
        }
    };
    recognition.onend = () => {
        activeVoiceSearch = null;
        button.classList.remove('listening');
        button.setAttribute('aria-pressed', 'false');
        input.placeholder = 'Search products, vendors, categories…';
    };
    try {
        recognition.start();
    } catch {
        activeVoiceSearch = null;
        button.classList.remove('listening');
    }
}

async function renderCustomerProducts() {
    const [productsResult, vendorsResult] = await Promise.all([
        supabase.from('products')
            .select('id, vendor_id, name, unit, selling_price, current_stock, description, image_url, category')
            .eq('is_active', true)
            .order('name')
            .limit(1000),
        supabase.from('customer_vendor_directory')
            .select('id, business_name, address')
    ]);
    const failedResult = [productsResult, vendorsResult].find(result => result.error);
    if (failedResult) {
        renderLayout(`<p class="error-text">${escapeHtml(readableError(failedResult.error))}</p>`);
        return;
    }
    const vendorsById = new Map((vendorsResult.data || []).map(vendor => [vendor.id, vendor]));
    const products = (productsResult.data || [])
        .filter(product => vendorsById.has(product.vendor_id))
        .map(product => ({ ...product, vendorName: vendorsById.get(product.vendor_id).business_name }));
    const categories = [...products.reduce((counts, product) => {
        if (product.category) counts.set(product.category, (counts.get(product.category) || 0) + 1);
        return counts;
    }, new Map()).entries()].sort((first, second) => second[1] - first[1]).map(([name]) => name);
    if (customerCategoryFilter && !categories.includes(customerCategoryFilter)) customerCategoryFilter = '';

    const visibleProducts = () => products.filter(product =>
        (!customerCategoryFilter || product.category === customerCategoryFilter)
        && productMatches(product, customerSearchText)
    );

    const cardMarkup = product => {
        const line = cart.items[product.id];
        const outOfStock = Number(product.current_stock) <= 0;
        return `<article class="product-card ${outOfStock ? 'out-of-stock' : ''}">
            <div class="product-image-wrap">
                ${productImageMarkup(product)}
                ${outOfStock ? '<span class="product-badge">Out of stock</span>' : ''}
            </div>
            <div class="product-card-body">
                <strong class="product-name">${escapeHtml(product.name)}</strong>
                <span class="product-vendor">${iconSvg('vendors')}<span>${escapeHtml(product.vendorName)}</span></span>
                <span class="product-unit">${escapeHtml(product.unit)}${product.category ? ` · ${escapeHtml(product.category)}` : ''}</span>
                ${product.description ? `<p class="product-description">${escapeHtml(product.description)}</p>` : ''}
                <div class="product-price-row">
                    <strong>${formatMoney(product.selling_price)}</strong>
                    ${line
                        ? quantityControlMarkup(product.id, line.qty)
                        : `<button class="add-button" type="button" data-add-product="${product.id}" ${outOfStock ? 'disabled' : ''}>Add</button>`}
                </div>
                <button class="buy-now-button" type="button" data-buy-now="${product.id}" ${outOfStock ? 'disabled' : ''}>Buy now</button>
            </div>
        </article>`;
    };

    renderLayout(`
        <div class="section-heading">
            <div>
                <h1>Products</h1>
                <p class="muted">Search every vendor in one place. Orders are delivered from tomorrow.</p>
            </div>
        </div>
        <div id="message" class="message" hidden></div>
        <div class="search-bar">
            <span class="search-icon">${iconSvg('search')}</span>
            <input id="productSearch" type="search" inputmode="search" enterkeyhint="search" autocomplete="off"
                placeholder="Search products, vendors, categories…" value="${escapeHtml(customerSearchText)}" aria-label="Search products">
            <button id="clearSearch" class="search-clear" type="button" aria-label="Clear search" ${customerSearchText ? '' : 'hidden'}>✕</button>
            <button id="voiceSearch" class="search-mic" type="button" aria-label="Search by voice" aria-pressed="false">${iconSvg('mic')}</button>
        </div>
        ${categories.length ? `<div class="category-row" role="tablist" aria-label="Categories">
            <button class="category-pill ${customerCategoryFilter ? '' : 'active'}" type="button" data-category="">All</button>
            ${categories.map(category => `<button class="category-pill ${customerCategoryFilter === category ? 'active' : ''}" type="button" data-category="${escapeHtml(category)}">${escapeHtml(category)}</button>`).join('')}
        </div>` : ''}
        <p id="resultCount" class="muted result-count"></p>
        <div id="productGrid" class="product-grid"></div>
        <div id="cartBarSlot"></div>
    `);

    const grid = document.getElementById('productGrid');
    const searchInput = document.getElementById('productSearch');
    const refreshGrid = () => {
        const results = visibleProducts();
        document.getElementById('resultCount').textContent = customerSearchText || customerCategoryFilter
            ? `${results.length} ${results.length === 1 ? 'result' : 'results'}`
            : `${products.length} ${products.length === 1 ? 'product' : 'products'} from ${vendorsById.size} ${vendorsById.size === 1 ? 'vendor' : 'vendors'}`;
        grid.innerHTML = results.length
            ? results.map(cardMarkup).join('')
            : `<div class="panel product-empty"><p class="muted">${products.length
                ? 'No products match your search. Try a different word or clear the filters.'
                : 'No vendors have added products yet. Please check back soon.'}</p></div>`;
        document.getElementById('cartBarSlot').innerHTML = cartBarMarkup();
        document.getElementById('openCartButton')?.addEventListener('click', () => {
            selectedSection = 'cart';
            renderDashboard();
        });
        updateCartBadge();
    };
    refreshGrid();

    const onSearch = () => {
        customerSearchText = searchInput.value.trim();
        document.getElementById('clearSearch').hidden = !customerSearchText;
        refreshGrid();
    };
    searchInput.addEventListener('input', onSearch);
    document.getElementById('clearSearch').addEventListener('click', () => {
        searchInput.value = '';
        onSearch();
        searchInput.focus();
    });
    document.getElementById('voiceSearch').addEventListener('click', event => {
        startVoiceSearch(event.currentTarget, searchInput, onSearch);
    });
    document.querySelectorAll('[data-category]').forEach(pill => {
        pill.addEventListener('click', () => {
            customerCategoryFilter = pill.dataset.category;
            document.querySelectorAll('[data-category]').forEach(other =>
                other.classList.toggle('active', other.dataset.category === customerCategoryFilter));
            refreshGrid();
        });
    });

    grid.addEventListener('click', event => {
        const addButton = event.target.closest('[data-add-product]');
        const qtyButton = event.target.closest('[data-qty-change]');
        const buyButton = event.target.closest('[data-buy-now]');
        if (addButton) {
            const product = products.find(item => item.id === addButton.dataset.addProduct);
            if (product) addToCart(product, product.vendorName);
            refreshGrid();
        } else if (qtyButton) {
            changeCartQuantity(qtyButton.dataset.productId, Number(qtyButton.dataset.qtyChange));
            refreshGrid();
        } else if (buyButton) {
            const product = products.find(item => item.id === buyButton.dataset.buyNow);
            if (product) openBuyNow(product, refreshGrid);
        }
    });
}

// ----- checkout (used by the cart page and "Buy now") -----

function bindGpsButton(buttonId, latitudeId, longitudeId, statusId) {
    const button = document.getElementById(buttonId);
    bindGpsButtonIn(document, '#' + buttonId, '#' + latitudeId, '#' + longitudeId, '#' + statusId,
        message => showMessage(message, 'error'));
    return button;
}

function bindGpsButtonIn(root, buttonSelector, latitudeSelector, longitudeSelector, statusSelector, onError) {
    const button = root.querySelector(buttonSelector);
    button.addEventListener('click', () => {
        const status = root.querySelector(statusSelector);
        if (!navigator.geolocation) {
            onError('This browser does not support GPS location.');
            return;
        }
        button.disabled = true;
        button.textContent = 'Finding location…';
        navigator.geolocation.getCurrentPosition(position => {
            root.querySelector(latitudeSelector).value = String(position.coords.latitude);
            root.querySelector(longitudeSelector).value = String(position.coords.longitude);
            status.innerHTML = `GPS location saved: ${position.coords.latitude.toFixed(6)}, ${position.coords.longitude.toFixed(6)} · <a href="${escapeHtml(googleMapsLink(position.coords.latitude, position.coords.longitude))}" target="_blank" rel="noopener noreferrer">Check on Google Maps</a>`;
            button.disabled = false;
            button.textContent = 'Refresh GPS location';
        }, error => {
            button.disabled = false;
            button.textContent = 'Use current GPS location';
            onError(error.message || 'Could not access GPS location. Check browser permissions.');
        }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
    });
}

// Connects the signed-in customer to a vendor the first time they order from it.
async function ensureCustomerForVendor(vendorId, name) {
    const existing = customerRecordFor(vendorId);
    if (existing) return existing.id;
    const { data: customerId, error } = await supabase.rpc('connect_to_vendor', {
        p_vendor_id: vendorId,
        p_name: name || null
    });
    if (error) throw error;
    const { data: records } = await supabase
        .from('customers')
        .select('id, name, phone, vendor_id, vendors(id, business_name, business_description, phone, upi_id, bank_account_name, bank_account_number, bank_ifsc, razorpay_enabled)')
        .eq('auth_user_id', currentUser.id);
    if (records) currentCustomerRecords = records;
    return customerId;
}

// Saves the chosen delivery address for this vendor if it is not there yet.
async function ensureLocationForVendor(customerId, vendorId, address) {
    const { data: rows, error } = await supabase.from('customer_locations')
        .select('id, address, latitude, longitude')
        .eq('customer_id', customerId)
        .eq('vendor_id', vendorId);
    if (error) throw error;
    const same = (rows || []).find(row =>
        row.address === address.address
        && Math.abs(Number(row.latitude) - address.latitude) < 0.00001
        && Math.abs(Number(row.longitude) - address.longitude) < 0.00001);
    if (same) return same.id;
    const { data, error: insertError } = await supabase.from('customer_locations').insert({
        vendor_id: vendorId,
        customer_id: customerId,
        label: address.label,
        address: address.address,
        latitude: address.latitude,
        longitude: address.longitude
    }).select('id').single();
    if (insertError) throw insertError;
    return data.id;
}

async function loadAddressBook() {
    const customerIds = currentCustomerRecords.map(record => record.id);
    if (!customerIds.length) return [];
    const { data, error } = await supabase.from('customer_locations')
        .select('label, address, latitude, longitude')
        .in('customer_id', customerIds)
        .order('created_at', { ascending: false });
    if (error) throw error;
    const seen = new Set();
    return (data || []).filter(row => {
        const key = `${row.address}|${Number(row.latitude).toFixed(5)}|${Number(row.longitude).toFixed(5)}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    }).map(row => ({
        label: row.label,
        address: row.address,
        latitude: Number(row.latitude),
        longitude: Number(row.longitude)
    }));
}

// Renders the order form into `container`. `source` supplies the lines and
// handles quantity changes, so the same form serves the cart and "Buy now".
async function renderCheckoutPanel(container, source) {
    const minimumDate = tomorrowDateString();
    let addressBook = [];
    try {
        addressBook = await loadAddressBook();
    } catch (error) {
        container.innerHTML = `<p class="error-text">${escapeHtml(readableError(error))}</p>`;
        return;
    }
    const needsName = !currentCustomerRecords.length;
    const defaultName = currentUser.user_metadata?.full_name || currentUser.user_metadata?.name || '';

    const draw = () => {
        const lines = source.getLines();
        if (!lines.length) {
            source.onEmpty();
            return;
        }
        const groups = groupLinesByVendor(lines);
        const total = groups.reduce((sum, group) => sum + group.subtotal, 0);
        const previousDate = container.querySelector('#checkoutDate')?.value || minimumDate;
        const previousRepeat = container.querySelector('#checkoutRepeat')?.checked || false;
        const previousAddress = container.querySelector('#checkoutAddress')?.value || '0';
        const previousName = container.querySelector('#checkoutName')?.value ?? defaultName;
        const newOpen = container.querySelector('#newAddressBox') ? !container.querySelector('#newAddressBox').hidden : !addressBook.length;
        const keep = ['newAddressLabel', 'newAddressText', 'newAddressLat', 'newAddressLng'].reduce((values, id) => {
            values[id] = container.querySelector('#' + id)?.value || '';
            return values;
        }, {});

        container.innerHTML = `
            ${groups.length > 1 ? `<div class="vendor-notice" role="note">
                <strong>${groups.length} vendors in your cart</strong>
                <p>Each vendor delivers separately, so you will get ${groups.length} orders and ${groups.length} separate bills.</p>
            </div>` : ''}
            <div id="checkoutMessage" class="message" hidden></div>
            <div class="bill-groups">
                ${groups.map((group, index) => `
                    <section class="bill-group">
                        <header>
                            <div><span class="bill-tag">Bill ${index + 1}</span><strong>${escapeHtml(group.vendorName)}</strong></div>
                            <strong class="bill-subtotal">${formatMoney(group.subtotal)}</strong>
                        </header>
                        ${group.lines.map(line => `
                            <div class="checkout-line">
                                ${productImageMarkup(line.product, 'checkout-thumb')}
                                <div class="checkout-line-info">
                                    <strong>${escapeHtml(line.product.name)}</strong>
                                    <span>${formatMoney(line.product.price)} / ${escapeHtml(line.product.unit)}</span>
                                </div>
                                ${quantityControlMarkup(line.product.id, line.qty)}
                                <div class="checkout-line-end">
                                    <strong class="checkout-line-total">${formatMoney(line.qty * line.product.price)}</strong>
                                    <button type="button" class="line-remove" data-remove-product="${line.product.id}" aria-label="Remove ${escapeHtml(line.product.name)}" title="Remove">${iconSvg('trash')}</button>
                                </div>
                            </div>`).join('')}
                    </section>`).join('')}
            </div>
            <div class="checkout-total"><span>${groups.length > 1 ? `Total of ${groups.length} bills` : 'Total'}</span><strong>${formatMoney(total)}</strong></div>
            <form id="checkoutForm" class="checkout-form">
                ${needsName ? `<label>Your name<input id="checkoutName" value="${escapeHtml(previousName)}" autocomplete="name" placeholder="So the vendor knows who is ordering" required></label>` : ''}
                <label>Delivery date
                    <input id="checkoutDate" type="date" min="${minimumDate}" value="${escapeHtml(previousDate)}" required>
                </label>
                <p class="form-hint">Orders can only be placed for tomorrow or later, not for the same day.</p>
                <label class="order-repeat-option">
                    <input id="checkoutRepeat" type="checkbox" ${previousRepeat ? 'checked' : ''}>
                    Repeat every day from the selected date (routine order)
                </label>
                ${addressBook.length ? `<label>Delivery address
                    <select id="checkoutAddress">
                        ${addressBook.map((address, index) => `<option value="${index}" ${String(index) === previousAddress ? 'selected' : ''}>${escapeHtml(address.label)} · ${escapeHtml(address.address)}</option>`).join('')}
                        <option value="new" ${previousAddress === 'new' ? 'selected' : ''}>+ Add a new address</option>
                    </select>
                </label>` : ''}
                <div id="newAddressBox" class="new-location-box" ${newOpen || previousAddress === 'new' ? '' : 'hidden'}>
                    <label>Address name<input id="newAddressLabel" value="${escapeHtml(keep.newAddressLabel)}" placeholder="Home, shop, etc."></label>
                    <label>Delivery address<textarea id="newAddressText" placeholder="Street, area, city">${escapeHtml(keep.newAddressText)}</textarea></label>
                    <input id="newAddressLat" type="hidden" value="${escapeHtml(keep.newAddressLat)}">
                    <input id="newAddressLng" type="hidden" value="${escapeHtml(keep.newAddressLng)}">
                    <button id="newAddressGps" class="secondary-button" type="button">${keep.newAddressLat ? 'Refresh GPS location' : 'Use current GPS location'}</button>
                    <p id="newAddressStatus" class="form-hint">${keep.newAddressLat ? 'GPS location saved.' : 'Allow location access to save an accurate map pin.'}</p>
                </div>
                <button id="placeOrderButton" class="primary-button" type="submit">${groups.length > 1 ? `Place ${groups.length} orders · ${formatMoney(total)}` : `Place order · ${formatMoney(total)}`}</button>
            </form>`;

        const showMessageHere = (text, type = 'error') => {
            const box = container.querySelector('#checkoutMessage');
            box.textContent = text;
            box.className = `message ${type}`;
            box.hidden = false;
            box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        };

        container.querySelectorAll('[data-qty-change]').forEach(button => {
            button.addEventListener('click', () => {
                source.change(button.dataset.productId, Number(button.dataset.qtyChange));
                draw();
            });
        });
        container.querySelectorAll('[data-remove-product]').forEach(button => {
            button.addEventListener('click', () => {
                source.remove(button.dataset.removeProduct);
                draw();
            });
        });
        const addressSelect = container.querySelector('#checkoutAddress');
        const newBox = container.querySelector('#newAddressBox');
        addressSelect?.addEventListener('change', () => { newBox.hidden = addressSelect.value !== 'new'; });
        bindGpsButtonIn(container, '#newAddressGps', '#newAddressLat', '#newAddressLng', '#newAddressStatus', showMessageHere);

        container.querySelector('#checkoutForm').addEventListener('submit', async event => {
            event.preventDefault();
            const date = container.querySelector('#checkoutDate').value;
            if (!date || date < tomorrowDateString()) {
                showMessageHere('Orders cannot be placed for the same day. Choose tomorrow or a later date.');
                return;
            }
            let address;
            if (addressSelect && addressSelect.value !== 'new') {
                address = addressBook[Number(addressSelect.value)];
            } else {
                const label = container.querySelector('#newAddressLabel').value.trim();
                const text = container.querySelector('#newAddressText').value.trim();
                const latitude = Number(container.querySelector('#newAddressLat').value);
                const longitude = Number(container.querySelector('#newAddressLng').value);
                if (!label || !text) {
                    showMessageHere('Enter a name and the delivery address.');
                    return;
                }
                if (!container.querySelector('#newAddressLat').value || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
                    showMessageHere('Tap "Use current GPS location" so the vendor can find you.');
                    return;
                }
                address = { label, address: text, latitude, longitude };
            }
            const name = container.querySelector('#checkoutName')?.value.trim() || '';
            if (needsName && !name) {
                showMessageHere('Enter your name.');
                return;
            }
            const repeats = container.querySelector('#checkoutRepeat').checked;

            if (groups.length > 1) {
                const choice = await showPopup({
                    type: 'info',
                    sound: false,
                    title: `${groups.length} vendors, ${groups.length} bills`,
                    message: `Your cart has products from ${groups.length} vendors, so they will deliver separately and bill you separately: ${groups.map(group => `${group.vendorName} ${formatMoney(group.subtotal)}`).join(', ')}. Total ${formatMoney(total)}.`,
                    actions: [
                        { id: 'back', label: 'Review cart', variant: 'secondary' },
                        { id: 'go', label: `Place ${groups.length} orders`, variant: 'primary' }
                    ]
                });
                if (choice !== 'go') return;
            }

            const button = container.querySelector('#placeOrderButton');
            button.disabled = true;
            button.textContent = 'Placing your order…';
            showBusy(groups.length > 1 ? 'Placing your orders…' : 'Placing your order…');
            const placed = [];
            const failed = [];
            try {
                for (const group of groups) {
                    try {
                        const customerId = await ensureCustomerForVendor(group.vendorId, name);
                        const locationId = await ensureLocationForVendor(customerId, group.vendorId, address);
                        const { error } = await supabase.rpc(
                            repeats ? 'create_customer_order_schedule' : 'place_customer_order',
                            {
                                p_vendor_id: group.vendorId,
                                p_location_id: locationId,
                                ...(repeats ? { p_starts_on: date } : { p_scheduled_for: date }),
                                p_items: group.lines.map(line => ({ product_id: line.product.id, quantity: line.qty }))
                            }
                        );
                        if (error) throw error;
                        if (repeats) {
                            await supabase.rpc('materialize_customer_orders', {
                                p_vendor_id: group.vendorId,
                                p_order_date: date
                            });
                        }
                        placed.push(group);
                    } catch (error) {
                        failed.push({ group, message: readableError(error) });
                    }
                }
            } finally {
                hideBusy();
            }

            if (placed.length) source.onPlaced(placed);
            if (!placed.length) {
                button.disabled = false;
                button.textContent = 'Try again';
                showMessageHere(failed[0]?.message || 'Your order could not be placed.');
                return;
            }
            const placedText = placed.map(group => `${group.vendorName} ${formatMoney(group.subtotal)}`).join(', ');
            customerOrderTab = 'pending';
            selectedSection = 'orders';
            await renderDashboard();
            showPopup({
                type: failed.length ? 'warning' : 'success',
                title: failed.length ? 'Some orders were placed' : (repeats ? 'Daily routine created!' : 'Order placed!'),
                message: `${placed.length === 1 ? 'Your order' : `${placed.length} orders`} for ${date}: ${placedText}.`
                    + (failed.length ? ` Not placed: ${failed.map(item => `${item.group.vendorName} (${item.message})`).join('; ')}. They are still in your cart.` : ' You will be notified when they are accepted.'),
                autoClose: failed.length ? 0 : 6000
            });
        });
    };
    draw();
}

function openBuyNow(product, onClose) {
    let lines = [{ product: productSnapshot(product, product.vendorName), qty: quantityStep(product.unit) }];
    const backdrop = document.createElement('div');
    backdrop.className = 'sheet-backdrop';
    backdrop.innerHTML = `
        <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="checkoutTitle">
            <div class="sheet-handle" aria-hidden="true"></div>
            <div class="sheet-header">
                <div><h2 id="checkoutTitle">Buy now</h2><p class="muted">${escapeHtml(product.vendorName)}</p></div>
                <button id="closeCheckout" class="icon-button" type="button" aria-label="Close">✕</button>
            </div>
            <div id="buyNowBody"></div>
        </div>`;
    document.body.append(backdrop);
    document.body.classList.add('sheet-open');
    const close = () => {
        backdrop.remove();
        document.body.classList.remove('sheet-open');
        document.removeEventListener('keydown', onKey);
        onClose?.();
    };
    const onKey = event => { if (event.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    backdrop.addEventListener('click', event => { if (event.target === backdrop) close(); });
    backdrop.querySelector('#closeCheckout').addEventListener('click', close);
    renderCheckoutPanel(backdrop.querySelector('#buyNowBody'), {
        getLines: () => lines,
        change: (productId, direction) => {
            const line = lines.find(item => item.product.id === productId);
            if (!line) return;
            line.qty = Math.round((line.qty + direction * quantityStep(line.product.unit)) * 100) / 100;
            lines = lines.filter(item => item.qty > 0);
        },
        remove: productId => { lines = lines.filter(item => item.product.id !== productId); },
        onEmpty: close,
        onPlaced: () => close()
    });
}

async function renderCustomerCart() {
    if (!cartCount()) {
        renderLayout(`
            <div class="section-heading"><div><h1>Cart</h1><p class="muted">Your cart is empty.</p></div></div>
            <div class="panel empty-state">
                <span class="empty-icon">${iconSvg('cart')}</span>
                <p>Add products from any vendor and check out in one go.</p>
                <button id="browseProducts" class="primary-button" type="button">Browse products</button>
            </div>
        `);
        document.getElementById('browseProducts').addEventListener('click', () => {
            selectedSection = 'products';
            renderDashboard();
        });
        return;
    }
    renderLayout(`
        <div class="section-heading">
            <div>
                <h1>Cart</h1>
                <p class="muted">Review your items, then place your order for tomorrow or later.</p>
            </div>
            <button id="clearCartButton" class="text-button" type="button">Clear cart</button>
        </div>
        <section class="panel"><div id="cartBody"></div></section>
    `);
    document.getElementById('clearCartButton').addEventListener('click', async () => {
        const choice = await showPopup({
            type: 'warning',
            sound: false,
            title: 'Clear your cart?',
            message: 'All items will be removed from your cart.',
            actions: [
                { id: 'keep', label: 'Keep items', variant: 'secondary' },
                { id: 'clear', label: 'Clear cart', variant: 'primary' }
            ]
        });
        if (choice !== 'clear') return;
        clearCart();
        renderCustomerCart();
    });
    renderCheckoutPanel(document.getElementById('cartBody'), {
        getLines: cartLines,
        change: changeCartQuantity,
        remove: productId => { delete cart.items[productId]; persistCart(); },
        onEmpty: () => renderCustomerCart(),
        onPlaced: placed => {
            placed.forEach(group => group.lines.forEach(line => { delete cart.items[line.product.id]; }));
            persistCart();
        }
    });
}

function orderPaymentBadge(order) {
    const sale = order.sales;
    if (order.status === 'cancelled') return '';
    if (!sale) {
        return `<span class="payment-badge unpaid">${iconSvg('unpaid', 'payment-badge-icon')}<span>Unpaid · billed on delivery</span></span>`;
    }
    const status = Number(sale.paid_amount) >= Number(sale.total_amount) && Number(sale.total_amount) > 0
        ? { label: 'Paid', className: 'paid', icon: 'paymentPaid' }
        : Number(sale.paid_amount) > 0
            ? { label: 'Partially paid', className: 'partial', icon: 'payments' }
            : { label: 'Unpaid', className: 'unpaid', icon: 'unpaid' };
    return `<span class="payment-badge ${status.className}">${iconSvg(status.icon, 'payment-badge-icon')}<span>${status.label}</span></span>`;
}

async function renderCustomerOrders() {
    const customerIds = currentCustomerRecords.map(customer => customer.id);
    const vendorIds = [...new Set(currentCustomerRecords.map(customer => customer.vendor_id))];
    if (!customerIds.length || !vendorIds.length) {
        renderLayout(`
            <div class="section-heading"><div><h1>Orders</h1><p class="muted">Your orders will appear here.</p></div></div>
            <div class="panel empty-state">
                <span class="empty-icon">${iconSvg('orders')}</span>
                <p>You have no orders yet.</p>
                <button id="startShopping" class="primary-button" type="button">Start shopping</button>
            </div>
        `);
        document.getElementById('startShopping').addEventListener('click', () => {
            selectedSection = 'products';
            renderDashboard();
        });
        return;
    }

    // Open routine orders for tomorrow so they show up with the other orders.
    const tomorrow = tomorrowDateString();
    await Promise.all(vendorIds.map(vendorId => supabase.rpc('materialize_customer_orders', {
        p_vendor_id: vendorId,
        p_order_date: tomorrow
    })));

    const [locationsResult, ordersResult, schedulesResult] = await Promise.all([
        supabase.from('customer_locations')
            .select('id, vendor_id, customer_id, label, address, latitude, longitude, vendors(business_name)')
            .in('customer_id', customerIds)
            .order('created_at', { ascending: false }),
        supabase.from('customer_orders')
            .select('id, vendor_id, customer_id, scheduled_for, location_label, location_address, latitude, longitude, status, sale_id, created_at, vendors(business_name), customer_order_items(quantity, unit_price, total_amount, products(name, unit, image_url)), sales(id, total_amount, paid_amount, payment_status)')
            .in('customer_id', customerIds)
            .order('scheduled_for', { ascending: false })
            .limit(150),
        supabase.from('customer_order_schedules')
            .select('id, vendor_id, customer_id, starts_on, active, vendors(business_name), customer_locations(label, address), customer_order_schedule_items(quantity, unit_price, products(name, unit))')
            .in('customer_id', customerIds)
            .order('starts_on')
    ]);
    const failedResult = [locationsResult, ordersResult, schedulesResult].find(result => result.error);
    if (failedResult) {
        renderLayout(`<p class="error-text">${escapeHtml(readableError(failedResult.error))}</p>`);
        return;
    }

    const locations = locationsResult.data || [];
    const orders = ordersResult.data || [];
    const schedules = schedulesResult.data || [];
    const businesses = linkedBusinesses();
    let editingLocationId = null;

    const tabs = [
        ['pending', 'Pending', order => ['pending', 'accepted'].includes(order.status)],
        ['completed', 'Completed', order => order.status === 'completed'],
        ['cancelled', 'Cancelled', order => order.status === 'cancelled']
    ];
    const activeTab = tabs.find(([id]) => id === customerOrderTab) || tabs[0];
    const visibleOrders = orders.filter(activeTab[2]);

    const orderCard = order => {
        const total = (order.customer_order_items || []).reduce((sum, item) => sum + Number(item.total_amount), 0);
        const sale = order.sales;
        const due = sale ? Math.max(0, Number(sale.total_amount) - Number(sale.paid_amount)) : 0;
        const vendorRecord = customerRecordFor(order.vendor_id)?.vendors;
        const payable = sale && due > 0 && order.status === 'completed';
        return `<article class="customer-order-card order-card">
            <div class="sale-card-heading">
                <div><strong>${escapeHtml(order.vendors?.business_name || 'Business')}</strong><span>Delivery ${escapeHtml(order.scheduled_for)} · ${escapeHtml(order.location_label)}</span></div>
                ${orderStatusMarkup(order.status)}
            </div>
            <ul class="order-item-list">${(order.customer_order_items || []).map(item => `
                <li>${productImageMarkup(item.products, 'order-thumb')}<span>${escapeHtml(item.products?.name || 'Product')} · ${formatQuantity(item.quantity)} ${escapeHtml(item.products?.unit || '')} × ${formatMoney(item.unit_price)}</span></li>
            `).join('')}</ul>
            <div class="customer-order-footer">
                <strong>${formatMoney(total)}</strong>
                ${orderPaymentBadge(order)}
            </div>
            ${payable ? `
                <p class="bill-due">Due: <strong>${formatMoney(due)}</strong></p>
                ${vendorRecord?.razorpay_enabled
                    ? `<button class="primary-button razorpay-pay-button" type="button" data-pay-bill="${sale.id}" data-vendor-id="${order.vendor_id}">Pay ${formatMoney(due)} with UPI</button>`
                    : '<p class="form-hint">This business has not enabled online payments. Use the Payment tab to pay directly.</p>'}
            ` : ''}
            ${!sale && order.status !== 'cancelled' ? '<p class="form-hint">You can pay as soon as the order is delivered and the bill is created.</p>' : ''}
            <a class="text-button" href="${escapeHtml(googleMapsLink(order.latitude, order.longitude, order.location_address))}" target="_blank" rel="noopener noreferrer">Open location in Google Maps</a>
        </article>`;
    };

    renderLayout(`
        <div class="section-heading">
            <div>
                <h1>Orders</h1>
                <p class="muted">Track your orders and their payment status.</p>
            </div>
        </div>
        <div id="message" class="message" hidden></div>
        <div class="tabs order-tabs" role="tablist">
            ${tabs.map(([id, label, filter]) => `<button class="tab ${id === activeTab[0] ? 'active' : ''}" type="button" role="tab" aria-selected="${id === activeTab[0]}" data-order-tab="${id}">${label} (${orders.filter(filter).length})</button>`).join('')}
        </div>
        ${visibleOrders.length
            ? `<div class="customer-order-list">${visibleOrders.map(orderCard).join('')}</div>`
            : `<div class="panel"><p class="muted">No ${activeTab[1].toLowerCase()} orders.</p></div>`}

        <section class="panel">
            <h3>Daily routines</h3>
            ${schedules.length ? `<div class="customer-order-list">${schedules.map(schedule => `
                <article class="customer-order-card">
                    <div class="sale-card-heading">
                        <div><strong>${escapeHtml(schedule.vendors?.business_name || 'Business')}</strong><span>Every day from ${escapeHtml(schedule.starts_on)} · ${escapeHtml(schedule.customer_locations?.label || 'Delivery location')}</span></div>
                        ${orderStatusMarkup(schedule.active ? 'active' : 'cancelled')}
                    </div>
                    <ul>${(schedule.customer_order_schedule_items || []).map(item => `
                        <li>${escapeHtml(item.products?.name || 'Product')} · ${formatQuantity(item.quantity)} ${escapeHtml(item.products?.unit || '')} × ${formatMoney(item.unit_price)}</li>
                    `).join('')}</ul>
                    ${schedule.active ? `<button class="text-button" type="button" data-cancel-order-schedule="${schedule.id}">Stop daily orders</button>` : ''}
                </article>
            `).join('')}</div>` : '<p class="muted">No daily order routines. Tick “Repeat every day” at checkout to create one.</p>'}
        </section>

        <details class="panel location-panel">
            <summary><h3>Saved delivery locations (${locations.length})</h3></summary>
            <p class="form-hint">Location edits apply to future orders. Existing orders keep the pin saved when they were placed.</p>
            ${locations.length ? `<div class="customer-order-list">${locations.map(location => `
                <article class="customer-order-card saved-location-card">
                    <div><strong>${escapeHtml(location.label)}</strong><span>${escapeHtml(location.vendors?.business_name || '')} · ${escapeHtml(location.address)}</span></div>
                    <div class="customer-order-footer">
                        <a class="text-button" href="${escapeHtml(googleMapsLink(location.latitude, location.longitude, location.address))}" target="_blank" rel="noopener noreferrer">Open in Google Maps</a>
                        <button class="secondary-button" type="button" data-edit-location="${location.id}">Edit location</button>
                    </div>
                </article>
            `).join('')}</div>` : '<p class="muted">No saved delivery locations yet. You can add one while checking out.</p>'}
            <form id="customerLocationForm" class="settings-form">
                <h3>Add or edit a location</h3>
                <div class="form-grid">
                    <label>Business
                        <select id="locationVendor" required>
                            ${businesses.map(business => `<option value="${business.id}">${escapeHtml(business.name)}</option>`).join('')}
                        </select>
                    </label>
                    <label>Location name<input id="locationLabel" required placeholder="Home, shop, etc."></label>
                    <label class="form-grid-full">Delivery address<textarea id="locationAddress" required placeholder="Street, area, city"></textarea></label>
                </div>
                <input id="locationLatitude" type="hidden">
                <input id="locationLongitude" type="hidden">
                <button id="useCurrentLocation" class="secondary-button" type="button">Use current GPS location</button>
                <p id="locationCoordinates" class="form-hint">Allow location access to save an accurate map pin.</p>
                <button id="cancelLocationEdit" class="secondary-button" type="button" hidden>Cancel edit</button>
                <button class="primary-button" type="submit">Save location</button>
            </form>
        </details>
    `);

    document.querySelectorAll('[data-order-tab]').forEach(button => {
        button.addEventListener('click', () => {
            customerOrderTab = button.dataset.orderTab;
            renderCustomerOrders();
        });
    });
    document.querySelectorAll('[data-pay-bill]').forEach(button => {
        button.addEventListener('click', () => startRazorpayPayment(
            button.dataset.vendorId,
            [button.dataset.payBill],
            button
        ));
    });
    document.querySelectorAll('[data-cancel-order-schedule]').forEach(button => {
        button.addEventListener('click', async () => {
            const { error } = await supabase.rpc('cancel_customer_order_schedule', {
                p_schedule_id: button.dataset.cancelOrderSchedule
            });
            if (error) {
                showMessage(readableError(error), 'error');
                return;
            }
            await renderCustomerOrders();
        });
    });

    bindGpsButton('useCurrentLocation', 'locationLatitude', 'locationLongitude', 'locationCoordinates');
    document.querySelectorAll('[data-edit-location]').forEach(button => {
        button.addEventListener('click', () => {
            const location = locations.find(item => item.id === button.dataset.editLocation);
            if (!location) return;
            editingLocationId = location.id;
            document.getElementById('locationVendor').value = location.vendor_id;
            document.getElementById('locationVendor').disabled = true;
            document.getElementById('locationLabel').value = location.label;
            document.getElementById('locationAddress').value = location.address;
            document.getElementById('locationLatitude').value = String(location.latitude);
            document.getElementById('locationLongitude').value = String(location.longitude);
            document.getElementById('locationCoordinates').innerHTML = `GPS location: ${Number(location.latitude).toFixed(6)}, ${Number(location.longitude).toFixed(6)} · <a href="${escapeHtml(googleMapsLink(location.latitude, location.longitude, location.address))}" target="_blank" rel="noopener noreferrer">Check on Google Maps</a>`;
            document.getElementById('customerLocationForm').querySelector('[type="submit"]').textContent = 'Update location';
            document.getElementById('cancelLocationEdit').hidden = false;
            document.getElementById('customerLocationForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
    });
    document.getElementById('cancelLocationEdit').addEventListener('click', () => {
        editingLocationId = null;
        const form = document.getElementById('customerLocationForm');
        form.reset();
        document.getElementById('locationVendor').disabled = false;
        document.getElementById('locationLatitude').value = '';
        document.getElementById('locationLongitude').value = '';
        document.getElementById('locationCoordinates').textContent = 'Allow location access to save an accurate map pin.';
        form.querySelector('[type="submit"]').textContent = 'Save location';
        document.getElementById('cancelLocationEdit').hidden = true;
    });
    document.getElementById('customerLocationForm').addEventListener('submit', async event => {
        event.preventDefault();
        const latitude = Number(document.getElementById('locationLatitude').value);
        const longitude = Number(document.getElementById('locationLongitude').value);
        if (!document.getElementById('locationLatitude').value || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
            showMessage('Use GPS location before saving so the map pin is accurate.', 'error');
            return;
        }
        const customer = customerRecordFor(document.getElementById('locationVendor').value);
        if (!customer) {
            showMessage('Choose a linked business before saving this location.', 'error');
            return;
        }
        const locationData = {
            vendor_id: customer.vendor_id,
            customer_id: customer.id,
            label: document.getElementById('locationLabel').value.trim(),
            address: document.getElementById('locationAddress').value.trim(),
            latitude,
            longitude
        };
        const result = editingLocationId
            ? await supabase.from('customer_locations')
                .update(locationData)
                .eq('id', editingLocationId)
                .eq('customer_id', customer.id)
                .eq('vendor_id', customer.vendor_id)
                .select('id')
                .maybeSingle()
            : await supabase.from('customer_locations').insert(locationData);
        const { data: savedLocation, error } = result;
        if (error) {
            showMessage(readableError(error), 'error');
            return;
        }
        if (editingLocationId && !savedLocation) {
            showMessage('This saved location could not be updated. Refresh and try again.', 'error');
            return;
        }
        const wasEditing = Boolean(editingLocationId);
        await renderCustomerOrders();
        showMessage(wasEditing ? 'Delivery location updated.' : 'Delivery location saved with its GPS pin.');
    });
}

// ----- vendor location (used to sort deliveries nearest-first) -----

function distanceKm(from, to) {
    const toRadians = degrees => degrees * Math.PI / 180;
    const earthRadiusKm = 6371;
    const deltaLat = toRadians(to.lat - from.lat);
    const deltaLng = toRadians(to.lng - from.lng);
    const a = Math.sin(deltaLat / 2) ** 2
        + Math.cos(toRadians(from.lat)) * Math.cos(toRadians(to.lat)) * Math.sin(deltaLng / 2) ** 2;
    return 2 * earthRadiusKm * Math.asin(Math.sqrt(a));
}

function formatDistance(km) {
    return km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`;
}

function stopVendorLocationTracking() {
    if (vendorLocationWatch !== null && navigator.geolocation) navigator.geolocation.clearWatch(vendorLocationWatch);
    vendorLocationWatch = null;
}

// Asks for GPS right after a vendor signs in, then keeps the position fresh.
function startVendorLocationTracking() {
    if (!navigator.geolocation || vendorLocationWatch !== null) return;
    vendorLocationState = 'asking';
    vendorLocationWatch = navigator.geolocation.watchPosition(position => {
        const first = !vendorLocation;
        const moved = vendorLocation
            ? distanceKm(vendorLocation, { lat: position.coords.latitude, lng: position.coords.longitude })
            : Infinity;
        vendorLocation = { lat: position.coords.latitude, lng: position.coords.longitude, at: Date.now() };
        vendorLocationState = 'on';
        // Re-sort the orders on the first fix, or after moving about 300 m.
        if ((first || moved > 0.3) && currentRole === 'vendor' && selectedSection === 'orders') renderDailyOrders();
    }, error => {
        vendorLocationState = error.code === 1 ? 'denied' : 'unavailable';
        stopVendorLocationTracking();
        if (currentRole === 'vendor' && selectedSection === 'orders') renderDailyOrders();
    }, { enableHighAccuracy: true, maximumAge: 60000, timeout: 20000 });
}

// Nearest delivery first, then each next stop is the closest to the one before.
function planDeliveryRoute(orders, start) {
    const hasPosition = order => order.latitude != null && order.longitude != null
        && Number.isFinite(Number(order.latitude)) && Number.isFinite(Number(order.longitude));
    const remaining = orders.filter(hasPosition);
    const route = [];
    let current = start;
    while (remaining.length) {
        let bestIndex = 0;
        let bestDistance = Infinity;
        remaining.forEach((order, index) => {
            const distance = distanceKm(current, { lat: Number(order.latitude), lng: Number(order.longitude) });
            if (distance < bestDistance) {
                bestDistance = distance;
                bestIndex = index;
            }
        });
        const [next] = remaining.splice(bestIndex, 1);
        route.push({ order: next, legKm: bestDistance });
        current = { lat: Number(next.latitude), lng: Number(next.longitude) };
    }
    return route;
}

function routeDirectionsLink(start, route) {
    const stops = route.slice(0, 10).map(stop => `${stop.order.latitude},${stop.order.longitude}`);
    if (!stops.length) return '';
    const destination = stops[stops.length - 1];
    const waypoints = stops.slice(0, -1);
    const query = new URLSearchParams({
        api: '1',
        origin: `${start.lat},${start.lng}`,
        destination,
        travelmode: 'driving'
    });
    if (waypoints.length) query.set('waypoints', waypoints.join('|'));
    return `https://www.google.com/maps/dir/?${query.toString()}`;
}

async function renderDailyOrders() {
    const today = localDateString(new Date());
    const isOperationsStaff = currentBusinessRole === 'operations';
    if (!selectedVendorOrdersDate || (isOperationsStaff && selectedVendorOrdersDate !== today)) {
        selectedVendorOrdersDate = today;
    }
    const orderDate = selectedVendorOrdersDate;
    if (orderDate >= today) {
        const { error: materializeError } = await supabase.rpc('materialize_customer_orders', {
            p_vendor_id: currentVendor.id,
            p_order_date: orderDate
        });
        if (materializeError) {
            renderLayout(`<p class="error-text">${escapeHtml(readableError(materializeError))}</p>`);
            return;
        }
    }
    const [ordersResult, stockResult] = await Promise.all([
        supabase.from('customer_orders')
            .select('id, scheduled_for, location_label, location_address, latitude, longitude, status, created_at, customers(name, phone), customer_order_items(quantity, unit_price, total_amount, products(id, name, unit))')
            .eq('vendor_id', currentVendor.id)
            .eq('scheduled_for', orderDate)
            .order('created_at'),
        supabase.from('products')
            .select('id, current_stock')
            .eq('vendor_id', currentVendor.id)
    ]);
    const failedResult = [ordersResult, stockResult].find(result => result.error);
    if (failedResult) {
        renderLayout(`<p class="error-text">${escapeHtml(readableError(failedResult.error))}</p>`);
        return;
    }
    const orders = ordersResult.data || [];
    const stockById = new Map((stockResult.data || []).map(product => [product.id, Number(product.current_stock)]));

    // Everything that still has to be prepared for this date.
    const openOrders = orders.filter(order => ['pending', 'accepted'].includes(order.status));
    const needed = new Map();
    for (const order of openOrders) {
        for (const item of order.customer_order_items || []) {
            const key = item.products?.id || item.products?.name;
            const row = needed.get(key) || {
                id: item.products?.id,
                name: item.products?.name || 'Product',
                unit: item.products?.unit || '',
                quantity: 0,
                orders: 0
            };
            row.quantity += Number(item.quantity);
            row.orders += 1;
            needed.set(key, row);
        }
    }
    const neededRows = [...needed.values()].sort((first, second) => first.name.localeCompare(second.name));

    // Deliveries to make, nearest first, each next stop closest to the one before.
    const route = vendorLocation && openOrders.length ? planDeliveryRoute(openOrders, vendorLocation) : [];
    const routedIds = new Set(route.map(stop => stop.order.id));
    const unrouted = openOrders.filter(order => !routedIds.has(order.id));
    const finished = orders.filter(order => !['pending', 'accepted'].includes(order.status));
    const stopByOrder = new Map(route.map((stop, index) => [stop.order.id, { number: index + 1, legKm: stop.legKm }]));
    const sortedOrders = vendorLocation
        ? [...route.map(stop => stop.order), ...unrouted, ...finished]
        : orders;
    const directionsLink = vendorLocation ? routeDirectionsLink(vendorLocation, route) : '';

    const locationBanner = vendorLocation
        ? `<div class="route-banner on">
            <span>${iconSvg('map')}</span>
            <div><strong>Route from your location</strong><small>${route.length ? `${route.length} ${route.length === 1 ? 'stop' : 'stops'}, nearest first. Each next stop is the closest to the one before.` : 'No open deliveries to route.'}</small></div>
            ${directionsLink ? `<a class="primary-button route-link" href="${escapeHtml(directionsLink)}" target="_blank" rel="noopener noreferrer">Open route</a>` : ''}
        </div>`
        : `<div class="route-banner">
            <span>${iconSvg('map')}</span>
            <div><strong>${vendorLocationState === 'denied' ? 'Location is blocked' : 'Sort deliveries by distance'}</strong>
            <small>${vendorLocationState === 'denied'
                ? 'Allow location for this site in your browser settings, then try again.'
                : vendorLocationState === 'unavailable'
                    ? 'Your location could not be found. Check that GPS is on.'
                    : 'Turn on location to see the nearest deliveries first.'}</small></div>
            <button id="enableLocation" class="secondary-button route-link" type="button">Turn on location</button>
        </div>`;

    renderLayout(`
        <div class="section-heading daily-orders-heading">
            <div>
                <h1>Daily orders</h1>
                <p class="muted">${isOperationsStaff ? 'Today’s orders only.' : 'Customer orders by delivery date, including previous deliveries.'}</p>
            </div>
            ${dateFieldMarkup(
                'vendorOrdersDate', 'Delivery date', orderDate,
                isOperationsStaff ? today : '',
                isOperationsStaff ? today : ''
            )}
        </div>

        ${neededRows.length ? `<section class="panel needed-panel">
            <div class="records-heading">
                <div>
                    <h3>Items to prepare</h3>
                    <p class="muted">Total needed to complete the ${openOrders.length} open ${openOrders.length === 1 ? 'order' : 'orders'} for this date.</p>
                </div>
            </div>
            <div class="needed-list">
                ${neededRows.map(row => {
                    const stock = stockById.get(row.id);
                    const short = Number.isFinite(stock) && stock < row.quantity;
                    return `<div class="needed-row ${short ? 'short' : ''}">
                        <div><strong>${escapeHtml(row.name)}</strong><small>${row.orders} ${row.orders === 1 ? 'order' : 'orders'}</small></div>
                        <div class="needed-qty"><strong>${formatQuantity(row.quantity)} ${escapeHtml(row.unit)}</strong>
                            <small>${Number.isFinite(stock)
                                ? (short ? `In stock ${formatQuantity(stock)} · short by ${formatQuantity(row.quantity - stock)}` : `In stock ${formatQuantity(stock)}`)
                                : ''}</small></div>
                    </div>`;
                }).join('')}
            </div>
        </section>` : ''}

        ${openOrders.length ? locationBanner : ''}

        ${orders.length ? `<div class="customer-order-list">${sortedOrders.map(order => {
            const total = (order.customer_order_items || []).reduce((sum, item) => sum + Number(item.total_amount), 0);
            const stop = stopByOrder.get(order.id);
            const fromYou = vendorLocation && order.latitude != null && Number.isFinite(Number(order.latitude))
                ? distanceKm(vendorLocation, { lat: Number(order.latitude), lng: Number(order.longitude) })
                : null;
            return `<article class="panel vendor-order-card">
                <div class="sale-card-heading">
                    <div>
                        ${stop ? `<span class="stop-tag">Stop ${stop.number}</span>` : ''}
                        <strong>${escapeHtml(order.customers?.name || 'Customer')}</strong>
                        <span>${escapeHtml(order.customers?.phone || '')} · ${escapeHtml(order.location_label)}</span>
                    </div>
                    ${orderStatusMarkup(order.status)}
                </div>
                ${fromYou !== null && ['pending', 'accepted'].includes(order.status)
                    ? `<p class="distance-line">${iconSvg('map')}<span>${formatDistance(fromYou)} from you${stop && stop.number > 1 ? ` · ${formatDistance(stop.legKm)} from the previous stop` : ''}</span></p>`
                    : ''}
                <ul>${(order.customer_order_items || []).map(item => `
                    <li>${escapeHtml(item.products?.name || 'Product')} · ${Number(item.quantity)} ${escapeHtml(item.products?.unit || '')} × ${formatMoney(item.unit_price)}</li>
                `).join('')}</ul>
                <div class="customer-order-footer">
                    <strong>${formatMoney(total)}</strong>
                    <a class="text-button" href="${escapeHtml(googleMapsLink(order.latitude, order.longitude, order.location_address))}" target="_blank" rel="noopener noreferrer">Open delivery location in Google Maps</a>
                </div>
                <div class="order-action-row">
                    ${order.status === 'pending' ? `<button class="secondary-button" type="button" data-order-status="accepted" data-order-id="${order.id}">Accept order</button>` : ''}
                    ${order.status === 'accepted' ? `<button class="primary-button" type="button" data-order-status="completed" data-order-id="${order.id}">Mark delivered</button>` : ''}
                    ${!['completed', 'cancelled'].includes(order.status) ? `<button class="text-button" type="button" data-order-status="cancelled" data-order-id="${order.id}">Cancel</button>` : ''}
                </div>
            </article>`;
        }).join('')}</div>` : '<div class="panel"><p class="muted">No orders are scheduled for this date.</p></div>'}
        <div id="message" class="message" hidden></div>
    `);
    document.getElementById('vendorOrdersDate').addEventListener('change', event => {
        selectedVendorOrdersDate = event.target.value;
        renderDailyOrders();
    });
    document.getElementById('enableLocation')?.addEventListener('click', () => {
        stopVendorLocationTracking();
        vendorLocationState = 'asking';
        startVendorLocationTracking();
    });
    document.querySelectorAll('[data-order-status]').forEach(button => {
        button.addEventListener('click', async () => {
            const { error: updateError } = await supabase.from('customer_orders')
                .update({ status: button.dataset.orderStatus })
                .eq('vendor_id', currentVendor.id)
                .eq('id', button.dataset.orderId);
            if (updateError) {
                showMessage(readableError(updateError), 'error');
                return;
            }
            await renderDailyOrders();
        });
    });
}

function paymentMethodLabel(method) {
    return ({
        razorpay_upi: 'UPI (Razorpay)',
        manual: 'Confirmed by business',
        cash: 'Cash',
        upi: 'UPI'
    })[method] || String(method || 'Payment').replace(/_/g, ' ');
}

async function renderCustomerPayments() {
    const customerIds = currentCustomerRecords.map(customer => customer.id);
    if (!customerIds.length) {
        renderLayout(`
            <div class="section-heading"><div><h1>Payment</h1><p class="muted">Your bills and payments will appear here after your first order.</p></div></div>
            <div class="panel">
                <p>You have no bills yet.</p>
                <button class="primary-button" id="findBusinessButton" type="button">Start shopping</button>
            </div>
        `);
        document.getElementById('findBusinessButton').addEventListener('click', () => {
            selectedSection = 'products';
            renderDashboard();
        });
        return;
    }

    const { data: sales, error } = await supabase
        .from('sales')
        .select('id, vendor_id, sale_date, total_amount, paid_amount, payment_status, vendors(business_name, upi_id, phone, bank_account_name, bank_account_number, bank_ifsc, razorpay_enabled), sale_items(quantity, unit_price, total_amount, products(name, unit))')
        .in('customer_id', customerIds)
        .order('sale_date', { ascending: false });
    if (error) {
        renderLayout(`<p class="error-text">${escapeHtml(readableError(error))}</p>`);
        return;
    }

    const allSales = sales || [];
    const dueOf = sale => Math.max(0, Number(sale.total_amount) - Number(sale.paid_amount));
    const businesses = linkedBusinesses();
    const dueByVendor = new Map();
    for (const sale of allSales) {
        if (!dueOf(sale)) continue;
        dueByVendor.set(sale.vendor_id, (dueByVendor.get(sale.vendor_id) || 0) + dueOf(sale));
    }
    if (!businesses.some(business => business.id === selectedPayVendorId)) {
        selectedPayVendorId = [...dueByVendor.keys()][0] || businesses[0]?.id || '';
    }
    const vendorId = selectedPayVendorId;
    const vendor = customerRecordFor(vendorId)?.vendors
        || allSales.find(sale => sale.vendor_id === vendorId)?.vendors
        || {};
    const pendingSales = allSales.filter(sale => sale.vendor_id === vendorId && dueOf(sale) > 0);
    const totalDue = pendingSales.reduce((total, sale) => total + dueOf(sale), 0);

    // Payment history for this customer's bills (chunked to keep URLs short).
    const paidSaleIds = allSales.filter(sale => Number(sale.paid_amount) > 0).map(sale => sale.id);
    const history = [];
    for (let index = 0; index < paidSaleIds.length; index += 80) {
        const { data, error: historyError } = await supabase.from('payments')
            .select('id, sale_id, amount, payment_method, paid_at')
            .in('sale_id', paidSaleIds.slice(index, index + 80))
            .order('paid_at', { ascending: false });
        if (historyError) {
            renderLayout(`<p class="error-text">${escapeHtml(readableError(historyError))}</p>`);
            return;
        }
        history.push(...(data || []));
    }
    history.sort((first, second) => new Date(second.paid_at) - new Date(first.paid_at));
    const saleById = new Map(allSales.map(sale => [sale.id, sale]));

    const fallbackLink = totalDue > 0 && vendor.upi_id
        ? `upi://pay?${new URLSearchParams({
            pa: vendor.upi_id,
            pn: vendor.business_name || 'Business',
            am: totalDue.toFixed(2),
            cu: 'INR',
            tn: `${pendingSales.length} bill${pendingSales.length === 1 ? '' : 's'}`
        }).toString()}`
        : '';

    renderLayout(`
        <div class="section-heading">
            <div>
                <h1>Payment</h1>
                <p class="muted">Pay your pending bills and review past payments.</p>
            </div>
        </div>
        <div id="message" class="message" hidden></div>

        <section class="panel pay-all-panel">
            <h3>Pay pending bills</h3>
            <label>Choose a business
                <select id="payVendor">
                    ${businesses.map(business => `<option value="${business.id}" ${business.id === vendorId ? 'selected' : ''}>${escapeHtml(business.name)}${dueByVendor.get(business.id) ? ` · ${formatMoney(dueByVendor.get(business.id))} due` : ''}</option>`).join('')}
                </select>
            </label>
            ${totalDue > 0 ? `
                <div class="pay-summary">
                    <div><span>Pending bills</span><strong>${pendingSales.length}</strong></div>
                    <div><span>Total to pay</span><strong>${formatMoney(totalDue)}</strong></div>
                </div>
                ${vendor.razorpay_enabled
                    ? `<button id="payAllButton" class="primary-button" type="button">Pay all ${formatMoney(totalDue)} with UPI</button>
                       <p class="form-hint">Once the payment is verified, all these pending bills are marked paid.</p>`
                    : '<p class="form-hint">This business has not enabled online payments. Pay them directly and ask them to confirm it.</p>'}
                ${fallbackLink ? `<a class="text-button upi-fallback" href="${escapeHtml(fallbackLink)}">Or pay directly with a UPI app</a>` : ''}
                ${vendorContactMarkup(vendor)}
            ` : '<p class="muted">🎉 No pending bills for this business. You are all paid up.</p>'}
        </section>

        ${pendingSales.length ? `
            <section class="panel">
                <h3>Pending bills (${pendingSales.length})</h3>
                <div class="transaction-list">
                    ${pendingSales.map(sale => {
                        const dueAmount = dueOf(sale);
                        const paymentStatus = salePaymentStatus(sale);
                        return `<article class="sale-card customer-bill">
                            <div class="sale-card-heading">
                                <div><strong>Bill · ${escapeHtml(sale.sale_date)}</strong><span>${formatMoney(sale.total_amount)} total</span></div>
                                <span class="payment-badge ${paymentStatus.className}">${iconSvg(paymentStatus.icon, 'payment-badge-icon')}<span>${paymentStatus.label}</span></span>
                            </div>
                            <ul>${(sale.sale_items || []).map(item => `
                                <li>${escapeHtml(item.products?.name || 'Product')} · ${formatQuantity(item.quantity)} ${escapeHtml(item.products?.unit || '')} × ${formatMoney(item.unit_price)} — ${formatMoney(item.total_amount)}</li>
                            `).join('')}</ul>
                            <p class="bill-due">Due: <strong>${formatMoney(dueAmount)}</strong></p>
                            ${vendor.razorpay_enabled
                                ? `<button class="secondary-button" type="button" data-pay-bill="${sale.id}">Pay this bill only</button>`
                                : ''}
                        </article>`;
                    }).join('')}
                </div>
            </section>
        ` : ''}

        <section class="panel">
            <h3>Payment history</h3>
            ${history.length ? `<div class="payment-history">${history.map(payment => {
                const sale = saleById.get(payment.sale_id);
                return `<div class="payment-history-row">
                    <span class="payment-history-icon">${iconSvg('paymentPaid')}</span>
                    <div>
                        <strong>${escapeHtml(sale?.vendors?.business_name || 'Business')}</strong>
                        <small>${escapeHtml(new Date(payment.paid_at).toLocaleString())} · ${escapeHtml(paymentMethodLabel(payment.payment_method))}${sale ? ` · Bill of ${escapeHtml(sale.sale_date)}` : ''}</small>
                    </div>
                    <strong class="payment-history-amount">${formatMoney(payment.amount)}</strong>
                </div>`;
            }).join('')}</div>` : '<p class="muted">No payments yet.</p>'}
        </section>
    `);

    document.getElementById('payVendor').addEventListener('change', event => {
        selectedPayVendorId = event.target.value;
        renderCustomerPayments();
    });
    document.getElementById('payAllButton')?.addEventListener('click', event => startRazorpayPayment(
        vendorId,
        pendingSales.map(sale => sale.id),
        event.currentTarget
    ));
    document.querySelectorAll('[data-pay-bill]').forEach(button => {
        button.addEventListener('click', () => startRazorpayPayment(vendorId, [button.dataset.payBill], button));
    });
}

const guidedTourScenarios = [
    {
        id: 'business',
        title: 'Add or switch a business',
        description: 'Create another business workspace or switch between existing ones.',
        icon: 'workspace',
        steps: [
            {
                title: 'Open Profile',
                description: 'Your account tools are under the Profile icon. Next will open Profile for you.',
                target: '#profileButton'
            },
            {
                title: 'Choose My businesses',
                description: 'Open this list to create another workspace or switch to one you already manage.',
                target: '[data-profile-page="businesses"]',
                enter: () => renderProfile('', 'success', 'home')
            },
            {
                title: 'Create another workspace',
                description: 'Use this form to add a business. Each workspace keeps its own records.',
                target: '#newBusinessForm',
                enter: () => renderProfile('', 'success', 'businesses')
            },
            {
                title: 'Enter the business name',
                description: 'Start by entering the new business name here. Address and UPI details are optional.',
                target: '#newBusinessName'
            },
            {
                title: 'Create the business',
                description: 'When you are ready, submit this form. The tutorial will not create anything for you.',
                target: '#newBusinessForm button[type="submit"]'
            },
            {
                title: 'Switch workspaces',
                description: 'Your linked businesses appear here. Select a business card to switch its stock, customers and reports.',
                target: '[data-switch-business]'
            }
        ]
    },
    {
        id: 'expenses',
        title: 'Add an expense',
        description: 'Record rent, transport or other operating costs.',
        icon: 'expenses',
        steps: [
            {
                title: 'Open Profile',
                description: 'Your business tools are under the Profile icon. Next will open them.',
                target: '#profileButton'
            },
            {
                title: 'Choose Expenses',
                description: 'Open Expenses to record operating costs. Stock purchases are tracked separately.',
                target: '[data-profile-action="expenses"]',
                enter: () => renderProfile('', 'success', 'home')
            },
            {
                title: 'Choose the date and category',
                description: 'Select when the expense happened and enter a category such as rent or transport.',
                target: '#expenseCategory',
                enter: async () => {
                    selectedSection = 'expenses';
                    dashboardDrilldown = null;
                    await renderDashboard();
                }
            },
            {
                title: 'Enter the amount',
                description: 'Enter the amount paid. Only submit after checking the date, category and amount.',
                target: '#expenseAmount'
            },
            {
                title: 'Save the expense',
                description: 'Tap Add expense when ready. This tutorial will not submit the form.',
                target: '#expenseForm button[type="submit"]'
            }
        ]
    },
    {
        id: 'products',
        title: 'Add a product',
        description: 'Set up an item before recording stock or sales.',
        icon: 'products',
        steps: [
            {
                title: 'Open Stock',
                description: 'Choose Stock in the navigation. Next will open the product list.',
                target: '[data-section="products"]'
            },
            {
                title: 'Name the product',
                description: 'Enter the item name and its unit. You can set the selling price next.',
                target: '#productName',
                enter: async () => {
                    selectedSection = 'products';
                    dashboardDrilldown = null;
                    await renderDashboard();
                }
            },
            {
                title: 'Set the selling price',
                description: 'Enter the default price customers pay. Customer-specific prices can be set separately.',
                target: '#productPrice'
            },
            {
                title: 'Save the product',
                description: 'Tap Add product when ready. Stock quantity is added later under Stock purchases.',
                target: '#productForm button[type="submit"]'
            }
        ]
    },
    {
        id: 'sales',
        title: 'Record a sale',
        description: 'Create a customer bill and choose its payment status.',
        icon: 'sales',
        steps: [
            {
                title: 'Open Sales',
                description: 'Choose Sales in the navigation to create a bill.',
                target: '[data-section="sales"]'
            },
            {
                title: 'Choose a customer',
                description: 'Select the customer who is buying these products.',
                target: '#saleCustomerSearch',
                enter: async () => {
                    selectedSection = 'sales';
                    dashboardDrilldown = null;
                    await renderDashboard();
                }
            },
            {
                title: 'Choose a product',
                description: 'Add the products being sold and use the quantity field for each item.',
                target: '.transaction-line .item-product'
            },
            {
                title: 'Enter the quantity',
                description: 'The bill total and stock change are calculated from the selected products and quantities.',
                target: '.transaction-line .item-quantity'
            },
            {
                title: 'Set payment status',
                description: 'Choose Payment made only after confirming receipt. Otherwise leave Payment not made selected.',
                target: '.payment-status-toggle'
            },
            {
                title: 'Save the bill',
                description: 'Tap Save bill when the details are correct. This guide will not create a sale.',
                target: '#saleForm button[type="submit"]'
            }
        ]
    }
];

function closeGuidedTour() {
    if (!activeGuidedTour) return;
    const guide = activeGuidedTour;
    guide.layer.remove();
    window.removeEventListener('resize', guide.positionTarget);
    window.removeEventListener('scroll', guide.positionTarget, true);
    document.removeEventListener('keydown', guide.handleKeydown);
    activeGuidedTour = null;
    if (guide.restoreFocus?.isConnected) guide.restoreFocus.focus();
}

// Finds the first visible element for a tour step. On phones some sections
// (for example Sales or Expenses) are not in the bottom bar, so for those the
// "More" menu is opened and its copy of the button is used instead.
function findTourTarget(selector, openMenu = false) {
    const visible = () => [...document.querySelectorAll(selector)]
        .find(element => !element.hidden && element.getClientRects().length);
    let target = visible();
    if (!target && selector.startsWith('[data-section=')) {
        const menu = document.getElementById('mobileNavMenu');
        if (menu && menu.querySelector(selector)) {
            if (openMenu && menu.hidden) {
                menu.hidden = false;
                document.getElementById('mobileMenuButton')?.setAttribute('aria-expanded', 'true');
            }
            target = visible();
        }
    }
    return target || null;
}

function positionGuidedTour(guide, target) {
    const spotlight = guide.layer.querySelector('.guide-spotlight');
    const callout = guide.layer.querySelector('.guide-callout');
    const rect = target.getBoundingClientRect();
    const padding = 5;

    spotlight.hidden = false;
    spotlight.style.left = `${Math.max(4, rect.left - padding)}px`;
    spotlight.style.top = `${Math.max(4, rect.top - padding)}px`;
    spotlight.style.width = `${Math.min(window.innerWidth - Math.max(4, rect.left - padding) - 4, rect.width + padding * 2)}px`;
    spotlight.style.height = `${rect.height + padding * 2}px`;

    const calloutRect = callout.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const placement = spaceBelow >= calloutRect.height + 22 || rect.top < calloutRect.height + 22
        ? 'bottom'
        : 'top';
    const top = placement === 'bottom'
        ? Math.min(window.innerHeight - calloutRect.height - 12, rect.bottom + 16)
        : Math.max(12, rect.top - calloutRect.height - 16);
    const left = Math.max(12, Math.min(
        window.innerWidth - calloutRect.width - 12,
        rect.left + rect.width / 2 - calloutRect.width / 2
    ));
    callout.dataset.placement = placement;
    callout.style.left = `${left}px`;
    callout.style.top = `${top}px`;
    callout.style.setProperty('--guide-arrow-left', `${Math.max(18, Math.min(calloutRect.width - 28, rect.left + rect.width / 2 - left - 8))}px`);
}

async function showGuidedTourStep(index) {
    const guide = activeGuidedTour;
    if (!guide) return;

    const step = guide.scenario.steps[index];
    if (!step) {
        closeGuidedTour();
        return;
    }

    if (step.enter) await step.enter();
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    if (activeGuidedTour !== guide) return;

    guide.index = index;
    const callout = guide.layer.querySelector('.guide-callout');
    const target = findTourTarget(step.target, true);
    const spotlight = guide.layer.querySelector('.guide-spotlight');
    const description = guide.layer.querySelector('.guide-description');
    const next = guide.layer.querySelector('.guide-next');

    guide.layer.querySelector('.guide-step-count').textContent = `Step ${index + 1} of ${guide.scenario.steps.length}`;
    guide.layer.querySelector('.guide-title').textContent = step.title;
    guide.layer.querySelector('.guide-progress-fill').style.width = `${(index + 1) / guide.scenario.steps.length * 100}%`;
    guide.layer.querySelector('.guide-previous').disabled = index === 0;
    next.textContent = index === guide.scenario.steps.length - 1 ? 'Finish' : 'Next';
    next.disabled = false;

    if (!target || target.hidden || !target.getClientRects().length) {
        spotlight.hidden = true;
        description.textContent = `${step.description} This control is not available for the current account or screen. Go back or close the guide.`;
        next.disabled = true;
        callout.dataset.placement = 'center';
        callout.style.left = '50%';
        callout.style.top = '50%';
        callout.style.transform = 'translate(-50%, -50%)';
        return;
    }

    callout.style.transform = '';
    description.textContent = step.description;
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'center', inline: 'nearest' });
    await new Promise(resolve => window.setTimeout(resolve, 220));
    if (activeGuidedTour === guide) positionGuidedTour(guide, target);
}

function startGuidedTour(tourId) {
    const scenario = guidedTourScenarios.find(tour => tour.id === tourId);
    if (!scenario) throw new Error(`Unknown tutorial: ${tourId}`);
    closeGuidedTour();

    const layer = document.createElement('div');
    layer.className = 'guided-tour-overlay';
    layer.innerHTML = `
        <div class="guide-shade"></div>
        <div class="guide-spotlight" aria-hidden="true" hidden></div>
        <section class="guide-callout" role="dialog" aria-modal="true" aria-labelledby="guideTitle" aria-describedby="guideDescription">
            <div class="guide-callout-header">
                <span class="guide-step-count"></span>
                <button class="guide-close" type="button" aria-label="Close tutorial">×</button>
            </div>
            <h2 class="guide-title" id="guideTitle"></h2>
            <p class="guide-description" id="guideDescription"></p>
            <div class="guide-progress" aria-hidden="true"><span class="guide-progress-fill"></span></div>
            <div class="guide-actions">
                <button class="secondary-button guide-previous" type="button">Back</button>
                <button class="primary-button guide-next" type="button">Next</button>
            </div>
        </section>
    `;
    document.body.append(layer);

    const guide = {
        scenario,
        index: 0,
        layer,
        restoreFocus: document.activeElement instanceof HTMLElement ? document.activeElement : null,
        positionTarget: () => {
            const target = findTourTarget(guide.scenario.steps[guide.index].target);
            if (target) positionGuidedTour(guide, target);
        },
        handleKeydown: event => {
            if (event.key === 'Escape') {
                closeGuidedTour();
                return;
            }
            if (event.key === 'Tab') {
                const focusable = [...layer.querySelectorAll('button:not(:disabled)')];
                const first = focusable[0];
                const last = focusable[focusable.length - 1];
                if (event.shiftKey && document.activeElement === first) {
                    event.preventDefault();
                    last.focus();
                } else if (!event.shiftKey && document.activeElement === last) {
                    event.preventDefault();
                    first.focus();
                }
            }
        }
    };
    activeGuidedTour = guide;
    window.addEventListener('resize', guide.positionTarget);
    window.addEventListener('scroll', guide.positionTarget, true);
    document.addEventListener('keydown', guide.handleKeydown);
    layer.querySelector('.guide-close').addEventListener('click', closeGuidedTour);
    layer.querySelector('.guide-close').focus();
    layer.querySelector('.guide-previous').addEventListener('click', () => {
        if (guide.index > 0) showGuidedTourStep(guide.index - 1);
    });
    layer.querySelector('.guide-next').addEventListener('click', () => {
        if (guide.index === guide.scenario.steps.length - 1) {
            closeGuidedTour();
        } else {
            showGuidedTourStep(guide.index + 1);
        }
    });
    showGuidedTourStep(0);
}

async function renderProfile(message = '', type = 'success', page = selectedProfilePage) {
    selectedProfilePage = page;
    const content = app.querySelector('#content');
    content?.closest('.main-content')?.classList.add('profile-main');
    app.querySelector('.layout')?.classList.add('profile-open');
    document.querySelectorAll('.sidebar nav button.selected').forEach(button => button.classList.remove('selected'));
    const canManageBusiness = currentRole === 'vendor' && currentBusinessRole === 'owner';
    if (page === 'team' && canManageBusiness) {
        content.innerHTML = '<div class="panel"><p class="muted">Loading team access…</p></div>';
    }

    let members = [];
    let invitations = [];
    let outstandingCustomers = [];
    let notificationError = '';
    if (canManageBusiness && page === 'team') {
        const [membersResult, invitationsResult] = await Promise.all([
            supabase.from('business_members')
                .select('user_id, role, phone, created_at')
                .eq('vendor_id', currentVendor.id)
                .order('created_at'),
            supabase.from('business_invitations')
                .select('id, phone_digits, role, created_at')
                .eq('vendor_id', currentVendor.id)
                .is('accepted_at', null)
                .order('created_at', { ascending: false })
        ]);
        const failedResult = [membersResult, invitationsResult].find(result => result.error);
        if (failedResult) {
            message = readableError(failedResult.error);
            type = 'error';
        } else {
            members = membersResult.data || [];
            invitations = invitationsResult.data || [];
        }
    }
    if (currentRole === 'vendor' && page === 'notifications') {
        content.innerHTML = '<div class="panel"><p class="muted">Checking payment status…</p></div>';
        const { data, error } = await loadOutstandingSales(currentVendor.id);
        if (error) {
            notificationError = readableError(error);
        } else {
            outstandingCustomers = summarizeOutstandingCustomers(data || []);
        }
    }

    const vendorProfile = page === 'business' && currentRole === 'vendor' && canManageBusiness ? `
        <form id="vendorProfileForm" class="panel settings-form">
            <h3>Business profile</h3>
            <label>Owner name<input id="profileOwnerName" value="${escapeHtml(currentVendor.owner_name || '')}" required></label>
            <label>Business name<input id="profileBusinessName" value="${escapeHtml(currentVendor.business_name || '')}" required></label>
            <label>Business address<textarea id="profileAddress">${escapeHtml(currentVendor.address || '')}</textarea></label>
            <label>Business description<textarea id="profileBusinessDescription">${escapeHtml(currentVendor.business_description || '')}</textarea></label>
            <label>UPI ID<input id="profileUpi" value="${escapeHtml(currentVendor.upi_id || '')}" placeholder="business@upi"></label>
            <h4>Bank transfer details</h4>
            <p class="form-hint">These details will be visible to customers linked to this business.</p>
            <label>Account holder name<input id="profileBankAccountName" value="${escapeHtml(currentVendor.bank_account_name || '')}" autocomplete="off"></label>
            <label>Bank account number<input id="profileBankAccountNumber" value="${escapeHtml(currentVendor.bank_account_number || '')}" inputmode="numeric" autocomplete="off"></label>
            <label>IFSC code<input id="profileBankIfsc" value="${escapeHtml(currentVendor.bank_ifsc || '')}" autocapitalize="characters" autocomplete="off" placeholder="ABCD0123456"></label>
            <button class="primary-button" type="submit">Save business profile</button>
        </form>
    ` : page === 'business' && currentRole === 'vendor' ? `
        <div class="panel">
            <h3>Business profile</h3>
            <p class="muted">Only the business owner can change business details.</p>
        </div>
    ` : page === 'business' ? `
        <div class="panel">
            <h3>Customer account</h3>
            <p class="muted">Your bills are linked to your verified phone number.</p>
        </div>
    ` : '';

    const businessManagement = canManageBusiness && page === 'businesses' ? `
        <form id="newBusinessForm" class="panel settings-form">
            <h3>Create another business</h3>
            <p class="muted">Each business has its own customers, stock, bills, expenses and reports.</p>
            <label>Business name<input id="newBusinessName" required placeholder="Business name"></label>
            <label>Business address<textarea id="newBusinessAddress" placeholder="Optional address"></textarea></label>
            <label>Business description<textarea id="newBusinessDescription" placeholder="Optional customer-facing description"></textarea></label>
            <label>UPI ID<input id="newBusinessUpi" placeholder="Optional, e.g. business@upi"></label>
            <button class="secondary-button" type="submit">Create business</button>
        </form>
    ` : '';
    const razorpaySettings = canManageBusiness && page === 'razorpay' ? `
        <form id="razorpaySettingsForm" class="panel settings-form">
            <h3>Razorpay for ${escapeHtml(currentVendor.business_name)}</h3>
            <p class="muted">Payments settle directly into this business's Razorpay account. Secrets are sent to the server and encrypted; they are never shown again.</p>
            <label>Razorpay Key ID<input id="razorpayKeyId" autocomplete="off" placeholder="rzp_live_..." required></label>
            <label>Razorpay Key Secret<input id="razorpayKeySecret" type="password" autocomplete="new-password" required></label>
            <label>Webhook secret<input id="razorpayWebhookSecret" type="password" autocomplete="new-password" required></label>
            <div class="razorpay-webhook-details">
                <strong>Webhook setup</strong>
                <p class="form-hint">In your Razorpay dashboard, add this URL, enable the <code>payment.captured</code> event, and enter the same webhook secret above.</p>
                <code>${escapeHtml(`${supabaseUrl.replace(/\/$/, '')}/functions/v1/razorpay-webhook`)}</code>
            </div>
            <p class="form-hint">Use test-mode keys while testing. A successful checkout is not marked paid until Razorpay's signature and captured payment are verified.</p>
            <button class="primary-button" type="submit">Save Razorpay settings</button>
        </form>
    ` : page === 'razorpay' ? `
        <div class="panel"><p class="muted">Only the business owner can configure Razorpay.</p></div>
    ` : '';
    const teamManagement = canManageBusiness && page === 'team' ? `
        <section class="panel team-panel">
            <div class="records-heading">
                <div>
                    <h3>Team access</h3>
                    <p class="muted">Invite staff by verified phone. Share the number with them; no SMS is sent automatically.</p>
                </div>
            </div>
            <form id="inviteStaffForm" class="inline-form">
                <input id="staffPhone" type="tel" placeholder="Staff phone, e.g. +919876543210" required>
                <select id="staffRole" aria-label="Staff access level" required>
                    <option value="operations">Operations Staff</option>
                    <option value="manager">Business Manager</option>
                </select>
                <button class="secondary-button" type="submit">Invite team member</button>
            </form>
            <div class="member-list">
                ${members.map(member => `
                    <div class="member-row">
                        <div>
                            <strong>${member.role === 'owner' ? 'Business Owner' : member.role === 'manager' ? 'Business Manager' : 'Operations Staff'}</strong>
                            <span>${escapeHtml(member.phone || 'Phone not available')}</span>
                        </div>
                        ${member.role !== 'owner' ? `<button class="text-button remove-member" data-remove-member="${member.user_id}" type="button">Remove</button>` : '<span class="role-badge">Owner</span>'}
                    </div>
                `).join('')}
                ${invitations.map(invitation => `
                    <div class="member-row pending-invitation">
                        <div>
                            <strong>${invitation.role === 'manager' ? 'Business Manager' : 'Operations Staff'} · Invitation pending</strong>
                            <span>+${escapeHtml(invitation.phone_digits)}</span>
                        </div>
                        <button class="text-button" data-revoke-invitation="${invitation.id}" type="button">Cancel</button>
                    </div>
                `).join('')}
                ${!members.length && !invitations.length ? '<p class="muted">No team members or pending invitations.</p>' : ''}
            </div>
        </section>
    ` : '';

    const businessChoices = page === 'businesses' && currentRole === 'vendor' && businessMemberships.length
        ? `<section class="panel business-choices">
            <div class="records-heading">
                <div>
                    <h3>Your businesses</h3>
                    <p class="muted">${businessMemberships.length > 1
                        ? 'Choose the workspace you want to open.'
                        : currentBusinessRole === 'owner'
                            ? 'Only one workspace is linked. Create another business below to enable switching.'
                            : 'Only one workspace is linked to your account. Ask an owner to add you to another business.'}</p>
                </div>
            </div>
            <div class="business-choice-list">
                ${businessMemberships.map(membership => `
                    <button class="business-option ${membership.business.id === currentVendor.id ? 'active' : ''}"
                        type="button" data-switch-business="${membership.business.id}"
                        aria-pressed="${membership.business.id === currentVendor.id}">
                        <span class="business-option-icon">${iconSvg('overview')}</span>
                        <span class="business-option-copy">
                            <strong>${escapeHtml(membership.business.business_name)}</strong>
                            <small>${membership.role === 'owner' ? 'Owner' : membership.role === 'manager' ? 'Business Manager' : 'Operations Staff'}</small>
                        </span>
                        <span class="business-option-action">${membership.business.id === currentVendor.id ? 'Current' : 'Switch'}</span>
                    </button>
                `).join('')}
            </div>
        </section>`
        : '';
    const themeIsDark = document.documentElement.dataset.theme === 'dark';
    const profilePages = [
        ...(currentRole === 'vendor' ? [
            { id: 'businesses', icon: 'workspace', title: 'My businesses', description: 'Switch or create a business workspace.', group: 'business' },
            { id: 'business', icon: 'overview', title: 'Business profile', description: 'Update business name, address and payment details.', group: 'business' }
        ] : []),
        ...(canManageBusiness ? [
            { id: 'team', icon: 'team', title: 'Team access', description: 'Invite staff and manage access.', group: 'business' }
        ] : []),
        ...(canManageBusiness ? [
            { id: 'razorpay', icon: 'payments', title: 'Razorpay setup', description: "Connect this business's Razorpay account.", group: 'business' }
        ] : []),
        ...(currentRole === 'vendor' && currentBusinessRole !== 'operations' ? [
            { id: 'notifications', icon: 'notifications', title: 'Notifications', description: 'Review customers with outstanding payments.', group: 'other' }
        ] : []),
        { id: 'tutorial', icon: 'guide', title: 'Guided tour', description: 'See how Vendora helps run your business.', group: 'other' },
        { id: 'install', icon: 'install', title: 'Install Vendora', description: 'Add the app to your phone home screen.', group: 'other' },
        { id: 'account', icon: 'account', title: 'Account details', description: 'Manage your email and verified phone.', group: 'account' },
        { id: 'preferences', icon: 'settings', title: 'Preferences', description: 'Choose your display theme.', group: 'account' }
    ];
    const profileGroups = [
        { title: 'Business', id: 'business', items: profilePages.filter(item => item.group === 'business') },
        { title: 'Other information', id: 'other', items: profilePages.filter(item => item.group === 'other') },
        { title: 'Account', id: 'account', items: profilePages.filter(item => item.group === 'account') }
    ].filter(group => group.items.length || (group.id === 'business' && currentRole === 'vendor'));
    const availableGuidedTours = currentRole === 'vendor'
        ? guidedTourScenarios.filter(tour =>
            (tour.id !== 'business' || canManageBusiness)
            && (tour.id !== 'expenses' || currentBusinessRole !== 'operations')
        )
        : [];
    const pageTitle = profilePages.find(item => item.id === page)?.title || 'Profile';
    const profileName = currentUser?.user_metadata?.full_name
        || currentUser?.user_metadata?.name
        || (currentRole === 'customer'
            ? currentCustomerRecords[0]?.name
            : currentBusinessRole === 'owner' ? currentVendor?.owner_name : '')
        || e164Phone(currentUser?.phone)
        || currentUser?.email
        || 'Your account';
    const profileSubtitle = currentRole === 'vendor'
        ? `${currentBusinessRole === 'owner' ? 'Business Owner' : currentBusinessRole === 'manager' ? 'Business Manager' : 'Operations Staff'} · ${currentVendor?.business_name || ''}`
        : e164Phone(currentUser?.phone) || currentUser?.email || 'Customer account';
    const profilePageContent = page === 'home'
        ? `<div class="profile-menu-sections">
            ${profileGroups.map(group => `
                <section class="profile-menu-section" aria-labelledby="profile-${group.id}-heading">
                    <h2 id="profile-${group.id}-heading">${group.title}</h2>
                    <div class="profile-menu-list">
                        ${group.items.map(item => `
                            <button class="profile-list-row" type="button" data-profile-page="${item.id}">
                                <span class="profile-list-icon">${iconSvg(item.icon)}</span>
                                <span class="profile-menu-copy">
                                    <strong>${item.title}</strong>
                                    <small>${item.description}</small>
                                </span>
                                ${iconSvg('chevron', 'profile-list-chevron')}
                            </button>
                        `).join('')}
                        ${group.id === 'business' && currentRole === 'vendor' && currentBusinessRole !== 'operations' ? `
                            <button class="profile-list-row" type="button" data-profile-action="expenses">
                                <span class="profile-list-icon">${iconSvg('expenses')}</span>
                                <span class="profile-menu-copy">
                                    <strong>Expenses</strong>
                                    <small>Add and review business costs.</small>
                                </span>
                                ${iconSvg('chevron', 'profile-list-chevron')}
                            </button>
                            <button class="profile-list-row" type="button" data-profile-action="payments">
                                <span class="profile-list-icon">${iconSvg('payments')}</span>
                                <span class="profile-menu-copy">
                                    <strong>Payment management</strong>
                                    <small>Check unpaid bills and update payment status.</small>
                                </span>
                                ${iconSvg('chevron', 'profile-list-chevron')}
                            </button>
                        ` : ''}
                    </div>
                </section>
            `).join('')}
            <button id="profileLogout" class="profile-logout" type="button">${iconSvg('logout')}Log out</button>
            <p class="profile-footer">Vendora · Shop local. Sell smart.</p>
        </div>`
        : page === 'businesses'
            ? `${businessChoices}${businessManagement}`
            : page === 'business'
                ? vendorProfile
                : page === 'razorpay'
                    ? razorpaySettings
                : page === 'team'
                    ? teamManagement
                    : page === 'notifications'
                        ? `<section class="panel notification-panel">
                            <div>
                                <h2>Payment notifications</h2>
                                <p class="muted">${notificationError
                                    ? 'We could not load payment information.'
                                    : outstandingCustomers.length
                                        ? `${outstandingCustomers.length} ${outstandingCustomers.length === 1 ? 'customer has' : 'customers have'} unpaid bills totaling ${formatMoney(outstandingCustomers.reduce((total, customer) => total + customer.balance, 0))}.`
                                        : 'There are no unpaid customer bills right now.'}</p>
                            </div>
                            ${notificationError ? `<p class="error-text">${escapeHtml(notificationError)}</p>` : outstandingCustomers.length ? `
                                <div class="notification-customer-list">
                                    ${outstandingCustomers.map(customer => `
                                        <div class="notification-customer-row">
                                            <span><strong>${escapeHtml(customer.name)}</strong><small>${customer.billCount} unpaid ${customer.billCount === 1 ? 'bill' : 'bills'}</small></span>
                                            <strong>${formatMoney(customer.balance)}</strong>
                                        </div>
                                    `).join('')}
                                </div>
                                <button class="secondary-button" type="button" data-profile-action="payments">Check and update payment status</button>
                            ` : ''}
                        </section>`
                    : page === 'preferences'
                        ? `<section class="panel profile-actions" aria-label="App preferences">
                            <div>
                                <h3>App preferences</h3>
                                <p class="muted">Choose a display theme for this device.</p>
                            </div>
                            <div class="profile-action-buttons">
                                <button id="profileThemeToggle" class="secondary-button" type="button">
                                    ${iconSvg(themeIsDark ? 'sun' : 'moon')}
                                    ${themeIsDark ? 'Switch to light mode' : 'Switch to dark mode'}
                                </button>
                            </div>
                        </section>`
                        : page === 'tutorial'
                            ? `<section class="panel guide-intro">
                                <div>
                                    <h3>What would you like to do?</h3>
                                    <p class="muted">Choose a task. Vendora will point to each control and move to the next screen as you go.</p>
                                </div>
                                <span class="guide-intro-note">The guide will not save or change any records.</span>
                            </section>
                            ${availableGuidedTours.length ? `
                                <div class="guide-topic-grid">
                                    ${availableGuidedTours.map(tour => `
                                        <button class="guide-topic-card" type="button" data-start-guide="${tour.id}">
                                            <span class="guide-topic-icon">${iconSvg(tour.icon)}</span>
                                            <span class="guide-topic-copy">
                                                <strong>${tour.title}</strong>
                                                <small>${tour.description}</small>
                                            </span>
                                            <span class="guide-topic-start">Start guide ${iconSvg('chevron')}</span>
                                        </button>
                                    `).join('')}
                                </div>
                            ` : '<div class="panel"><p class="muted">Guided business tasks are available after opening a business workspace.</p></div>'}`
                            : page === 'account'
                                ? `<form id="emailForm" class="panel settings-form">
                                    <h3>Email address</h3>
                                    <label>Email<input id="profileEmail" type="email" value="${escapeHtml(currentUser.email || '')}" placeholder="you@example.com"></label>
                                    <button class="secondary-button" type="submit">Request email change</button>
                                    <p class="form-hint">Your email is not used to sign in; phone OTP remains your login method.</p>
                                </form>
                                <form id="phoneForm" class="panel settings-form">
                                    <h3>Phone number</h3>
                                    <label>New verified phone<input id="profilePhone" type="tel" value="${escapeHtml(pendingPhoneChange || e164Phone(currentUser.phone))}" placeholder="+919876543210" required></label>
                                    <button class="secondary-button" type="submit">Send phone verification code</button>
                                </form>
                                ${pendingPhoneChange ? `
                                    <form id="phoneOtpForm" class="panel settings-form">
                                        <h3>Verify new phone</h3>
                                        <p class="muted">Enter the code sent to ${escapeHtml(pendingPhoneChange)}.</p>
                                        <label>SMS code<input id="phoneChangeOtp" inputmode="numeric" autocomplete="one-time-code" required></label>
                                        <button class="primary-button" type="submit">Verify phone number</button>
                                    </form>
                                ` : ''}`
                                : page === 'install'
                                    ? `<section class="panel install-panel" aria-labelledby="installHeading">
                                        <div class="install-copy">
                                            <h3 id="installHeading">Install Vendora</h3>
                                            <p id="installStatus" class="muted">${appInstalled
                                                ? 'Vendora is installed on this device.'
                                                : 'Add the app to your home screen for quick, full-screen access.'}</p>
                                        </div>
                                        <button id="installAppButton" class="primary-button install-button" type="button" ${deferredInstallPrompt && !appInstalled ? '' : 'hidden'}>
                                            Install on this phone
                                        </button>
                                        <p class="form-hint install-help">If no install button appears, use your browser menu and choose <strong>Add to Home Screen</strong> or <strong>Install app</strong>. On iPhone, open this page in Safari, tap Share, then Add to Home Screen.</p>
                                    </section>`
                                    : '';
    content.innerHTML = `
        ${page === 'home' ? '<button class="profile-back profile-home-back" id="profileHomeBack" type="button" aria-label="Back to home">‹ <span>Home</span></button>' : ''}
        <div class="profile-page-heading ${page === 'home' ? '' : 'profile-subpage-heading'}">
            ${page === 'home'
                ? `<span class="profile-hero-icon">${iconSvg('account')}</span>
                    <div class="profile-identity-copy">
                        <span class="profile-eyebrow">Profile</span>
                        <h1>${escapeHtml(profileName)}</h1>
                        <p class="muted">${escapeHtml(profileSubtitle)}</p>
                    </div>`
                : `<button class="profile-back" id="profileBack" type="button" aria-label="Back to profile menu">‹ <span>Profile</span></button>
                    <h1>${pageTitle}</h1>`}
        </div>
        ${message ? `<div id="message" class="message ${type}">${escapeHtml(message)}</div>` : '<div id="message" class="message" hidden></div>'}
        ${profilePageContent}
    `;

    content.querySelectorAll('[data-profile-page]').forEach(button => {
        button.addEventListener('click', () => renderProfile('', 'success', button.dataset.profilePage));
    });
    document.getElementById('profileHomeBack')?.addEventListener('click', () => {
        selectedSection = currentRole === 'customer' ? 'products' : 'overview';
        selectedProfilePage = 'home';
        dashboardDrilldown = null;
        renderDashboard();
    });
    const profileBack = document.getElementById('profileBack');
    if (profileBack) {
        profileBack.addEventListener('click', () => renderProfile('', 'success', 'home'));
    }
    content.querySelectorAll('[data-profile-action="payments"]').forEach(button => {
        button.addEventListener('click', () => {
            selectedSection = 'sales';
            dashboardDrilldown = { section: 'sales', filter: 'unpaid', allTime: true };
            renderDashboard();
        });
    });
    content.querySelectorAll('[data-profile-action="expenses"]').forEach(button => {
        button.addEventListener('click', () => {
            selectedSection = 'expenses';
            dashboardDrilldown = null;
            renderDashboard();
        });
    });

    content.querySelectorAll('[data-start-guide]').forEach(button => {
        button.addEventListener('click', () => startGuidedTour(button.dataset.startGuide));
    });

    const themeToggle = document.getElementById('profileThemeToggle');
    if (themeToggle) themeToggle.addEventListener('click', event => {
        const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
        applyTheme(theme);
        event.currentTarget.innerHTML = `${iconSvg(theme === 'dark' ? 'sun' : 'moon')}${theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}`;
    });
    document.querySelectorAll('[data-switch-business]').forEach(button => {
        button.addEventListener('click', () => switchBusiness(button.dataset.switchBusiness));
    });
    const profileLogout = document.getElementById('profileLogout');
    if (profileLogout) profileLogout.addEventListener('click', async event => {
        event.currentTarget.disabled = true;
        const { error } = await supabase.auth.signOut();
        if (error) {
            renderProfile(readableError(error), 'error');
            return;
        }
        currentUser = null;
        currentVendor = null;
        currentBusinessRole = null;
        businessMemberships = [];
        currentCustomerRecords = [];
        stopNotificationSubscription();
        selectedBillVendorId = '';
        selectedBillStartDate = '';
        selectedBillEndDate = '';
        renderAuth();
    });

    const newBusinessForm = document.getElementById('newBusinessForm');
    if (newBusinessForm) {
        newBusinessForm.addEventListener('submit', async event => {
            event.preventDefault();
            const { data: businessId, error } = await supabase.rpc('create_business', {
                p_owner_name: currentVendor.owner_name,
                p_business_name: document.getElementById('newBusinessName').value.trim(),
                p_phone: e164Phone(currentUser.phone),
                p_address: document.getElementById('newBusinessAddress').value.trim() || null,
                p_upi_id: document.getElementById('newBusinessUpi').value.trim() || null,
                p_business_description: document.getElementById('newBusinessDescription').value.trim() || null
            });
            if (error || !businessId) {
                renderProfile(error ? readableError(error) : 'The business could not be created.', 'error');
                return;
            }
            await loadApplication('business', businessId);
        });
    }

    const inviteStaffForm = document.getElementById('inviteStaffForm');
    if (inviteStaffForm) {
        inviteStaffForm.addEventListener('submit', async event => {
            event.preventDefault();
            const phone = document.getElementById('staffPhone').value.trim();
            if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
                renderProfile('Enter the staff phone number in international format, e.g. +919876543210.', 'error');
                return;
            }
            const { error } = await supabase.rpc('invite_business_staff', {
                p_vendor_id: currentVendor.id,
                p_phone: phone,
                p_role: document.getElementById('staffRole').value
            });
            if (error) {
                renderProfile(readableError(error), 'error');
                return;
            }
            renderProfile('Invitation saved. Share it with the team member; they can accept it by signing in with that verified phone number.');
        });
    }

    document.querySelectorAll('[data-remove-member]').forEach(button => {
        button.addEventListener('click', async () => {
            const { error } = await supabase.rpc('remove_business_staff', {
                p_vendor_id: currentVendor.id,
                p_user_id: button.dataset.removeMember
            });
            if (error) {
                renderProfile(readableError(error), 'error');
                return;
            }
            renderProfile('Staff access removed.');
        });
    });
    document.querySelectorAll('[data-revoke-invitation]').forEach(button => {
        button.addEventListener('click', async () => {
            const { error } = await supabase.rpc('revoke_business_invitation', {
                p_invitation_id: button.dataset.revokeInvitation
            });
            if (error) {
                renderProfile(readableError(error), 'error');
                return;
            }
            renderProfile('Invitation cancelled.');
        });
    });

    const installAppButton = document.getElementById('installAppButton');
    if (installAppButton) installAppButton.addEventListener('click', async () => {
        if (!deferredInstallPrompt) return;
        const promptEvent = deferredInstallPrompt;
        deferredInstallPrompt = null;
        try {
            await promptEvent.prompt();
            const { outcome } = await promptEvent.userChoice;
            if (outcome === 'accepted') {
                appInstalled = true;
                document.getElementById('installStatus').textContent = 'Vendora is installed on this device.';
            } else {
                renderProfile('Installation was cancelled. You can install later from your browser menu.', 'error');
            }
            document.getElementById('installAppButton').hidden = true;
        } catch (error) {
            renderProfile(`Could not start installation: ${error.message || 'Please use your browser menu to install the app.'}`, 'error');
        }
    });

    const emailForm = document.getElementById('emailForm');
    if (emailForm) emailForm.addEventListener('submit', async event => {
        event.preventDefault();
        const email = document.getElementById('profileEmail').value.trim();
        if (!email || email === currentUser.email) {
            renderProfile('Enter a different email address to request a change.', 'error');
            return;
        }
        const { error } = await supabase.auth.updateUser({ email });
        if (error) {
            renderProfile(readableError(error), 'error');
            return;
        }
        renderProfile('Check your email and complete the verification link before the address changes.');
    });

    const phoneForm = document.getElementById('phoneForm');
    if (phoneForm) phoneForm.addEventListener('submit', async event => {
        event.preventDefault();
        const phone = document.getElementById('profilePhone').value.trim();
        if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
            renderProfile('Enter the phone number in international format, e.g. +919876543210.', 'error');
            return;
        }
        if (phone === e164Phone(currentUser.phone)) {
            renderProfile('That is already your verified phone number.', 'error');
            return;
        }
        const { error } = await supabase.auth.updateUser({ phone });
        if (error) {
            renderProfile(readableError(error), 'error');
            return;
        }
        pendingPhoneChange = phone;
        renderProfile(`A verification code was sent to ${phone}.`);
    });

    const phoneOtpForm = document.getElementById('phoneOtpForm');
    if (phoneOtpForm) {
        phoneOtpForm.addEventListener('submit', async event => {
            event.preventDefault();
            const token = document.getElementById('phoneChangeOtp').value.trim();
            const { error } = await supabase.auth.verifyOtp({
                phone: pendingPhoneChange,
                token,
                type: 'phone_change'
            });
            if (error) {
                renderProfile(readableError(error), 'error');
                return;
            }
            const { error: syncError } = await supabase.rpc('sync_verified_phone');
            if (syncError) {
                renderProfile(readableError(syncError), 'error');
                return;
            }
            pendingPhoneChange = '';
            const { data, error: userError } = await supabase.auth.getUser();
            if (userError || !data.user) {
                renderProfile(readableError(userError || new Error('Unable to reload the verified user.')), 'error');
                return;
            }
            currentUser = data.user;
            await loadApplication(currentRole === 'customer' ? 'customer' : 'business');
        });
    }

    const vendorProfileForm = document.getElementById('vendorProfileForm');
    if (vendorProfileForm) {
        vendorProfileForm.addEventListener('submit', async event => {
            event.preventDefault();
            const bankAccountNumber = document.getElementById('profileBankAccountNumber').value.replace(/\s+/g, '');
            const bankIfsc = document.getElementById('profileBankIfsc').value.trim().toUpperCase();
            if (bankAccountNumber && (!/^\d{6,20}$/.test(bankAccountNumber) || !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(bankIfsc))) {
                renderProfile('Enter a valid bank account number and IFSC code, or clear both bank fields.', 'error', 'business');
                return;
            }
            if (!bankAccountNumber && bankIfsc) {
                renderProfile('Enter the bank account number before adding an IFSC code.', 'error', 'business');
                return;
            }
            const updatedProfile = {
                owner_name: document.getElementById('profileOwnerName').value.trim(),
                business_name: document.getElementById('profileBusinessName').value.trim(),
                address: document.getElementById('profileAddress').value.trim(),
                business_description: document.getElementById('profileBusinessDescription').value.trim() || null,
                upi_id: document.getElementById('profileUpi').value.trim() || null,
                bank_account_name: document.getElementById('profileBankAccountName').value.trim() || null,
                bank_account_number: bankAccountNumber || null,
                bank_ifsc: bankIfsc || null
            };
            const { error } = await supabase
                .from('vendors')
                .update(updatedProfile)
                .eq('id', currentVendor.id);
            if (error) {
                renderProfile(readableError(error), 'error');
                return;
            }
            currentVendor = { ...currentVendor, ...updatedProfile };
            currentCustomerRecords = currentCustomerRecords.map(record => record.vendor_id === currentVendor.id
                ? { ...record, vendors: { ...record.vendors, ...updatedProfile } }
                : record);
            renderProfile('Business profile saved.');
        });
    }

    const razorpaySettingsForm = document.getElementById('razorpaySettingsForm');
    if (razorpaySettingsForm) {
        razorpaySettingsForm.addEventListener('submit', async event => {
            event.preventDefault();
            const keyId = document.getElementById('razorpayKeyId').value.trim();
            const keySecret = document.getElementById('razorpayKeySecret').value.trim();
            const webhookSecret = document.getElementById('razorpayWebhookSecret').value.trim();
            if (!/^rzp_(test|live)_[A-Za-z0-9]+$/.test(keyId) || !keySecret || !webhookSecret) {
                renderProfile('Enter a valid Razorpay Key ID, Key Secret and webhook secret.', 'error', 'razorpay');
                return;
            }
            const { error } = await supabase.functions.invoke('configure-razorpay', {
                body: {
                    vendorId: currentVendor.id,
                    keyId,
                    keySecret,
                    webhookSecret
                }
            });
            if (error) {
                renderProfile(await edgeFunctionError(error, 'Could not save Razorpay settings.'), 'error', 'razorpay');
                return;
            }
            renderProfile('Razorpay settings saved. Test a payment before accepting live payments.', 'success', 'razorpay');
        });
    }
}

supabase.auth.onAuthStateChange(event => {
    if (event === 'SIGNED_OUT') {
        stopNotificationSubscription();
        currentUser = null;
        currentVendor = null;
        currentBusinessRole = null;
        businessMemberships = [];
        currentCustomerRecords = [];
        currentRole = 'vendor';
        selectedSection = 'overview';
        dashboardDrilldown = null;
        selectedBillVendorId = '';
        selectedBillStartDate = '';
        selectedBillEndDate = '';
        renderAuth();
    }
});

loadApplication();