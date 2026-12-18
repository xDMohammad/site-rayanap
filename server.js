const express = require('express');
const cors = require('cors');
const path = require('path');
const db = require('./db/connection');
require('dotenv').config();
const jwt = require('jsonwebtoken');
const multer = require('multer');
const fs = require('fs');

const app = express();

// CORS Configuration - Allow all origins for external access
app.use(cors({
    origin: '*', // Allow all origins
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    credentials: true
}));

// Middleware
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use((req, res, next) => {
    if (/\.(?:css|js|png|jpe?g|gif|webp|svg|ico|woff2?)$/i.test(req.path)) {
        res.setHeader('Cache-Control', 'public, max-age=86400');
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
});
const publicDir = path.join(__dirname, 'public');
const htmlDir = path.join(publicDir, 'html');

app.use('/css', express.static(path.join(publicDir, 'css'), { maxAge: '7d' }));
app.use('/js', express.static(path.join(publicDir, 'js'), { maxAge: '7d' }));
app.use('/images', express.static(path.join(publicDir, 'images'), { maxAge: '7d' }));
app.use('/uploads', express.static(path.join(publicDir, 'uploads'), { maxAge: '7d' }));
app.use(express.static(publicDir, { maxAge: '7d' }));

app.get('/styles.css', (req, res) => res.redirect(301, '/css/styles.css'));
app.get('/script.js', (req, res) => res.redirect(301, '/js/script.js'));
app.get('/cart.js', (req, res) => res.redirect(301, '/js/cart.js'));
app.get('/category-template.js', (req, res) => res.redirect(301, '/js/category-template.js'));
app.get('/verify_otp.js', (req, res) => res.redirect(301, '/js/verify_otp.js'));

// Security headers
app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
    next();
});

// JWT Secret - should be in .env file
const ACCESS_TOKEN_SECRET = process.env.ACCESS_TOKEN_SECRET || 'your-default-secret-key';

// --- Multer Configuration for Product Images ---
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        const dir = 'public/uploads/products';
        // Create directory if it doesn't exist
        if (!require('fs').existsSync(dir)) {
            require('fs').mkdirSync(dir, { recursive: true });
        }
        cb(null, dir);
    },
    filename: function (req, file, cb) {
        // Create a unique filename
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const extension = path.extname(file.originalname);
        cb(null, file.fieldname + '-' + uniqueSuffix + extension);
    }
});

const upload = multer({ storage: storage });

// --- Multer Configuration for Software ---
const softwareStorage = multer.diskStorage({
    destination: function (req, file, cb) {
        // Based on the field name, save to different subdirectories
        const dir = file.fieldname === 'image' 
            ? 'public/uploads/software/images' 
            : 'public/uploads/software/files';
        
        if (!require('fs').existsSync(dir)) {
            require('fs').mkdirSync(dir, { recursive: true });
        }
        cb(null, dir);
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const extension = path.extname(file.originalname);
        cb(null, file.fieldname + '-' + uniqueSuffix + extension);
    }
});

const softwareUpload = multer({ storage: softwareStorage });

// --- Multer Configuration for Company Product Images ---
const companyProductStorage = multer.diskStorage({
    destination: function (req, file, cb) {
        const dir = 'public/uploads/company_products';
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        cb(null, dir);
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const extension = path.extname(file.originalname);
        cb(null, 'product-' + uniqueSuffix + extension);
    }
});
const companyProductUpload = multer({ storage: companyProductStorage });
// --- End Multer Configuration ---

const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (token == null) return res.sendStatus(401);

    jwt.verify(token, ACCESS_TOKEN_SECRET, (err, decodedUser) => {
        console.log('[DEBUG] authenticateToken: Verifying token.');
        if (err) {
            console.log('[DEBUG] authenticateToken: Invalid token.', err);
            return res.sendStatus(403); // Invalid token
        }
        console.log('[DEBUG] authenticateToken: Token decoded:', decodedUser);

        // Token is valid, now fetch the latest user data from DB to ensure it's fresh
        const userId = decodedUser.id;
        
        // Check if the user is a co-worker or a regular user to query the correct table
        if (decodedUser.isCoWorker) {
            console.log('[DEBUG] authenticateToken: User is a co-worker. Checking co_workers table.');
            db.get('SELECT * FROM co_workers WHERE id = ?', [userId], (dbErr, freshUser) => {
                if (dbErr || !freshUser) {
                    console.log('[DEBUG] authenticateToken: Co-worker not found in DB.', { dbErr, freshUser });
                    return res.sendStatus(403); // User not found or DB error
                }
                // Attach fresh user data to the request
                req.user = {
                    id: freshUser.id,
                    username: freshUser.username,
                    firstname: freshUser.firstname,
                    isCoWorker: true,
                    verified: freshUser.verified === 1
                };
                console.log('[DEBUG] authenticateToken: Co-worker authenticated:', req.user);
                next();
            });
        } else {
            console.log('[DEBUG] authenticateToken: User is a regular user. Checking users table.');
            db.get('SELECT * FROM users WHERE id = ?', [userId], (dbErr, freshUser) => {
                if (dbErr || !freshUser) {
                    console.log('[DEBUG] authenticateToken: User not found in DB.', { dbErr, freshUser });
                    return res.sendStatus(403); // User not found or DB error
                }
                // Attach fresh user data to the request, this is the crucial part for admin status
                req.user = {
                    id: freshUser.id,
                    username: freshUser.username,
                    firstname: freshUser.firstname,
                    isAdmin: freshUser.isAdmin === 1 // Ensure boolean conversion
                };
                console.log('[DEBUG] authenticateToken: User authenticated:', req.user);
                next();
            });
        }
    });
};

