const express = require('express');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const cors = require('cors');

const app = express();
app.use(express.json());
app.use(cors());

// اطلاعات دیتابیس را اینجا وارد کن
const dbConfig = {
  host: 'localhost',
  user: 'root',
  password: '',
  database: 'rayanap.db',
};

app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password)
    return res.status(400).json({ error: 'نام کاربری و رمز عبور الزامی است' });

  try {
    const conn = await mysql.createConnection(dbConfig);
    const [rows] = await conn.execute(
      'SELECT * FROM users WHERE username = ? OR email = ?',
      [username, username]
    );
    await conn.end();

    if (rows.length === 0)
      return res.status(401).json({ error: 'نام کاربری یا رمز عبور اشتباه است' });

    const user = rows[0];
    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch)
      return res.status(401).json({ error: 'نام کاربری یا رمز عبور اشتباه است' });

    // اطلاعات کاربر را برگردان (بدون پسورد)
    res.json({
      success: true,
      message: 'ورود موفقیت‌آمیز',
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        full_name: user.full_name,
        role: user.role,
      },
    });
  } catch (err) {
    res.status(500).json({ error: 'خطای سرور: ' + err.message });
  }
});

const PORT = 3000;
app.listen(PORT, () => {
  console.log(`API server running on port ${PORT}`);
});