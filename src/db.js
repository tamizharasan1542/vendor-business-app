const fs = require("fs");
const path = require("path");
const Database = require("better-sqlite3");
const dir = path.join(__dirname, "..", "data");
fs.mkdirSync(dir, { recursive: true });
const db = new Database(path.join(dir, "business.sqlite"));
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
db.exec(`
CREATE TABLE IF NOT EXISTS businesses (
 id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, description TEXT DEFAULT '',
 owner_name TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY AUTOINCREMENT, business_id INTEGER NOT NULL REFERENCES businesses(id),
 name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
 created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS products (
 id INTEGER PRIMARY KEY AUTOINCREMENT, business_id INTEGER NOT NULL REFERENCES businesses(id),
 name TEXT NOT NULL, unit TEXT NOT NULL DEFAULT 'packet', cost_price REAL NOT NULL DEFAULT 0,
 selling_price REAL NOT NULL DEFAULT 0, stock REAL NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS customers (
 id INTEGER PRIMARY KEY AUTOINCREMENT, business_id INTEGER NOT NULL REFERENCES businesses(id),
 name TEXT NOT NULL, phone TEXT DEFAULT '', address TEXT DEFAULT '',
 billing_cycle TEXT NOT NULL DEFAULT 'daily', active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS purchases (
 id INTEGER PRIMARY KEY AUTOINCREMENT, business_id INTEGER NOT NULL REFERENCES businesses(id),
 product_id INTEGER NOT NULL REFERENCES products(id), quantity REAL NOT NULL,
 unit_cost REAL NOT NULL, total REAL NOT NULL, purchase_date TEXT NOT NULL, note TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS sales (
 id INTEGER PRIMARY KEY AUTOINCREMENT, business_id INTEGER NOT NULL REFERENCES businesses(id),
 customer_id INTEGER NOT NULL REFERENCES customers(id), total REAL NOT NULL,
 paid_amount REAL NOT NULL DEFAULT 0, created_at TEXT NOT NULL, note TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS sale_items (
 id INTEGER PRIMARY KEY AUTOINCREMENT, sale_id INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
 product_id INTEGER NOT NULL REFERENCES products(id), quantity REAL NOT NULL,
 unit_price REAL NOT NULL, line_total REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS payments (
 id INTEGER PRIMARY KEY AUTOINCREMENT, business_id INTEGER NOT NULL REFERENCES businesses(id),
 sale_id INTEGER NOT NULL REFERENCES sales(id), amount REAL NOT NULL,
 method TEXT NOT NULL DEFAULT 'cash', note TEXT DEFAULT '', paid_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS expenses (
 id INTEGER PRIMARY KEY AUTOINCREMENT, business_id INTEGER NOT NULL REFERENCES businesses(id),
 title TEXT NOT NULL, amount REAL NOT NULL, expense_date TEXT NOT NULL, note TEXT DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_products_business ON products(business_id);
CREATE INDEX IF NOT EXISTS idx_customers_business ON customers(business_id);
CREATE INDEX IF NOT EXISTS idx_sales_business_date ON sales(business_id,created_at);
`);
module.exports = db;