const isAdmin = (req, res, next) => {
    if (!req.user || !req.user.isAdmin) {
        return res.status(403).send('Access denied. Admins only.');
    }
    next();
};

const isVerifiedCoWorker = (req, res, next) => {
    // This middleware assumes authenticateToken has already run and attached req.user
    if (!req.user) {
        return res.status(401).send('Authentication required.');
    }
    // Check if the user is a co-worker AND is verified
    if (req.user.isCoWorker && req.user.verified) {
        next(); // User is a verified co-worker, proceed
    } else {
        // Deny access if not a co-worker or not verified
        res.status(403).send('Access denied. This content is for verified co-workers only.');
    }
};

// Routes
app.get('/api/users', (req, res) => {
    db.all('SELECT * FROM users', [], (err, rows) => {
        if (err) {
            console.error('Database error:', err);
            return res.status(500).json({ error: 'خطا در دریافت اطلاعات کاربران' });
        }
        res.json(rows);
    });
});

// --- OTP Register Logic ---
const otpRegisterStore = {}; // { phone: { otp, expires, userData } }

function generateOTP() {
    return Math.floor(100000 + Math.random() * 900000).toString();
}

async function sendSMS(mobile, message) {
    // مثال فرضی، با مستندات پنل خود جایگزین کنید
    const apiKey = 'API_KEY شما';
    const response = await fetch('https://sms.example.com/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey },
        body: JSON.stringify({ mobile, message })
    });
    return response.ok;
}

// درخواست ثبت‌نام و ارسال کد
app.post('/api/request-otp-register', async (req, res) => {
    const { username, firstname, lastname, email, phone, password, isCoWorker, company_address } = req.body;
    if (!phone) return res.status(400).json({ error: 'شماره موبایل الزامی است.' });
    // چک تکراری نبودن کاربر
    db.get('SELECT * FROM users WHERE phone = ? OR username = ?', [phone, username], (err, row) => {
        if (row) return res.status(400).json({ error: 'این شماره یا نام کاربری قبلاً ثبت شده است.' });
        // تولید و ذخیره OTP
        const otp = generateOTP();
        otpRegisterStore[phone] = {
            otp,
            expires: Date.now() + 5 * 60 * 1000, // 5 دقیقه
            userData: { username, firstname, lastname, email, phone, password, isCoWorker, company_address }
        };
        // ارسال پیامک
        sendSMS(phone, `کد تایید شما: ${otp}`).then(success => {
            if (success) {
                res.json({ success: true, message: 'کد تایید ارسال شد.' });
            } else {
                res.status(500).json({ error: 'ارسال پیامک ناموفق بود.' });
            }
        });
    });
});

// تایید کد و ساخت اکانت
app.post('/api/verify-otp-register', (req, res) => {
    const { phone, otp } = req.body;
    const record = otpRegisterStore[phone];
    if (!record || record.otp !== otp || record.expires < Date.now()) {
        return res.status(400).json({ error: 'کد تایید نامعتبر یا منقضی شده است.' });
    }
    const { username, firstname, lastname, email, password, isCoWorker, company_address } = record.userData;
    if (isCoWorker) {
        db.run('INSERT INTO co_workers (username, firstname, lastname, email, company_address, phone, password, verified) VALUES (?, ?, ?, ?, ?, ?, ?, 0)',
            [username, firstname, lastname, email, company_address, phone, password],
            function (err) {
                if (err) return res.status(500).json({ error: 'خطا در ثبت نام همکار' });
                delete otpRegisterStore[phone];
                res.json({ success: true, message: 'ثبت نام همکار با موفقیت انجام شد.' });
            }
        );
    } else {
        db.run('INSERT INTO users (username, firstname, lastname, email, phone, password) VALUES (?, ?, ?, ?, ?, ?)',
            [username, firstname, lastname, email, phone, password],
            function (err) {
                if (err) return res.status(500).json({ error: 'خطا در ثبت نام کاربر' });
                delete otpRegisterStore[phone];
                res.json({ success: true, message: 'ثبت نام کاربر با موفقیت انجام شد.' });
            }
        );
    }
});
// --- END OTP Register Logic ---

