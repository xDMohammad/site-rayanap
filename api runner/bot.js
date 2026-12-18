const express = require('express');
const cors = require('cors');
const sqlite3 = require('sqlite3').verbose();

const app = express();
const db = new sqlite3.Database('./db/rayanap.db');

app.use(cors()); // اجازه دسترسی از همه کلاینت‌ها (برای تست)
app.use(express.json());

// API برای دریافت لیست محصولات
app.get('/api/products', (req, res) => {
  db.all('SELECT * FROM products', [], (err, rows) => {
    if (err) {
      return res.status(500).json({error: err.message});
    }
    res.json(rows);
  });
});

// سرور را روی پورت 3000 اجرا کن
app.listen(3000, () => {
  console.log('API server running on port 3000');
});