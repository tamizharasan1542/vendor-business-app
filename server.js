require("dotenv").config();
const express = require("express");
const session = require("express-session");
const SQLiteStore = require("connect-sqlite3")(session);
const path = require("path");
const fs = require("fs");
const bcrypt = require("bcryptjs");
const db = require("./src/db");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(session({
  store: new SQLiteStore({ db: "sessions.sqlite", dir: path.join(__dirname, "data") }),
  secret: process.env.SESSION_SECRET || "local-development-secret-change-me",
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "lax", secure: isProduction, maxAge: 7 * 24 * 60 * 60 * 1000 }
}));

function requireAuth(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: "Please log in." });
  next();
}
function businessId(req) { return req.session.businessId; }
function number(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) throw new Error("Enter a valid non-negative amount.");
  return n;
}
function clean(value, label) {
  const v = String(value ?? "").trim();
  if (!v) throw new Error(`${label} is required.`);
  return v;
}
function handle(fn) {
  return (req, res) => {
    try { fn(req, res); }
    catch (e) { res.status(400).json({ error: e.message || "Something went wrong." }); }
  };
}

app.post("/api/register", handle((req, res) => {
  const name = clean(req.body.name, "Your name");
  const email = clean(req.body.email, "Email").toLowerCase();
  const password = clean(req.body.password, "Password");
  const businessName = clean(req.body.businessName, "Business name");
  if (password.length < 8) throw new Error("Password must be at least 8 characters.");
  if (db.prepare("SELECT id FROM users WHERE email = ?").get(email)) throw new Error("This email is already registered.");
  const passwordHash = bcrypt.hashSync(password, 12);
  const result = db.prepare("INSERT INTO businesses (name, description, owner_name) VALUES (?, ?, ?)")
    .run(businessName, String(req.body.description || "").trim(), name);
  const bId = result.lastInsertRowid;
  const user = db.prepare("INSERT INTO users (business_id, name, email, password_hash) VALUES (?, ?, ?, ?)")
    .run(bId, name, email, passwordHash);
  req.session.userId = user.lastInsertRowid;
  req.session.businessId = bId;
  req.session.userName = name;
  res.json({ ok: true });
}));

app.post("/api/login", handle((req, res) => {
  const email = clean(req.body.email, "Email").toLowerCase();
  const password = clean(req.body.password, "Password");
  const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) throw new Error("Invalid email or password.");
  req.session.userId = user.id;
  req.session.businessId = user.business_id;
  req.session.userName = user.name;
  res.json({ ok: true });
}));
app.post("/api/logout", (req, res) => req.session.destroy(() => res.json({ ok: true })));
app.get("/api/me", requireAuth, (req, res) => {
  const business = db.prepare("SELECT * FROM businesses WHERE id = ?").get(businessId(req));
  res.json({ user: { name: req.session.userName }, business });
});

app.get("/api/dashboard", requireAuth, handle((req, res) => {
  const b = businessId(req);
  const month = new Date().toISOString().slice(0, 7);
  const today = new Date().toISOString().slice(0, 10);
  const salesToday = db.prepare("SELECT COALESCE(SUM(total),0) v FROM sales WHERE business_id=? AND date(created_at)=?").get(b, today).v;
  const salesMonth = db.prepare("SELECT COALESCE(SUM(total),0) v FROM sales WHERE business_id=? AND substr(created_at,1,7)=?").get(b, month).v;
  const purchasesMonth = db.prepare("SELECT COALESCE(SUM(total),0) v FROM purchases WHERE business_id=? AND substr(purchase_date,1,7)=?").get(b, month).v;
  const receivedMonth = db.prepare("SELECT COALESCE(SUM(amount),0) v FROM payments WHERE business_id=? AND substr(paid_at,1,7)=?").get(b, month).v;
  const outstanding = db.prepare("SELECT COALESCE(SUM(total-paid_amount),0) v FROM sales WHERE business_id=?").get(b).v;
  const customers = db.prepare("SELECT COUNT(*) v FROM customers WHERE business_id=? AND active=1").get(b).v;
  res.json({ salesToday, salesMonth, purchasesMonth, receivedMonth, outstanding, customers, grossMarginEstimate: salesMonth - purchasesMonth });
}));