app.post('/api/register', async (req, res) => {
    try {
        const { username, firstname, lastname, email, phone, password } = req.body;

        db.get('SELECT * FROM users WHERE email = ? OR username = ?', [email, username], (err, row) => {
            if (err) return res.status(500).json({ error: 'خطا در پایگاه داده' });
            if (row) return res.status(400).json({ error: 'این نام کاربری یا ایمیل قبلاً ثبت شده است.' });
            
            db.run(
                'INSERT INTO users (username, firstname, lastname, email, phone, password) VALUES (?, ?, ?, ?, ?, ?)',
                [username, firstname, lastname, email, phone, password],
                function(err) {
                    if (err) return res.status(500).json({ error: 'خطا در ثبت نام' });
                    res.status(201).json({ message: 'ثبت نام با موفقیت انجام شد!' });
                }
            );
        });
    } catch (error) {
        res.status(500).json({ error: 'خطا در ثبت نام' });
    }
});

app.post('/api/login', (req, res) => {
    console.log('[DEBUG] /api/login hit with body:', req.body);
    const { username, password } = req.body;
    db.get('SELECT * FROM users WHERE username = ?', [username], (err, user) => {
        if (err) return res.status(500).json({ error: 'خطا در پایگاه داده' });
        if (!user || user.password !== password) {
            console.log('[DEBUG] /api/login failed: Incorrect credentials for username:', username);
            return res.status(401).json({ error: 'نام کاربری یا رمز عبور اشتباه است.' });
        }
        
        const userData = { 
            id: user.id,
            username: user.username,
            firstname: user.firstname,
            isAdmin: user.isAdmin === 1 
        };
        const accessToken = jwt.sign(userData, ACCESS_TOKEN_SECRET, { expiresIn: '1h' });
        console.log('[DEBUG] /api/login success. Generating token for user:', userData);
        res.json({ accessToken });
    });
});

app.get('/api/me', authenticateToken, (req, res) => {
    res.json({ user: req.user });
});

// Co-worker registration
app.post('/api/register-co-worker', (req, res) => {
    const { username, firstname, lastname, email, company_address, phone, password } = req.body;

    if (!username || !firstname || !lastname || !email || !company_address || !phone || !password) {
        return res.status(400).json({ message: 'لطفاً تمام فیلدها را پر کنید.' });
    }

    db.get('SELECT * FROM co_workers WHERE username = ? OR email = ?', [username, email], (err, row) => {
        if (err) return res.status(500).json({ message: 'خطای پایگاه داده' });
        if (row) return res.status(400).json({ message: 'این نام کاربری یا ایمیل قبلاً ثبت شده است.' });

        const stmt = db.prepare('INSERT INTO co_workers (username, firstname, lastname, email, company_address, phone, password) VALUES (?, ?, ?, ?, ?, ?, ?)');
        stmt.run(username, firstname, lastname, email, company_address, phone, password, function(err) {
            if (err) return res.status(500).json({ message: 'خطا در ثبت نام همکاری' });
            res.status(201).json({ message: 'ثبت نام همکاری با موفقیت انجام شد. حساب شما پس از تایید توسط ادمین فعال خواهد شد.' });
        });
        stmt.finalize();
    });
});

// Co-worker login
app.post('/api/login-co-worker', (req, res) => {
    const { username, password } = req.body;
    console.log(`[DEBUG] /api/login-co-worker hit with: ${username}`);

    // 1. Check if the user is an admin in the 'users' table
    db.get('SELECT * FROM users WHERE username = ? AND isAdmin = 1', [username], (err, adminUser) => {
        if (err) {
            console.error('[ERROR] DB error checking for admin:', err);
            return res.status(500).json({ message: 'خطای پایگاه داده' });
        }

        if (adminUser) {
            // Admin user found, check password
            if (adminUser.password === password) {
                const adminData = { 
                    id: adminUser.id, 
                    username: adminUser.username, 
                    firstname: adminUser.firstname, 
                    isAdmin: true 
                };
                const accessToken = jwt.sign(adminData, ACCESS_TOKEN_SECRET, { expiresIn: '1h' });
                console.log('[DEBUG] Admin login successful via co-worker route:', adminData);
                // Use the 'rayan_app_token' key for consistency
                return res.json({ accessToken });
            }
        }

        // 2. If not an admin, check if they are a co-worker
        db.get('SELECT * FROM co_workers WHERE username = ?', [username], (err, coWorkerUser) => {
            if (err) {
                console.error('[ERROR] DB error checking for co-worker:', err);
                return res.status(500).json({ message: 'خطای پایگاه داده' });
            }
            
            if (!coWorkerUser || coWorkerUser.password !== password) {
                console.log(`[DEBUG] Co-worker login failed for: ${username}`);
                return res.status(401).json({ message: 'نام کاربری یا رمز عبور اشتباه است.' });
            }
            
            if (coWorkerUser.verified !== 1) {
                console.log(`[DEBUG] Unverified co-worker login attempt: ${username}`);
                return res.status(403).json({ message: 'حساب کاربری شما هنوز توسط ادمین تایید نشده است.' });
            }

            const coWorkerData = { 
                id: coWorkerUser.id, 
                username: coWorkerUser.username, 
                firstname: coWorkerUser.firstname, 
                isCoWorker: true 
            };
            const accessToken = jwt.sign(coWorkerData, ACCESS_TOKEN_SECRET, { expiresIn: '1h' });
            console.log('[DEBUG] Co-worker login successful:', coWorkerData);
            // Use the 'rayan_app_token' key for consistency
            res.json({ accessToken });
        });
    });
});

