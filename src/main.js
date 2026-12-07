import { createClient } from '@supabase/supabase-js';
import './style.css';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

const app = document.getElementById('app');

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
let currentCustomerRecords = [];
let currentRole = 'vendor';
let selectedSection = 'overview';
let pendingPhone = '';
let pendingPhoneChange = '';
let pendingAccountType = 'business';
let accountType = 'business';
let dashboardPeriod = 'month';
let dashboardDrilldown = null;
let deferredInstallPrompt = null;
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
    if (status) status.textContent = 'Business Tracker is installed on this device.';
    if (button) button.hidden = true;
});

if ('serviceWorker' in navigator && import.meta.env.MODE !== 'development') {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js')
            .catch(error => console.error('Service worker registration failed:', error));
    });
}

const iconPaths = {
    overview: '<path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-5 5"/>',
    products: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5"/><path d="m3 16 9 5 9-5"/>',
    customers: '<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    purchases: '<path d="M3 3h2l2.4 12.4a2 2 0 0 0 2 1.6h8.8a2 2 0 0 0 2-1.6L22 8H6"/><circle cx="10" cy="21" r="1"/><circle cx="18" cy="21" r="1"/>',
    expenses: '<path d="M4 5h16v14H4z"/><path d="M8 9h8M8 13h5"/><path d="m16 16 2 2"/>',
    sales: '<path d="M4 4h16v16H4z"/><path d="M8 8h8M8 12h8M8 16h4"/>',
    bills: '<path d="M4 3h16v18l-3-2-3 2-4-2-3 2-3-2V3Z"/><path d="M8 8h8M8 12h8M8 16h4"/>',
    investment: '<path d="M3 3h2l2.4 12.4a2 2 0 0 0 2 1.6h8.8a2 2 0 0 0 2-1.6L22 8H6"/><circle cx="10" cy="21" r="1"/><circle cx="18" cy="21" r="1"/>',
    profit: '<path d="M3 17 9 11l4 4 8-9"/><path d="M15 6h6v6"/>',
    payments: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18"/><path d="M7 15h3"/>',
    unpaid: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    due: '<path d="M3 6h18v13H3z"/><path d="M3 10h18"/><path d="M7 15h3"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/>',
    moon: '<path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z"/>'
};

function iconSvg(name, className = '') {
    return `<svg class="${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[name] || ''}</svg>`;
}

function brandLockup() {
    return '<div class="brand"><img src="/icon.svg" alt=""><span>Business Tracker</span></div>';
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

function readableError(error) {
    const message = error?.message?.trim() || error?.details?.trim() || '';
    if (/could not find the table .*schema cache/i.test(message)) {
        return `${message} Run the latest supabase/schema.sql in the Supabase SQL Editor, then refresh the API schema cache with NOTIFY pgrst, 'reload schema'. Confirm VITE_SUPABASE_URL points to the same Supabase project.`;
    }
    if (
        Number(error?.status) === 403
        || error?.code === '42501'
        || /permission denied/i.test(message)
    ) {
        return `${message || 'Supabase denied database access.'} Apply the latest supabase/schema.sql in the Supabase SQL Editor and verify that this app points to that project.`;
    }
    return message || 'Supabase returned no error details. Apply the latest supabase/schema.sql in the SQL Editor and verify that this app points to that project.';
}

function formatMoney(value) {
    return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 2
    }).format(Number(value) || 0);
}

function e164Phone(value) {
    const digits = String(value || '').replace(/\D/g, '');
    return digits ? `+${digits}` : '';
}