app.get("/api/products", requireAuth, (req,res) => res.json(db.prepare("SELECT * FROM products WHERE business_id=? ORDER BY name").all(businessId(req))));
app.post("/api/products", requireAuth, handle((req,res) => {
  const name=clean(req.body.name,"Product name"), unit=String(req.body.unit||"packet");
  const cost=number(req.body.costPrice), price=number(req.body.sellingPrice);
  const stock=number(req.body.stock||0);
  const r=db.prepare("INSERT INTO products (business_id,name,unit,cost_price,selling_price,stock) VALUES (?,?,?,?,?,?)")
    .run(businessId(req),name,unit,cost,price,stock);
  res.json({id:r.lastInsertRowid});
}));
app.put("/api/products/:id", requireAuth, handle((req,res) => {
  const r=db.prepare("UPDATE products SET name=?,unit=?,cost_price=?,selling_price=?,stock=? WHERE id=? AND business_id=?")
    .run(clean(req.body.name,"Product name"),String(req.body.unit||"packet"),number(req.body.costPrice),number(req.body.sellingPrice),number(req.body.stock||0),req.params.id,businessId(req));
  if (!r.changes) throw new Error("Product not found.");
  res.json({ok:true});
}));
app.delete("/api/products/:id", requireAuth, (req,res) => {
  db.prepare("DELETE FROM products WHERE id=? AND business_id=?").run(req.params.id,businessId(req));
  res.json({ok:true});
});

app.get("/api/customers", requireAuth, (req,res) => res.json(db.prepare("SELECT * FROM customers WHERE business_id=? ORDER BY name").all(businessId(req))));
app.post("/api/customers", requireAuth, handle((req,res) => {
  const r=db.prepare("INSERT INTO customers (business_id,name,phone,address,billing_cycle) VALUES (?,?,?,?,?)")
    .run(businessId(req),clean(req.body.name,"Customer name"),String(req.body.phone||"").trim(),String(req.body.address||"").trim(),req.body.billingCycle==="monthly"?"monthly":"daily");
  res.json({id:r.lastInsertRowid});
}));
app.put("/api/customers/:id", requireAuth, handle((req,res) => {
  const r=db.prepare("UPDATE customers SET name=?,phone=?,address=?,billing_cycle=? WHERE id=? AND business_id=?")
    .run(clean(req.body.name,"Customer name"),String(req.body.phone||"").trim(),String(req.body.address||"").trim(),req.body.billingCycle==="monthly"?"monthly":"daily",req.params.id,businessId(req));
  if (!r.changes) throw new Error("Customer not found.");
  res.json({ok:true});
}));
app.delete("/api/customers/:id", requireAuth, (req,res) => {
  db.prepare("UPDATE customers SET active=0 WHERE id=? AND business_id=?").run(req.params.id,businessId(req));
  res.json({ok:true});
});

app.post("/api/purchases", requireAuth, handle((req,res) => {
  const product=db.prepare("SELECT * FROM products WHERE id=? AND business_id=?").get(req.body.productId,businessId(req));
  if (!product) throw new Error("Select a valid product.");
  const qty=number(req.body.quantity), rate=number(req.body.unitCost);
  if (qty<=0) throw new Error("Quantity must be greater than zero.");
  const total=qty*rate;
  const tx=db.transaction(() => {
    const r=db.prepare("INSERT INTO purchases (business_id,product_id,quantity,unit_cost,total,purchase_date,note) VALUES (?,?,?,?,?,?,?)")
      .run(businessId(req),product.id,qty,rate,total,req.body.date||new Date().toISOString().slice(0,10),String(req.body.note||""));
    db.prepare("UPDATE products SET stock=stock+?, cost_price=? WHERE id=? AND business_id=?").run(qty,rate,product.id,businessId(req));
    return r.lastInsertRowid;
  });
  res.json({id:tx()});
}));
app.get("/api/purchases", requireAuth, (req,res) => res.json(db.prepare(`SELECT p.*, pr.name product_name FROM purchases p JOIN products pr ON pr.id=p.product_id WHERE p.business_id=? ORDER BY p.purchase_date DESC,p.id DESC`).all(businessId(req))));