// Admin routes
app.get('/api/admin/coworkers', authenticateToken, isAdmin, (req, res) => {
    db.all("SELECT id, username, firstname, lastname, email, company_address, phone, verified FROM co_workers", [], (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json(rows);
    });
});

app.put('/api/admin/coworkers/verify/:id', authenticateToken, isAdmin, (req, res) => {
    const id = req.params.id;
    db.run(`UPDATE co_workers SET verified = 1 WHERE id = ?`, [id], function(err) {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        if (this.changes === 0) {
            return res.status(404).json({ message: "Co-worker not found." });
        }
        res.status(200).json({ message: 'Co-worker verified successfully.' });
    });
});

app.post('/api/admin/products', authenticateToken, isAdmin, upload.any(), (req, res) => {
    const { productName, productDescription, productPrice, productCategory } = req.body;
    const imagePath = req.files && req.files.length > 0 ? `/uploads/products/${req.files[0].filename}` : null;

    if (!productName || !productPrice || !productCategory) {
        return res.status(400).json({ message: 'نام محصول، قیمت و دسته بندی الزامی هستند.' });
    }

    const sql = `INSERT INTO products (name, description, price, image_path, category_slug, stock) VALUES (?, ?, ?, ?, ?, ?)`;
    // Set a default stock of 0 since it's no longer provided
    const params = [productName, productDescription, productPrice, imagePath, productCategory, 0];

    db.run(sql, params, function(err) {
        if (err) {
            console.error("Database error adding product:", err.message);
            return res.status(500).json({ message: 'خطا در افزودن محصول به پایگاه داده' });
        }
        res.status(201).json({ message: 'محصول با موفقیت اضافه شد!', productId: this.lastID });
    });
});

// New endpoint for adding a service, now with image upload
app.post('/api/admin/services', authenticateToken, isAdmin, upload.single('serviceImage'), (req, res) => {
    const { serviceName, serviceDescription, servicePrice, serviceQuantity } = req.body;
    const imagePath = req.file ? `/uploads/products/${req.file.filename}` : null;

    if (!serviceName || !serviceQuantity || !servicePrice) {
        return res.status(400).json({ message: 'نام، قیمت و تعداد خدمات الزامی است.' });
    }

    const sql = `INSERT INTO services (name, description, price, image_path, quantity) VALUES (?, ?, ?, ?, ?)`;
    const params = [serviceName, serviceDescription, parseFloat(servicePrice), imagePath, parseInt(serviceQuantity)];

    db.run(sql, params, function(err) {
        if (err) {
            console.error("Database error adding service:", err.message);
            return res.status(500).json({ message: 'خطا در افزودن خدمات به پایگاه داده' });
        }
        res.status(201).json({ message: 'خدمات با موفقیت اضافه شد!', serviceId: this.lastID });
    });
});

// New endpoint to get all manageable items for the admin dashboard
app.get('/api/admin/all-items', authenticateToken, isAdmin, (req, res) => {
    const allItems = [];
    let productsLoaded = false;
    let servicesLoaded = false;

    const sendResponseIfReady = () => {
        if (productsLoaded && servicesLoaded) {
            // Sort items by creation date, newest first
            allItems.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
            res.json(allItems);
        }
    };

    // Fetch products
    db.all("SELECT *, 'product' as type FROM products", [], (err, rows) => {
        if (err) {
            console.error("Error fetching products for admin:", err.message);
            return res.status(500).json({ message: 'خطا در دریافت لیست محصولات' });
        }
        allItems.push(...rows);
        productsLoaded = true;
        sendResponseIfReady();
    });

    // Fetch services
    db.all("SELECT *, 'service' as type FROM services", [], (err, rows) => {
        if (err) {
            console.error("Error fetching services for admin:", err.message);
            return res.status(500).json({ message: 'خطا در دریافت لیست خدمات' });
        }
        allItems.push(...rows);
        servicesLoaded = true;
        sendResponseIfReady();
    });
});