function localDateString(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function dateRange(period) {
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

function renderAuth(message = '') {
    app.innerHTML = `
        <div class="auth-wrapper">
            <div class="auth-card">
                ${brandLockup()}
                <h1>Manage your business simply.</h1>
                <p class="muted">Manage products, customers and daily business.</p>

                <label for="accountType">Continue as</label>
                <select id="accountType">
                    <option value="business">Business owner</option>
                    <option value="customer">Customer</option>
                </select>

                <div class="tabs">
                    <button id="loginTab" class="tab active">Login</button>
                    <button id="signupTab" class="tab">Create account</button>
                </div>

                <form id="phoneForm">
                    <label>Mobile number</label>
                    <input
                        id="phone"
                        type="tel"
                        placeholder="+919876543210"
                        autocomplete="tel"
                        required
                    >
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
    const accountTypeSelect = document.getElementById('accountType');

    accountTypeSelect.value = accountType;
    accountTypeSelect.addEventListener('change', () => {
        accountType = accountTypeSelect.value;
    });

    loginTab.addEventListener('click', () => {
        authMode = 'login';
        loginTab.classList.add('active');
        signupTab.classList.remove('active');
    });

    signupTab.addEventListener('click', () => {
        authMode = 'signup';
        signupTab.classList.add('active');
        loginTab.classList.remove('active');
    });

    phoneForm.addEventListener('submit', async event => {
        event.preventDefault();

        const phone = document.getElementById('phone').value.trim();

        if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
            showMessage('Enter your number with country code, e.g. +919876543210.', 'error');
            return;
        }

        pendingPhone = phone;
        pendingAccountType = accountTypeSelect.value;

        const button = phoneForm.querySelector('button[type="submit"]');
        button.disabled = true;
        button.textContent = 'Sending OTP...';

        const { error } = await supabase.auth.signInWithOtp({
            phone,
            options: {
                shouldCreateUser: authMode === 'signup'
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
        showMessage('OTP requested. Check your phone or use your configured test OTP.');
    });

    otpForm.addEventListener('submit', async event => {
        event.preventDefault();

        const token = document.getElementById('otp').value.trim();

        const button = otpForm.querySelector('button[type="submit"]');
        button.disabled = true;
        button.textContent = 'Verifying...';

        const { error } = await supabase.auth.verifyOtp({
            phone: pendingPhone,
            token,
            type: 'sms'
        });

        button.disabled = false;
        button.textContent = 'Verify and continue';

        if (error) {
            showMessage(readableError(error), 'error');
            return;
        }

        await loadApplication(pendingAccountType);
    });

    document.getElementById('changePhone').addEventListener('click', () => {
        otpForm.hidden = true;
        phoneForm.hidden = false;
    });
}

async function loadApplication(continueAs = 'business') {
    const { data: { user }, error } = await supabase.auth.getUser();

    if (error || !user) {
        currentUser = null;
        currentVendor = null;
        renderAuth(error?.message || '');
        return;
    }

    currentUser = user;

    const { data: vendor, error: vendorError } = await supabase
        .from('vendors')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();

    if (vendorError) {
        app.innerHTML = `<div class="center-card">
            <h2>Unable to load business profile</h2>
            <p>${escapeHtml(readableError(vendorError))}</p>
            <button id="retry" class="primary-button">Retry</button>
        </div>`;

        document.getElementById('retry').addEventListener('click', loadApplication);
        return;
    }

    if (vendor) {
        currentRole = 'vendor';
        currentVendor = vendor;
        currentCustomerRecords = [];
        await renderDashboard();
        return;
    }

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
        .select('id, name, phone, vendor_id, vendors(id, business_name, upi_id, phone)')
        .eq('auth_user_id', user.id);

    if (customerError) {
        app.innerHTML = `<div class="center-card">
            <h2>Unable to load customer bills</h2>
            <p>${escapeHtml(readableError(customerError))}</p>
        </div>`;
        return;
    }

    if (customerRecords?.length) {
        currentRole = 'customer';
        currentVendor = null;
        currentCustomerRecords = customerRecords;
        await renderCustomerPortal();
        return;
    }

    if (continueAs === 'customer') {
        const { error: signOutError } = await supabase.auth.signOut();
        if (signOutError) {
            app.innerHTML = `<div class="center-card">
                <h2>Customer account not linked</h2>
                <p>${escapeHtml(readableError(signOutError))}</p>
            </div>`;
            return;
        }
        currentUser = null;
        renderAuth('This phone number is not linked to a customer record yet. Ask the business to add your verified phone number.');
        return;
    }

    currentRole = 'vendor';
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

        const vendor = {
            id: currentUser.id,
            owner_name: document.getElementById('ownerName').value.trim(),
            business_name: document.getElementById('businessName').value.trim(),
            phone: e164Phone(currentUser.phone),
            address: document.getElementById('address').value.trim(),
            upi_id: document.getElementById('upiId').value.trim() || null
        };

        const { error } = await supabase.from('vendors').insert(vendor);

        if (error) {
            showMessage(readableError(error), 'error');
            return;
        }

        await loadApplication();
    });
}

function renderLayout(content) {
    const navigation = currentRole === 'customer'
        ? [['bills', 'My bills', 'Bills']]
        : [
            ['overview', 'Overview', 'Home'],
            ['products', 'Products', 'Stock'],
            ['customers', 'Customers', 'People'],
            ['purchases', 'Stock purchases', 'Buy'],
            ['sales', 'Sales', 'Sales'],
            ['expenses', 'Expenses', 'Costs']
        ];
    const heading = currentRole === 'customer'
        ? 'Customer bills'
        : currentVendor.business_name;

    app.innerHTML = `
        <div class="layout">
            <aside class="sidebar">
                ${brandLockup()}

                <nav>
                    ${navigation.map(([section, title, shortTitle]) => `
                        <button data-section="${section}" aria-label="${title}" title="${title}">
                            ${iconSvg(section, 'nav-icon')}
                            <span class="nav-label"><span class="nav-label-full">${title}</span><span class="nav-label-short">${shortTitle}</span></span>
                        </button>
                    `).join('')}
                </nav>

                <button id="logout" class="logout">Logout</button>
            </aside>

            <main class="main-content">
                <header class="topbar">
                    <div>
                        <h2>${escapeHtml(heading)}</h2>
                        <p class="muted">${currentRole === 'customer' ? 'Bills shared by your businesses' : 'Business management'}</p>
                    </div>
                    <div class="topbar-actions">
                        <button id="themeToggle" class="icon-button" type="button" aria-label="Toggle color theme">
                            ${iconSvg(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon')}
                            <span>${document.documentElement.dataset.theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
                        </button>
                        <button id="profileButton" class="icon-button profile-button" type="button">
                            <svg viewBox="0 0 24 24" aria-hidden="true">
                                <circle cx="12" cy="8" r="4"></circle>
                                <path d="M4 21a8 8 0 0 1 16 0"></path>
                            </svg>
                            Profile
                        </button>
                    </div>
                </header>

                <section id="content">${content}</section>
            </main>
        </div>
    `;

    document.querySelectorAll('[data-section]').forEach(button => {
        button.classList.toggle(
            'selected',
            button.dataset.section === selectedSection
        );

        button.addEventListener('click', () => {
            selectedSection = button.dataset.section;
            dashboardDrilldown = null;
            if (currentRole === 'customer') {
                renderCustomerPortal();
            } else {
                renderDashboard();
            }
        });
    });

    document.getElementById('profileButton').addEventListener('click', () => renderProfile());
    document.getElementById('themeToggle').addEventListener('click', event => {
        const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
        applyTheme(theme);
        event.currentTarget.innerHTML = `${iconSvg(theme === 'dark' ? 'sun' : 'moon')}<span>${theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>`;
    });

    document.getElementById('logout').addEventListener('click', async () => {
        const { error } = await supabase.auth.signOut();
        if (error) {
            app.querySelector('#content').innerHTML = `<p class="error-text">${escapeHtml(readableError(error))}</p>`;
            return;
        }
        currentUser = null;
        currentVendor = null;
        currentCustomerRecords = [];
        renderAuth();
    });
}

async function renderDashboard() {
    if (currentRole === 'customer') {
        await renderCustomerPortal();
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
    if (selectedSection === 'sales') {
        await renderSales();
        return;
    }
    if (selectedSection === 'expenses') {
        await renderExpenses();
        return;
    }

    const range = dateRange(dashboardPeriod);
    const [productsResult, customersResult, purchasesResult, salesResult, expensesResult] = await Promise.all([
        supabase.from('products').select('id', { count: 'exact', head: true }),
        supabase.from('customers').select('id', { count: 'exact', head: true }),
        supabase.from('purchases').select('total_amount').gte('purchase_date', range.start).lte('purchase_date', range.end),
        supabase.from('sales').select('id, total_amount, paid_amount').gte('sale_date', range.start).lte('sale_date', range.end),
        supabase.from('expenses').select('id, amount').gte('expense_date', range.start).lte('expense_date', range.end)
    ]);

    const failedResult = [productsResult, customersResult, purchasesResult, salesResult, expensesResult]
        .find(result => result.error);
    if (failedResult) {
        renderLayout(`<p class="error-text">${escapeHtml(readableError(failedResult.error))}</p>`);
        return;
    }

    const sales = salesResult.data || [];
    let profit = 0;
    let salesLinesWithoutCost = 0;
    if (sales.length) {
        const { data: items, error } = await supabase
            .from('sale_items')
            .select('quantity, unit_cost, total_amount')
            .in('sale_id', sales.map(sale => sale.id));
        if (error) {
            renderLayout(`<p class="error-text">${escapeHtml(readableError(error))}</p>`);
            return;
        }
        salesLinesWithoutCost = (items || []).filter(item => item.unit_cost == null).length;
        profit = (items || []).reduce((total, item) => {
            if (item.unit_cost == null) return total;
            return total + Number(item.total_amount) - Number(item.unit_cost) * Number(item.quantity);
        }, 0);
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
    const unpaidSales = sales.filter(sale => Number(sale.total_amount) > Number(sale.paid_amount));
    const unpaid = sales.reduce(
        (total, sale) => total + Math.max(0, Number(sale.total_amount) - Number(sale.paid_amount)), 0
    );

    renderLayout(`
        <div class="section-heading dashboard-heading">
            <div>
                <h1>Dashboard</h1>
                <p class="muted">${range.start} to ${range.end}</p>
            </div>
            <label class="period-filter">
                Period
                <select id="dashboardPeriod">
                    <option value="month" ${dashboardPeriod === 'month' ? 'selected' : ''}>This month</option>
                    <option value="week" ${dashboardPeriod === 'week' ? 'selected' : ''}>This week</option>
                </select>
            </label>
        </div>
        <p class="muted">Welcome, ${escapeHtml(currentVendor.owner_name)}.</p>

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
            <button type="button" class="stat-card dashboard-stat-card" data-dashboard-target="sales" aria-label="Open sales">
                <div class="stat-label">${iconSvg('profit')}<span>Net profit after expenses</span></div>
                <strong>${formatMoney(netProfit)}</strong>
            </button>
        </div>

        <div class="panel">
            <h3>How these totals work</h3>
            <p>Investment is stock purchased during this period. Product profit is selling price minus recorded purchase cost; net profit subtracts business expenses. Unpaid bills are shown separately.</p>
            ${salesLinesWithoutCost ? `<p class="form-hint">${salesLinesWithoutCost} historical sale line(s) have no saved purchase cost and are excluded from profit.</p>` : ''}
        </div>
    `);

    document.getElementById('dashboardPeriod').addEventListener('change', event => {
        dashboardPeriod = event.target.value;
        renderDashboard();
    });

    document.querySelectorAll('[data-dashboard-target]').forEach(card => {
        card.addEventListener('click', () => {
            selectedSection = card.dataset.dashboardTarget;
            dashboardDrilldown = {
                section: selectedSection,
                filter: card.dataset.dashboardFilter || 'all',
                start: range.start,
                end: range.end
            };
            renderDashboard();
        });
    });
}

async function renderProducts() {
    const [productsResult, customersResult, pricesResult] = await Promise.all([
        supabase.from('products').select('*').order('created_at', { ascending: false }),
        supabase.from('customers').select('id, name').order('name'),
        supabase.from('customer_product_prices')
            .select('customer_id, product_id, price, customers(name), products(name)')
            .order('created_at', { ascending: false })
    ]);
    const failedResult = [productsResult, customersResult, pricesResult]
        .find(result => result.error);

    if (failedResult) {
        renderLayout(`<p class="error-text">${escapeHtml(readableError(failedResult.error))}</p>`);
        return;
    }
    const data = productsResult.data || [];
    const customers = customersResult.data || [];
    const customerPrices = pricesResult.data || [];

    renderLayout(`
        <div class="section-heading">
            <div>
                <h1>Products</h1>
                <p class="muted">Manage your product list.</p>
            </div>
        </div>

        <form id="productForm" class="panel inline-form">
            <input id="productName" placeholder="Product name" required>
            <input id="productUnit" placeholder="Unit (packet, litre)" value="packet">
            <input id="productPrice" type="number" min="0" step="0.01"
                placeholder="Default selling price" required>
            <p class="form-hint">Stock and average purchase cost are updated through Stock purchases.</p>
            <button class="primary-button" type="submit">Add product</button>
        </form>

        <form id="customerPriceForm" class="panel transaction-form">
            <h3>Customer-specific prices</h3>
            <p class="muted">Set an individual price for a customer and product. Sales use this price automatically; otherwise the default price applies.</p>
            ${customers.length && data.length ? `
                <div class="form-grid">
                    <label>Customer<select id="priceCustomer" required>
                        <option value="">Choose customer</option>
                        ${customers.map(customer => `<option value="${customer.id}">${escapeHtml(customer.name)}</option>`).join('')}
                    </select></label>
                    <label>Product<select id="priceProduct" required>
                        <option value="">Choose product</option>
                        ${data.map(product => `<option value="${product.id}">${escapeHtml(product.name)} · default ${formatMoney(product.selling_price)}</option>`).join('')}
                    </select></label>
                    <label>Customer selling price<input id="customerPrice" type="number" min="0" step="0.01" required></label>
                </div>
                <button class="primary-button" type="submit">Save customer price</button>
            ` : '<p class="form-hint">Add at least one product and customer to set a customer-specific price.</p>'}
        </form>

        <div class="panel">
            <h3>Customer price list (${customerPrices.length})</h3>
            ${customerPrices.length ? `
                <div class="table-wrap">
                    <table>
                        <thead><tr><th>Customer</th><th>Product</th><th>Price</th></tr></thead>
                        <tbody>${customerPrices.map(rule => `
                            <tr>
                                <td>${escapeHtml(rule.customers?.name || 'Customer')}</td>
                                <td>${escapeHtml(rule.products?.name || 'Product')}</td>
                                <td>${formatMoney(rule.price)}</td>
                            </tr>
                        `).join('')}</tbody>
                    </table>
                </div>
            ` : '<p class="muted">No customer-specific prices yet.</p>'}
        </div>

        <div class="panel">
            <h3>Product list (${data.length})</h3>
            ${data.length ? `
                <div class="table-wrap">
                    <table>
                        <thead>
                            <tr><th>Name</th><th>Unit</th><th>Default price</th><th>Avg. cost</th><th>Stock</th></tr>
                        </thead>
                        <tbody>
                            ${data.map(product => `
                                <tr>
                                    <td>${escapeHtml(product.name)}</td>
                                    <td>${escapeHtml(product.unit)}</td>
                                    <td>${formatMoney(product.selling_price)}</td>
                                    <td>${formatMoney(product.cost_price)}</td>
                                    <td>${Number(product.current_stock).toLocaleString('en-IN')}</td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            ` : '<p class="muted">No products added yet.</p>'}
        </div>

        <div id="message" class="message" hidden></div>
    `);

    document.getElementById('productForm').addEventListener('submit', async event => {
        event.preventDefault();

        const product = {
            vendor_id: currentUser.id,
            name: document.getElementById('productName').value.trim(),
            unit: document.getElementById('productUnit').value.trim(),
            selling_price: Number(document.getElementById('productPrice').value)
        };

        const { error } = await supabase.from('products').insert(product);

        if (error) {
            showMessage(readableError(error), 'error');
            return;
        }

        await renderProducts();
    });

    const customerPriceForm = document.getElementById('customerPriceForm');
    if (customers.length && data.length) {
        customerPriceForm.addEventListener('submit', async event => {
            event.preventDefault();
            const priceRule = {
                vendor_id: currentUser.id,
                customer_id: document.getElementById('priceCustomer').value,
                product_id: document.getElementById('priceProduct').value,
                price: Number(document.getElementById('customerPrice').value)
            };
            const { error } = await supabase
                .from('customer_product_prices')
                .upsert(priceRule, { onConflict: 'customer_id,product_id' });
            if (error) {
                showMessage(readableError(error), 'error');
                return;
            }
            await renderProducts();
        });
    }
}

async function renderCustomers() {
    const { data, error } = await supabase
        .from('customers')
        .select('*')
        .order('created_at', { ascending: false });

    if (error) {
        renderLayout(`<p class="error-text">${escapeHtml(readableError(error))}</p>`);
        return;
    }

    renderLayout(`
        <div class="section-heading">
            <div>
                <h1>Customers</h1>
                <p class="muted">Manage your customer details.</p>
            </div>
        </div>

        <form id="customerForm" class="panel inline-form">
            <input id="customerName" placeholder="Customer name" required>
            <input id="customerPhone" type="tel" placeholder="Verified mobile, e.g. +919876543210" required>
            <select id="billingCycle">
                <option value="daily">Daily billing</option>
                <option value="monthly">Monthly billing</option>
            </select>
            <button class="primary-button" type="submit">Add customer</button>
        </form>

        <div class="panel">
            <h3>Customer list (${data.length})</h3>
            ${data.length ? `
                <div class="table-wrap">
                    <table>
                        <thead>
                            <tr><th>Name</th><th>Phone</th><th>Billing</th></tr>
                        </thead>
                        <tbody>
                            ${data.map(customer => `
                                <tr>
                                    <td>${escapeHtml(customer.name)}</td>
                                    <td>${escapeHtml(customer.phone || '-')}</td>
                                    <td>${escapeHtml(customer.billing_cycle)}</td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            ` : '<p class="muted">No customers added yet.</p>'}
        </div>

        <div id="message" class="message" hidden></div>
    `);

    document.getElementById('customerForm').addEventListener('submit', async event => {
        event.preventDefault();

        const customer = {
            vendor_id: currentUser.id,
            name: document.getElementById('customerName').value.trim(),
            phone: document.getElementById('customerPhone').value.trim(),
            billing_cycle: document.getElementById('billingCycle').value
        };

        if (!/^\+[1-9]\d{7,14}$/.test(customer.phone)) {
            showMessage('Enter the customer phone in international format, e.g. +919876543210.', 'error');
            return;
        }

        const { error } = await supabase.from('customers').insert(customer);

        if (error) {
            showMessage(readableError(error), 'error');
            return;
        }

        await renderCustomers();
    });
}

function vendorContactMarkup(vendor) {
    const phone = e164Phone(vendor?.phone);
    return phone
        ? `<a class="vendor-contact" href="tel:${escapeHtml(phone)}">Call ${escapeHtml(phone)}</a>`
        : '<span class="form-hint">No contact number listed</span>';
}

function addTransactionLine(container, products, mode, onSaleProductChange = null) {
    const row = document.createElement('div');
    row.className = 'transaction-line';

    const productSelect = document.createElement('select');
    productSelect.className = 'item-product';
    productSelect.required = true;
    productSelect.innerHTML = '<option value="">Choose product</option>';
    products.forEach(product => {
        const option = document.createElement('option');
        option.value = product.id;
        option.textContent = mode === 'sale'
            ? `${product.name} · ${Number(product.current_stock)} ${product.unit} available · default ${formatMoney(product.selling_price)}`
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
    remove.textContent = 'Remove';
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
        .order('purchase_date', { ascending: false });
    if (dashboardDrilldown?.section === 'purchases') {
        purchasesQuery = purchasesQuery
            .gte('purchase_date', dashboardDrilldown.start)
            .lte('purchase_date', dashboardDrilldown.end);
    }

    const [productsResult, purchasesResult] = await Promise.all([
        supabase.from('products').select('id, name, unit, cost_price, current_stock').order('name'),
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
                    : 'Record stock investments by date.'} Quantity updates inventory and average cost.</p>
            </div>
        </div>
        ${products.length ? `
            <form id="purchaseForm" class="panel transaction-form">
                <div class="form-grid">
                    <label>Purchase date<input id="purchaseDate" type="date" value="${localDateString(new Date())}" required></label>
                    <label>Supplier (optional)<input id="supplierName" placeholder="Supplier name"></label>
                </div>
                <h3>Purchased products</h3>
                <div id="purchaseItems" class="transaction-lines"></div>
                <button id="addPurchaseItem" class="secondary-button" type="button">Add another product</button>
                <button class="primary-button" type="submit">Save stock purchase</button>
            </form>
        ` : '<div class="panel"><p>Add products first, then record stock purchases.</p></div>'}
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

    if (!products.length) return;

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
        <form id="expenseForm" class="panel transaction-form">
            <div class="form-grid">
                <label>Date<input id="expenseDate" type="date" value="${localDateString(new Date())}" required></label>
                <label>Category<input id="expenseCategory" placeholder="Vendor cost, transport, rent..." required></label>
                <label>Amount<input id="expenseAmount" type="number" min="0.01" step="0.01" placeholder="Amount" required></label>
                <label>Description<input id="expenseDescription" placeholder="Optional details"></label>
            </div>
            <button class="primary-button" type="submit">Add expense</button>
        </form>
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

    document.getElementById('expenseForm').addEventListener('submit', async event => {
        event.preventDefault();
        const expense = {
            vendor_id: currentUser.id,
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

async function renderSales() {
    let salesQuery = supabase.from('sales')
        .select('id, sale_date, total_amount, paid_amount, payment_status, customers(name), sale_items(quantity, unit_price, total_amount, products(name, unit))', { count: 'exact' })
        .order('sale_date', { ascending: false });
    if (dashboardDrilldown?.section === 'sales') {
        salesQuery = salesQuery
            .gte('sale_date', dashboardDrilldown.start)
            .lte('sale_date', dashboardDrilldown.end);
        if (dashboardDrilldown.filter === 'unpaid') {
            salesQuery = salesQuery.neq('payment_status', 'paid');
        } else if (dashboardDrilldown.filter === 'payments') {
            salesQuery = salesQuery.gt('paid_amount', 0);
        }
    }
    const [productsResult, customersResult, salesResult, customerPricesResult] = await Promise.all([
        supabase.from('products').select('id, name, unit, selling_price, current_stock').order('name'),
        supabase.from('customers').select('id, name, phone').order('name'),
        salesQuery,
        supabase.from('customer_product_prices').select('customer_id, product_id, price')
    ]);
    const failedResult = [productsResult, customersResult, salesResult, customerPricesResult]
        .find(result => result.error);
    if (failedResult) {
        renderLayout(`<p class="error-text">${escapeHtml(readableError(failedResult.error))}</p>`);
        return;
    }

    const products = productsResult.data || [];
    const customers = customersResult.data || [];
    const sales = salesResult.data || [];
    const customerPrices = new Map((customerPricesResult.data || []).map(rule => [
        `${rule.customer_id}:${rule.product_id}`,
        Number(rule.price)
    ]));
    renderLayout(`
        <div class="section-heading">
            <div>
                <h1>${dashboardDrilldown?.section === 'sales' && dashboardDrilldown.filter === 'unpaid'
                    ? `Unpaid bills (${salesResult.count ?? sales.length})`
                    : dashboardDrilldown?.section === 'sales' && dashboardDrilldown.filter === 'payments'
                        ? `Sales with payments (${salesResult.count ?? sales.length})`
                        : `Sales and bills (${salesResult.count ?? sales.length})`}</h1>
                <p class="muted">${dashboardDrilldown?.section === 'sales'
                    ? `Showing ${dashboardDrilldown.start} to ${dashboardDrilldown.end}.`
                    : 'Choose a customer and record each product sold.'}</p>
            </div>
        </div>
        ${products.length && customers.length ? `
            <form id="saleForm" class="panel transaction-form">
                <div class="form-grid">
                    <label>Sale date<input id="saleDate" type="date" value="${localDateString(new Date())}" required></label>
                    <label>Customer
                        <select id="saleCustomer" required>
                            <option value="">Choose customer</option>
                            ${customers.map(customer => `<option value="${customer.id}">${escapeHtml(customer.name)} · ${escapeHtml(customer.phone || '')}</option>`).join('')}
                        </select>
                    </label>
                </div>
                <h3>Products sold</h3>
                <div id="saleItems" class="transaction-lines"></div>
                <button id="addSaleItem" class="secondary-button" type="button">Add another product</button>
                <label>Payment status
                    <select id="salePaid">
                        <option value="false">Payment not yet made</option>
                        <option value="true">Payment made</option>
                    </select>
                </label>
                <p class="form-hint">Mark payment made only after you have confirmed receipt. UPI links do not verify payment automatically.</p>
                <button class="primary-button" type="submit">Save bill and update stock</button>
            </form>
        ` : '<div class="panel"><p>Add at least one product and one customer before recording a sale.</p></div>'}
        <div class="panel">
            <h3>Recent bills (${salesResult.count ?? sales.length})</h3>
            ${sales.length ? `
                <div class="transaction-list">
                    ${sales.map(sale => `
                        <article class="sale-card">
                            <div class="sale-card-heading">
                                <div><strong>${escapeHtml(sale.customers?.name || 'Customer')}</strong><span>${escapeHtml(sale.sale_date)}</span></div>
                                <div class="sale-total"><strong>${formatMoney(sale.total_amount)}</strong><span class="payment-badge ${sale.payment_status === 'paid' ? 'paid' : 'unpaid'}">${sale.payment_status === 'paid' ? 'Payment made' : 'Payment not yet made'}</span></div>
                            </div>
                            <ul>${(sale.sale_items || []).map(item => `
                                <li>${escapeHtml(item.products?.name || 'Product')} · ${Number(item.quantity)} ${escapeHtml(item.products?.unit || '')} × ${formatMoney(item.unit_price)}</li>
                            `).join('')}</ul>
                            ${sale.payment_status !== 'paid' ? `<button class="secondary-button" data-confirm-sale="${sale.id}" type="button">Confirm payment received</button>` : ''}
                        </article>
                    `).join('')}
                </div>
            ` : '<p class="muted">No bills recorded yet.</p>'}
        </div>
        <div id="message" class="message" hidden></div>
    `);

    if (products.length && customers.length) {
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
            const customPrice = customerPrices.get(`${customerId}:${productId}`);
            priceLabel.textContent = customPrice == null
                ? `Default price ${formatMoney(product.selling_price)}`
                : `Customer price ${formatMoney(customPrice)}`;
        };
        addTransactionLine(itemContainer, products, 'sale', updateSalePrice);
        document.getElementById('addSaleItem').addEventListener('click', () => {
            addTransactionLine(itemContainer, products, 'sale', updateSalePrice);
        });
        document.getElementById('saleCustomer').addEventListener('change', () => {
            itemContainer.querySelectorAll('.transaction-line').forEach(updateSalePrice);
        });
        document.getElementById('saleForm').addEventListener('submit', async event => {
            event.preventDefault();
            const items = [...itemContainer.querySelectorAll('.transaction-line')].map(row => ({
                product_id: row.querySelector('.item-product').value,
                quantity: Number(row.querySelector('.item-quantity').value)
            }));
            if (items.some(item => !item.product_id || item.quantity <= 0)) {
                showMessage('Choose a product and enter a positive quantity.', 'error');
                return;
            }

            const { error } = await supabase.rpc('record_sale', {
                p_customer_id: document.getElementById('saleCustomer').value,
                p_sale_date: document.getElementById('saleDate').value,
                p_items: items,
                p_paid: document.getElementById('salePaid').value === 'true'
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
            button.disabled = true;
            const { error } = await supabase.rpc('confirm_sale_paid', {
                p_sale_id: button.dataset.confirmSale
            });
            if (error) {
                showMessage(readableError(error), 'error');
                button.disabled = false;
                return;
            }
            await renderSales();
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

async function renderCustomerPortal() {
    selectedSection = 'bills';
    const customerIds = currentCustomerRecords.map(customer => customer.id);
    if (!customerIds.length) {
        renderLayout('<p class="muted">No business has linked a bill to your phone number yet.</p>');
        return;
    }

    const { data: sales, error } = await supabase
        .from('sales')
        .select('id, sale_date, total_amount, paid_amount, payment_status, vendors(business_name, upi_id, phone), sale_items(quantity, unit_price, total_amount, products(name, unit))')
        .in('customer_id', customerIds)
        .order('sale_date', { ascending: false });

    if (error) {
        renderLayout(`<p class="error-text">${escapeHtml(readableError(error))}</p>`);
        return;
    }

    renderLayout(`
        <h1>My bills</h1>
        <p class="muted">Signed in with ${escapeHtml(e164Phone(currentUser.phone) || 'your verified phone number')}.</p>
        ${sales?.length ? `
            <div class="transaction-list">
                ${sales.map(sale => {
                    const vendor = sale.vendors || {};
                    const dueAmount = Math.max(0, Number(sale.total_amount) - Number(sale.paid_amount));
                    const paymentLink = upiPaymentLink(sale, vendor, dueAmount);
                    return `
                        <article class="sale-card customer-bill">
                            <div class="sale-card-heading">
                                <div><strong>${escapeHtml(vendor.business_name || 'Business')}</strong><span>Bill · ${escapeHtml(sale.sale_date)}</span></div>
                                <div class="sale-total">
                                    <strong>${formatMoney(sale.total_amount)}</strong>
                                    <span class="payment-badge ${sale.payment_status === 'paid' ? 'paid' : 'unpaid'}">${sale.payment_status === 'paid' ? 'Payment made' : 'Payment not yet made'}</span>
                                </div>
                            </div>
                            ${vendorContactMarkup(vendor)}
                            <ul>${(sale.sale_items || []).map(item => `
                                <li>${escapeHtml(item.products?.name || 'Product')} · ${Number(item.quantity)} ${escapeHtml(item.products?.unit || '')} × ${formatMoney(item.unit_price)} — ${formatMoney(item.total_amount)}</li>
                            `).join('')}</ul>
                            ${dueAmount > 0 && paymentLink ? `
                                <p class="bill-due">Due: <strong>${formatMoney(dueAmount)}</strong></p>
                                <a class="primary-button upi-button" href="${escapeHtml(paymentLink)}">Pay with UPI</a>
                                <p class="form-hint">After payment, the business must confirm receipt before this bill is marked paid.</p>
                            ` : dueAmount > 0 ? `
                                <p class="bill-due">Due: <strong>${formatMoney(dueAmount)}</strong></p>
                                <p class="form-hint">Contact the business to arrange payment.</p>
                            ` : ''}
                        </article>
                    `;
                }).join('')}
            </div>
        ` : '<div class="panel"><p>No bills yet. Bills from your linked businesses will appear here.</p></div>'}
        <div class="panel">
            <h3>Linked businesses</h3>
            <ul class="business-list">${currentCustomerRecords.map(customer => `
                <li>
                    <span>${escapeHtml(customer.vendors?.business_name || 'Business')}</span>
                    ${vendorContactMarkup(customer.vendors)}
                </li>
            `).join('')}</ul>
        </div>
    `);
}

function renderProfile(message = '', type = 'success') {
    const vendorProfile = currentRole === 'vendor' ? `
        <form id="vendorProfileForm" class="panel settings-form">
            <h3>Business profile</h3>
            <label>Owner name<input id="profileOwnerName" value="${escapeHtml(currentVendor.owner_name || '')}" required></label>
            <label>Business name<input id="profileBusinessName" value="${escapeHtml(currentVendor.business_name || '')}" required></label>
            <label>Business address<textarea id="profileAddress">${escapeHtml(currentVendor.address || '')}</textarea></label>
            <label>UPI ID<input id="profileUpi" value="${escapeHtml(currentVendor.upi_id || '')}" placeholder="business@upi"></label>
            <button class="primary-button" type="submit">Save business profile</button>
        </form>
    ` : `
        <div class="panel">
            <h3>Customer account</h3>
            <p class="muted">Your bills are linked to your verified phone number.</p>
        </div>
    `;

    app.querySelector('#content').innerHTML = `
        <h1>Profile and security</h1>
        <p class="muted">Email changes require email verification. Phone changes require an SMS verification code.</p>
        ${message ? `<div id="message" class="message ${type}">${escapeHtml(message)}</div>` : '<div id="message" class="message" hidden></div>'}
        ${vendorProfile}
        <form id="emailForm" class="panel settings-form">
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
        <section class="panel install-panel" aria-labelledby="installHeading">
            <div class="install-copy">
                <h3 id="installHeading">Install Business Tracker</h3>
                <p id="installStatus" class="muted">${appInstalled
                    ? 'Business Tracker is installed on this device.'
                    : 'Add the app to your home screen for quick, full-screen access.'}</p>
            </div>
            <button id="installAppButton" class="primary-button install-button" type="button" ${deferredInstallPrompt && !appInstalled ? '' : 'hidden'}>
                Install on this phone
            </button>
            <p class="form-hint install-help">If no install button appears, use your browser menu and choose <strong>Add to Home Screen</strong> or <strong>Install app</strong>. On iPhone, open this page in Safari, tap Share, then Add to Home Screen.</p>
        </section>
        ${pendingPhoneChange ? `
            <form id="phoneOtpForm" class="panel settings-form">
                <h3>Verify new phone</h3>
                <p class="muted">Enter the code sent to ${escapeHtml(pendingPhoneChange)}.</p>
                <label>SMS code<input id="phoneChangeOtp" inputmode="numeric" autocomplete="one-time-code" required></label>
                <button class="primary-button" type="submit">Verify phone number</button>
            </form>
        ` : ''}
    `;

    document.getElementById('installAppButton').addEventListener('click', async () => {
        if (!deferredInstallPrompt) return;
        const promptEvent = deferredInstallPrompt;
        deferredInstallPrompt = null;
        try {
            await promptEvent.prompt();
            const { outcome } = await promptEvent.userChoice;
            if (outcome === 'accepted') {
                appInstalled = true;
                document.getElementById('installStatus').textContent = 'Business Tracker is installed on this device.';
            } else {
                renderProfile('Installation was cancelled. You can install later from your browser menu.', 'error');
            }
            document.getElementById('installAppButton').hidden = true;
        } catch (error) {
            renderProfile(`Could not start installation: ${error.message || 'Please use your browser menu to install the app.'}`, 'error');
        }
    });

    document.getElementById('emailForm').addEventListener('submit', async event => {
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

    document.getElementById('phoneForm').addEventListener('submit', async event => {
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
            const updatedProfile = {
                owner_name: document.getElementById('profileOwnerName').value.trim(),
                business_name: document.getElementById('profileBusinessName').value.trim(),
                address: document.getElementById('profileAddress').value.trim(),
                upi_id: document.getElementById('profileUpi').value.trim() || null
            };
            const { error } = await supabase
                .from('vendors')
                .update(updatedProfile)
                .eq('id', currentUser.id);
            if (error) {
                renderProfile(readableError(error), 'error');
                return;
            }
            currentVendor = { ...currentVendor, ...updatedProfile };
            renderProfile('Business profile saved.');
        });
    }
}

supabase.auth.onAuthStateChange(event => {
    if (event === 'SIGNED_OUT') {
        currentUser = null;
        currentVendor = null;
        currentCustomerRecords = [];
        currentRole = 'vendor';
        renderAuth();
    }
});

loadApplication();