app.post("/api/sales", requireAuth, handle((req,res) => {
  const customer=db.prepare("SELECT * FROM customers WHERE id=? AND business_id=? AND active=1").get(req.body.customerId,businessId(req));
  if (!customer) throw new Error("Select a valid customer.");
  if (!Array.isArray(req.body.items) || !req.body.items.length) throw new Error("Add at least one product.");
  const items=req.body.items.map(item=>{
    const p=db.prepare("SELECT * FROM products WHERE id=? AND business_id=?").get(item.productId,businessId(req));
    if(!p) throw new Error("Invalid product.");
    const qty=number(item.quantity), rate=number(item.unitPrice);
    if(qty<=0) throw new Error("Quantity must be greater than zero.");
    return {p,qty,rate,total:qty*rate};
  });
  const total=items.reduce((s,i)=>s+i.total,0);
  const tx=db.transaction(()=>{
    const r=db.prepare("INSERT INTO sales (business_id,customer_id,total,paid_amount,created_at,note) VALUES (?,?,?,?,?,?)")
      .run(businessId(req),customer.id,total,0,req.body.date||new Date().toISOString(),String(req.body.note||""));
    const saleId=r.lastInsertRowid;
    const add=db.prepare("INSERT INTO sale_items (sale_id,product_id,quantity,unit_price,line_total) VALUES (?,?,?,?,?)");
    const stock=db.prepare("UPDATE products SET stock=stock-? WHERE id=? AND business_id=?");
    items.forEach(i=>{add.run(saleId,i.p.id,i.qty,i.rate,i.total);stock.run(i.qty,i.p.id,businessId(req));});
    return saleId;
  });
  res.json({id:tx(),total});
}));
app.get("/api/sales", requireAuth, (req,res) => res.json(db.prepare(`SELECT s.*, c.name customer_name,c.phone FROM sales s JOIN customers c ON c.id=s.customer_id WHERE s.business_id=? ORDER BY s.created_at DESC,s.id DESC LIMIT 200`).all(businessId(req))));
app.get("/api/sales/:id", requireAuth, handle((req,res)=>{
  const sale=db.prepare(`SELECT s.*,c.name customer_name,c.phone,c.billing_cycle FROM sales s JOIN customers c ON c.id=s.customer_id WHERE s.id=? AND s.business_id=?`).get(req.params.id,businessId(req));
  if(!sale) throw new Error("Sale not found.");
  sale.items=db.prepare(`SELECT si.*,p.name product_name,p.unit FROM sale_items si JOIN products p ON p.id=si.product_id WHERE si.sale_id=?`).all(sale.id);
  sale.payments=db.prepare("SELECT * FROM payments WHERE sale_id=? ORDER BY paid_at").all(sale.id);
  res.json(sale);
}));
app.post("/api/sales/:id/payments", requireAuth, handle((req,res)=>{
  const sale=db.prepare("SELECT * FROM sales WHERE id=? AND business_id=?").get(req.params.id,businessId(req));
  if(!sale) throw new Error("Sale not found.");
  const amount=number(req.body.amount);
  if(amount<=0 || amount>sale.total-sale.paid_amount) throw new Error("Payment must be greater than zero and cannot exceed the balance.");
  const tx=db.transaction(()=>{
    db.prepare("INSERT INTO payments (business_id,sale_id,amount,method,note) VALUES (?,?,?,?,?)")
      .run(businessId(req),sale.id,amount,String(req.body.method||"cash"),String(req.body.note||""));
    db.prepare("UPDATE sales SET paid_amount=paid_amount+? WHERE id=?").run(amount,sale.id);
  });
  tx(); res.json({ok:true});
}));
app.get("/api/reports/monthly", requireAuth, (req,res)=>{
  const b=businessId(req), month=String(req.query.month||new Date().toISOString().slice(0,7));
  const sales=db.prepare("SELECT COALESCE(SUM(total),0) total,COALESCE(SUM(paid_amount),0) received,COUNT(*) count FROM sales WHERE business_id=? AND substr(created_at,1,7)=?").get(b,month);
  const purchases=db.prepare("SELECT COALESCE(SUM(total),0) total FROM purchases WHERE business_id=? AND substr(purchase_date,1,7)=?").get(b,month);
  const expenses=db.prepare("SELECT COALESCE(SUM(amount),0) total FROM expenses WHERE business_id=? AND substr(expense_date,1,7)=?").get(b,month);
  res.json({month,sales:sales.total,received:sales.received,pending:sales.total-sales.received,purchaseCost:purchases.total,expenses:expenses.total,estimatedNet:sales.total-purchases.total-expenses.total,saleCount:sales.count});
});
app.post("/api/expenses", requireAuth, handle((req,res)=>{
  const r=db.prepare("INSERT INTO expenses (business_id,title,amount,expense_date,note) VALUES (?,?,?,?,?)")
    .run(businessId(req),clean(req.body.title,"Expense title"),number(req.body.amount),req.body.date||new Date().toISOString().slice(0,10),String(req.body.note||""));
  res.json({id:r.lastInsertRowid});
}));
app.get("/api/expenses", requireAuth, (req,res)=>res.json(db.prepare("SELECT * FROM expenses WHERE business_id=? ORDER BY expense_date DESC,id DESC").all(businessId(req))));

const publicDir=path.join(__dirname,"public");
app.use(express.static(publicDir));
app.get("*",(req,res)=>res.sendFile(path.join(publicDir,"index.html")));
fs.mkdirSync(path.join(__dirname,"data"),{recursive:true});
app.listen(PORT,()=>console.log(`Vendor Business App running at http://localhost:${PORT}`));