// Endpoint to UPDATE a product, now with image upload and optional fields
app.put('/api/admin/products/:id', authenticateToken, isAdmin, upload.any(), (req, res) => {
    const { id } = req.params;
    const { name, description, price, stock, category_slug } = req.body;
    
    // Only name, price, and category are strictly required for an update
    if (!name || !price || !category_slug) {
        return res.status(400).json({ message: 'Name, price, and category are required.' });
    }

    const updates = [];
    const params = [];

    updates.push('name = ?');
    params.push(name);
    updates.push('price = ?');
    params.push(parseFloat(price));
    updates.push('category_slug = ?');
    params.push(category_slug);
    
    if (description !== undefined) {
        updates.push('description = ?');
        params.push(description);
    }
    // Only update stock if it's provided and not an empty string
    if (stock !== undefined && stock !== '') {
        updates.push('stock = ?');
        params.push(parseInt(stock));
    }
    // With upload.any(), the file is in req.files
    if (req.files && req.files.length > 0) {
        const imagePath = `/uploads/products/${req.files[0].filename}`;
        updates.push('image_path = ?');
        params.push(imagePath);
    }

    sql = `UPDATE products SET ${updates.join(', ')} WHERE id = ?`;
    params.push(id);

    db.run(sql, params, function(err) {
        if (err) {
            console.error("Error updating product:", err.message);
            return res.status(500).json({ message: 'Error updating product in database.' });
        }
        if (this.changes === 0) {
            return res.status(404).json({ message: 'Product not found.' });
        }
        res.status(200).json({ message: 'Product updated successfully.' });
    });
});

// Endpoint to UPDATE a service, now with image upload and optional fields
app.put('/api/admin/services/:id', authenticateToken, isAdmin, upload.any(), (req, res) => {
    const { id } = req.params;
    const { name, description, price, quantity } = req.body;

    // Only name and price are strictly required for an update
    if (!name || !price) {
        return res.status(400).json({ message: 'Name and price are required.' });
    }

    const updates = [];
    const params = [];

    updates.push('name = ?');
    params.push(name);
    updates.push('price = ?');
    params.push(parseFloat(price));

    if (description !== undefined) {
        updates.push('description = ?');
        params.push(description);
    }
    // Only update quantity if it's provided and not an empty string
    if (quantity !== undefined && quantity !== '') {
        updates.push('quantity = ?');
        params.push(parseInt(quantity));
    }
    // With upload.any(), the file is in req.files
    if (req.files && req.files.length > 0) {
        const imagePath = `/uploads/products/${req.files[0].filename}`;
        updates.push('image_path = ?');
        params.push(imagePath);
    }
    
    sql = `UPDATE services SET ${updates.join(', ')} WHERE id = ?`;
    params.push(id);

    db.run(sql, params, function(err) {
        if (err) {
            console.error("Error updating service:", err.message);
            return res.status(500).json({ message: 'Error updating service in database.' });
        }
        if (this.changes === 0) {
            return res.status(404).json({ message: 'Service not found.' });
        }
        res.status(200).json({ message: 'Service updated successfully.' });
    });
});

// Get products by category
app.get('/api/products/category/:slug', (req, res) => {
    const { slug } = req.params;
    const sql = "SELECT * FROM products WHERE category_slug = ?";
    db.all(sql, [slug], (err, rows) => {
        if (err) {
            console.error("Database error fetching products by category:", err.message);
            return res.status(500).json({ message: 'خطا در دریافت محصولات' });
        }
        res.json(rows);
    });
});

// New endpoint to get services, protected for verified co-workers
app.get('/api/services', authenticateToken, isVerifiedCoWorker, (req, res) => {
    const sql = "SELECT * FROM services ORDER BY created_at DESC";
    db.all(sql, [], (err, rows) => {
        if (err) {
            console.error("Database error fetching services:", err.message);
            return res.status(500).json({ message: 'خطا در دریافت خدمات' });
        }
        res.json(rows);
    });
});

// New endpoint to add software
app.post('/api/admin/software', authenticateToken, isAdmin, softwareUpload.fields([{ name: 'image', maxCount: 1 }, { name: 'software', maxCount: 1 }]), (req, res) => {
    const { name, description } = req.body;
    
    const image = req.files.image ? req.files.image[0] : null;
    const softwareFile = req.files.software ? req.files.software[0] : null;

    if (!name || !softwareFile) {
        return res.status(400).json({ message: 'نام نرم افزار و فایل آن الزامی است.' });
    }

    const imagePath = image ? `/uploads/software/images/${image.filename}` : null;
    const filePath = `/uploads/software/files/${softwareFile.filename}`;

    const sql = `INSERT INTO software (name, description, image_path, file_path) VALUES (?, ?, ?, ?)`;
    const params = [name, description, imagePath, filePath];

    db.run(sql, params, function(err) {
        if (err) {
            console.error("Database error adding software:", err.message);
            return res.status(500).json({ message: 'خطا در افزودن نرم افزار به پایگاه داده' });
        }
        res.status(201).json({ message: 'نرم افزار با موفقیت اضافه شد!', softwareId: this.lastID });
    });
});

// New endpoint to get all software
app.get('/api/software', (req, res) => {
    const sql = "SELECT * FROM software ORDER BY created_at DESC";
    db.all(sql, [], (err, rows) => {
        if (err) {
            console.error("Database error fetching software:", err.message);
            return res.status(500).json({ message: 'خطا در دریافت لیست نرم افزار' });
        }
        res.json(rows);
    });
});

// Get all company products (Admin only)
app.get('/api/company-products', authenticateToken, isAdmin, (req, res) => {
    const sql = "SELECT * FROM company_products ORDER BY id DESC";
    db.all(sql, [], (err, rows) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json(rows);
    });
});

// Get a specific company product by ID
app.get('/api/company-products/:id', authenticateToken, isAdmin, (req, res) => {
    const { id } = req.params;
    db.get('SELECT * FROM company_products WHERE id = ?', [id], (err, row) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        if (!row) {
            res.status(404).json({ error: 'Product not found' });
            return;
        }
        res.json(row);
    });
});

// Add a new company product (Admin only)
app.post('/api/company-products', authenticateToken, isAdmin, companyProductUpload.single('image'), (req, res) => {
    const { name, category, price, company } = req.body;
    // IMPORTANT: Correct the image path for web access
    const image_path = req.file ? `/uploads/company_products/${req.file.filename}` : null;
    const sql = `INSERT INTO company_products (name, category, price, image_path, company) VALUES (?, ?, ?, ?, ?)`;
    db.run(sql, [name, category, price, image_path, company], function (err) {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.status(201).json({ success: true, id: this.lastID });
    });
});

// Update a company product
app.put('/api/company-products/:id', authenticateToken, isAdmin, companyProductUpload.single('image'), (req, res) => {
    const { id } = req.params;
    const { name, category, price, company } = req.body;
    let image_path = req.body.image_path; // Keep old image if not updated
    if (req.file) {
        image_path = `/uploads/company_products/${req.file.filename}`;
    }
    const sql = `UPDATE company_products SET name = ?, category = ?, price = ?, image_path = ?, company = ? WHERE id = ?`;
    db.run(sql, [name, category, price, image_path, company, id], function (err) {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json({ success: true });
    });
});

// Delete a company product
app.delete('/api/company-products/:id', authenticateToken, isAdmin, (req, res) => {
    const { id } = req.params;
    db.run('DELETE FROM company_products WHERE id = ?', id, function (err) {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json({ success: true, changes: this.changes });
    });
});

// Search for products
app.get('/api/products/search', (req, res) => {
    const query = req.query.q;
    if (!query) {
        return res.json([]);
    }

    const sql = "SELECT id, name, price, image_path, category_slug FROM products WHERE name LIKE ? LIMIT 12";
    const searchTerm = `%${query}%`;

    db.all(sql, [searchTerm], (err, rows) => {
        if (err) {
            console.error('[DEBUG] Error searching products:', err.message);
            res.status(500).json({ error: 'Internal server error' });
            return;
        }
        res.json(rows);
    });
});

// Get product counts for each main category
app.get('/api/products/category-counts', (req, res) => {
    const categories = [
        'laptop',
        'software',
        'network-equipment',
        'office-machines',
        'assembled-cases',
        'mini-pc'
    ];
    const placeholders = categories.map(() => '?').join(',');
    const sql = `SELECT category_slug, COUNT(*) as count FROM products WHERE category_slug IN (${placeholders}) GROUP BY category_slug`;
    db.all(sql, categories, (err, rows) => {
        if (err) {
            console.error('[DEBUG] Error fetching category counts:', err.message);
            return res.status(500).json({ error: 'Internal server error' });
        }
        // Map to {slug: count}
        const result = {};
        categories.forEach(cat => result[cat] = 0);
        rows.forEach(row => { result[row.category_slug] = row.count; });
        res.json(result);
    });
});

// New endpoint to get a specific item by id and type for editing
app.get('/api/admin/item', authenticateToken, isAdmin, (req, res) => {
    const { id, type } = req.query;
    
    if (!id || !type) {
        return res.status(400).json({ message: 'شناسه و نوع آیتم الزامی است.' });
    }

    if (type === 'product') {
        db.get("SELECT * FROM products WHERE id = ?", [id], (err, row) => {
            if (err) {
                console.error("Error fetching product:", err.message);
                return res.status(500).json({ message: 'خطا در دریافت اطلاعات محصول' });
            }
            if (!row) {
                return res.status(404).json({ message: 'محصول یافت نشد' });
            }
            res.json(row);
        });
    } else if (type === 'service') {
        db.get("SELECT * FROM services WHERE id = ?", [id], (err, row) => {
            if (err) {
                console.error("Error fetching service:", err.message);
                return res.status(500).json({ message: 'خطا در دریافت اطلاعات خدمت' });
            }
            if (!row) {
                return res.status(404).json({ message: 'خدمت یافت نشد' });
            }
            res.json(row);
        });
    } else {
        return res.status(400).json({ message: 'نوع آیتم نامعتبر است' });
    }
});

// New endpoint to update a specific item by id and type for editing
app.put('/api/admin/item/:id', authenticateToken, isAdmin, upload.any(), (req, res) => {
    const { id } = req.params;
    const { type } = req.query;
    const { name, description, price, category_slug, quantity, image_path } = req.body;
    
    console.log('Update request - ID:', id, 'Type:', type, 'Body:', req.body);
    
    if (!type) {
        return res.status(400).json({ message: 'نوع آیتم الزامی است.' });
    }

    if (type === 'product') {
        // Update product
        if (!name || !name.trim()) {
            return res.status(400).json({ message: 'نام محصول الزامی است.' });
        }
        if (!price || isNaN(parseFloat(price))) {
            return res.status(400).json({ message: 'قیمت محصول الزامی و باید عدد باشد.' });
        }
        if (!category_slug || !category_slug.trim()) {
            return res.status(400).json({ message: 'دسته‌بندی محصول الزامی است.' });
        }

        const updates = [];
        const params = [];

        updates.push('name = ?');
        params.push(name.trim());
        updates.push('price = ?');
        params.push(parseFloat(price));
        updates.push('category_slug = ?');
        params.push(category_slug.trim());
        
        if (description !== undefined) {
            updates.push('description = ?');
            params.push(description);
        }
        
        if (req.files && req.files.length > 0) {
            const imagePath = `/uploads/products/${req.files[0].filename}`;
            updates.push('image_path = ?');
            params.push(imagePath);
        } else if (image_path) {
            // Keep existing image path if no new image uploaded
            updates.push('image_path = ?');
            params.push(image_path);
        }

        const sql = `UPDATE products SET ${updates.join(', ')} WHERE id = ?`;
        params.push(id);

        console.log('Product update SQL:', sql, 'Params:', params);

        db.run(sql, params, function(err) {
            if (err) {
                console.error("Error updating product:", err.message);
                return res.status(500).json({ message: 'خطا در بروزرسانی محصول' });
            }
            if (this.changes === 0) {
                return res.status(404).json({ message: 'محصول یافت نشد' });
            }
            res.status(200).json({ message: 'محصول با موفقیت بروزرسانی شد' });
        });

    } else if (type === 'service') {
        // Update service
        if (!name || !name.trim()) {
            return res.status(400).json({ message: 'نام خدمت الزامی است.' });
        }
        if (!price || isNaN(parseFloat(price))) {
            return res.status(400).json({ message: 'قیمت خدمت الزامی و باید عدد باشد.' });
        }

        const updates = [];
        const params = [];

        updates.push('name = ?');
        params.push(name.trim());
        updates.push('price = ?');
        params.push(parseFloat(price));

        if (description !== undefined) {
            updates.push('description = ?');
            params.push(description);
        }
        
        if (quantity !== undefined && quantity !== '') {
            updates.push('quantity = ?');
            params.push(parseInt(quantity));
        }
        
        if (req.files && req.files.length > 0) {
            const imagePath = `/uploads/products/${req.files[0].filename}`;
            updates.push('image_path = ?');
            params.push(imagePath);
        } else if (image_path) {
            // Keep existing image path if no new image uploaded
            updates.push('image_path = ?');
            params.push(image_path);
        }

        const sql = `UPDATE services SET ${updates.join(', ')} WHERE id = ?`;
        params.push(id);

        console.log('Service update SQL:', sql, 'Params:', params);

        db.run(sql, params, function(err) {
            if (err) {
                console.error("Error updating service:", err.message);
                return res.status(500).json({ message: 'خطا در بروزرسانی خدمت' });
            }
            if (this.changes === 0) {
                return res.status(404).json({ message: 'خدمت یافت نشد' });
            }
            res.status(200).json({ message: 'خدمت با موفقیت بروزرسانی شد' });
        });

    } else {
        return res.status(400).json({ message: 'نوع آیتم نامعتبر است' });
    }
});

function sendHtmlIfExists(res, relativePath) {
    const full = path.resolve(htmlDir, relativePath);
    const relCheck = path.relative(htmlDir, full);
    if (relCheck.startsWith('..') || path.isAbsolute(relCheck)) return false;
    if (fs.existsSync(full) && fs.lstatSync(full).isFile()) {
        res.sendFile(full);
        return true;
    }
    return false;
}

app.get('/', (req, res) => {
    res.sendFile(path.join(htmlDir, 'index.html'));
});

app.get('*', (req, res) => {
    if (req.path.startsWith('/api/')) {
        return res.status(404).send('API endpoint not found');
    }
    const rel = req.path.replace(/^\/+/, '');
    if (sendHtmlIfExists(res, rel)) return;
    if (!rel.endsWith('.html') && sendHtmlIfExists(res, rel + '.html')) return;
    res.sendFile(path.join(htmlDir, 'index.html'));
});

const PORT = process.env.PORT || 3000;
const HOST = '0.0.0.0';

const SCHEMA_SQL = [
    `CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        firstname TEXT NOT NULL,
        lastname TEXT,
        email TEXT UNIQUE NOT NULL,
        phone TEXT,
        password TEXT NOT NULL,
        isAdmin INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS co_workers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        firstname TEXT NOT NULL,
        lastname TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        company_address TEXT NOT NULL,
        phone TEXT NOT NULL,
        password TEXT NOT NULL,
        verified INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        description TEXT,
        price REAL NOT NULL,
        image_path TEXT,
        category_slug TEXT NOT NULL,
        stock INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS services (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        description TEXT,
        price REAL,
        image_path TEXT,
        quantity INTEGER NOT NULL DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS software (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        description TEXT,
        image_path TEXT,
        file_path TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS company_products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        price REAL NOT NULL,
        image_path TEXT,
        company TEXT
    )`
];

function execSql(sql) {
    return new Promise((resolve, reject) => {
        db.exec(sql, (err) => (err ? reject(err) : resolve()));
    });
}

function dbGet(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row)));
    });
}

function dbRun(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function (err) {
            if (err) reject(err);
            else resolve(this);
        });
    });
}

function dbAll(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows)));
    });
}

async function initDatabase() {
    fs.mkdirSync(path.join(__dirname, 'db'), { recursive: true });

    console.log('📦 در حال آماده‌سازی جداول SQL...');
    for (const sql of SCHEMA_SQL) {
        await execSql(sql);
    }

    const sqlDir = path.join(__dirname, 'SQL');
    if (fs.existsSync(sqlDir)) {
        const extraFiles = fs.readdirSync(sqlDir).filter((f) => f.endsWith('.sql'));
        for (const file of extraFiles) {
            const sql = fs.readFileSync(path.join(sqlDir, file), 'utf8');
            await execSql(sql);
        }
    }

    const productCols = await dbAll('PRAGMA table_info(company_products)');
    if (productCols.length && !productCols.some((col) => col.name === 'company')) {
        await dbRun('ALTER TABLE company_products ADD COLUMN company TEXT');
        console.log('✅ ستون company به جدول company_products اضافه شد');
    }

    const admin = await dbGet('SELECT id FROM users WHERE username = ?', ['Admin']);
    if (!admin) {
        await dbRun(
            'INSERT INTO users (username, firstname, lastname, email, phone, password, isAdmin) VALUES (?, ?, ?, ?, ?, ?, ?)',
            ['Admin', 'Admin', 'Rayanap', 'admin@rayanap.local', '', 'شیئهد', 1]
        );
        console.log('✅ کاربر ادمین ساخته شد (Admin)');
    }

    console.log('✅ دیتابیس آماده است');
}

let server;

initDatabase()
    .then(() => {
        server = app.listen(PORT, HOST, () => {
            console.log('🚀 ========================================');
            console.log('🚀 Rayanap Server Started Successfully!');
            console.log('🚀 ========================================');
            console.log(`📱 Local Access: http://localhost:${PORT}`);
            console.log(`🌐 External Access: http://5.27.32.83:${PORT}`);
            console.log(`🔧 Server running on: ${HOST}:${PORT}`);
            console.log('✅ CORS enabled for all origins');
            console.log('✅ Ready to accept connections from anywhere!');
            console.log('🚀 ========================================');
        });

        server.on('error', (error) => {
            if (error.code === 'EADDRINUSE') {
                console.error(`❌ Port ${PORT} is already in use!`);
                console.error('💡 Try stopping other applications or use a different port');
            } else {
                console.error('❌ Server error:', error);
            }
            process.exit(1);
        });
    })
    .catch((err) => {
        console.error('❌ خطا در ساخت دیتابیس:', err);
        process.exit(1);
    });

function shutdown() {
    console.log('🛑 Server shutting down gracefully...');
    if (!server) {
        process.exit(0);
        return;
    }
    server.close(() => {
        db.close(() => {
            console.log('✅ Server closed');
            process.exit(0);
        });
    });
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown); 