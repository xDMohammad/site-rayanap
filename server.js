const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const multer = require('multer');
require('dotenv').config();

const db = require('./db/connection');
const { createCaptcha, verifyCaptcha } = require('./lib/captcha');
const { normalizeIranMobile, maskMobile, sendOtpSms, sendCoworkerApprovedSms } = require('./lib/panelchiSms');
const { createOtpSession, resendOtpSession, verifyOtpSession, cancelOtpSession } = require('./lib/otpStore');

const app = express();
app.disable('x-powered-by');

// --- Security & CORS ---
const ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS
    ? process.env.ALLOWED_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean)
    : null;

app.use(cors({
    origin: (origin, cb) => {
        if (!origin || !ALLOWED_ORIGINS || ALLOWED_ORIGINS.includes(origin)) {
            return cb(null, true);
        }
        return cb(null, false);
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    credentials: true
}));

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

app.use((req, res, next) => {
    if (/\.(?:png|jpe?g|gif|webp|svg|ico|woff2?|mp4|webm)$/i.test(req.path)) {
        res.setHeader('Cache-Control', 'public, max-age=86400');
    } else if (/\.(?:css|js)$/i.test(req.path)) {
        res.setHeader('Cache-Control', 'no-cache');
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
});

const publicDir = path.join(__dirname, 'public');
const htmlDir = path.join(publicDir, 'html');

app.use('/css', express.static(path.join(publicDir, 'css'), { maxAge: 0 }));
app.use('/js', express.static(path.join(publicDir, 'js'), { maxAge: 0 }));
app.use('/images', express.static(path.join(publicDir, 'images'), { maxAge: '7d' }));
app.use('/uploads', express.static(path.join(publicDir, 'uploads'), { maxAge: '7d' }));
app.use(express.static(publicDir, { maxAge: 0 }));

app.get('/styles.css', (req, res) => res.redirect(301, '/css/styles.css'));
app.get('/script.js', (req, res) => res.redirect(301, '/js/script.js'));
app.get('/cart.js', (req, res) => res.redirect(301, '/js/cart.js'));
app.get('/category-template.js', (req, res) => res.redirect(301, '/js/category-template.js'));
app.get('/verify_otp.js', (req, res) => res.redirect(301, '/js/verify_otp.js'));

// JWT Secret
const ACCESS_TOKEN_SECRET = process.env.ACCESS_TOKEN_SECRET || crypto
    .createHash('sha256')
    .update('rayanap-local-secret-' + __dirname)
    .digest('hex');

// --- Simple In-Memory Rate Limiter ---
function createRateLimiter({ windowMs, max, message }) {
    const hits = new Map();
    setInterval(() => {
        const now = Date.now();
        for (const [key, entry] of hits.entries()) {
            if (entry.resetAt <= now) hits.delete(key);
        }
    }, Math.max(30000, windowMs)).unref();

    return (req, res, next) => {
        const key = req.ip || req.socket?.remoteAddress || 'unknown';
        const now = Date.now();
        let entry = hits.get(key);
        if (!entry || entry.resetAt <= now) {
            entry = { count: 0, resetAt: now + windowMs };
            hits.set(key, entry);
        }
        entry.count += 1;
        if (entry.count > max) {
            return res.status(429).json({
                error: message || 'تعداد درخواست‌های شما بیش از حد مجاز است. لطفاً کمی بعد تلاش کنید.',
                message: message || 'تعداد درخواست‌های شما بیش از حد مجاز است. لطفاً کمی بعد تلاش کنید.'
            });
        }
        next();
    };
}

const authLimiter = createRateLimiter({
    windowMs: 10 * 60 * 1000,
    max: 40,
    message: 'تعداد تلاش‌های ورود یا ثبت‌نام بیش از حد مجاز است. لطفاً چند دقیقه دیگر تلاش کنید.'
});

const captchaLimiter = createRateLimiter({
    windowMs: 5 * 60 * 1000,
    max: 120,
    message: 'درخواست کد امنیتی بیش از حد مجاز است.'
});

const otpLimiter = createRateLimiter({
    windowMs: 10 * 60 * 1000,
    max: 25,
    message: 'تعداد درخواست‌های کد پیامکی بیش از حد مجاز است. لطفاً چند دقیقه دیگر تلاش کنید.'
});

// --- DB Promise Helpers ---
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

// --- Slug Helpers ---
const PERSIAN_MAP = {
    'آ': 'a', 'ا': 'a', 'أ': 'a', 'إ': 'e', 'ب': 'b', 'پ': 'p', 'ت': 't', 'ث': 's',
    'ج': 'j', 'چ': 'ch', 'ح': 'h', 'خ': 'kh', 'د': 'd', 'ذ': 'z', 'ر': 'r', 'ز': 'z',
    'ژ': 'zh', 'س': 's', 'ش': 'sh', 'ص': 's', 'ض': 'z', 'ط': 't', 'ظ': 'z', 'ع': 'a',
    'غ': 'gh', 'ف': 'f', 'ق': 'gh', 'ک': 'k', 'ك': 'k', 'گ': 'g', 'ل': 'l', 'م': 'm',
    'ن': 'n', 'و': 'v', 'ه': 'h', 'ة': 'h', 'ی': 'y', 'ي': 'y', 'ئ': 'y', 'ء': ''
};

function makeSlug(text, fallbackPrefix = 'item') {
    if (!text || typeof text !== 'string') {
        return `${fallbackPrefix}-${Date.now()}`;
    }
    let out = '';
    for (const ch of text.trim().toLowerCase()) {
        if (PERSIAN_MAP[ch] !== undefined) out += PERSIAN_MAP[ch];
        else out += ch;
    }
    out = out
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 60);
    return out || `${fallbackPrefix}-${Date.now()}`;
}

async function ensureUniqueCategorySlug(baseSlug, excludeId = null) {
    let candidate = baseSlug;
    let counter = 2;
    while (true) {
        const row = excludeId
            ? await dbGet('SELECT id FROM categories WHERE slug = ? AND id != ?', [candidate, excludeId])
            : await dbGet('SELECT id FROM categories WHERE slug = ?', [candidate]);
        if (!row) return candidate;
        candidate = `${baseSlug}-${counter++}`;
    }
}

async function ensureUniqueSubcategorySlug(categoryId, baseSlug, excludeId = null) {
    let candidate = baseSlug;
    let counter = 2;
    while (true) {
        const row = excludeId
            ? await dbGet('SELECT id FROM subcategories WHERE category_id = ? AND slug = ? AND id != ?', [categoryId, candidate, excludeId])
            : await dbGet('SELECT id FROM subcategories WHERE category_id = ? AND slug = ?', [categoryId, candidate]);
        if (!row) return candidate;
        candidate = `${baseSlug}-${counter++}`;
    }
}

// --- Password Helpers (bcrypt + seamless legacy migration) ---
function isBcryptHash(value) {
    return typeof value === 'string' && /^\$2[aby]\$\d{2}\$/.test(value);
}

async function verifyAndUpgradePassword(plainPassword, storedPassword, table, userId) {
    if (!plainPassword || !storedPassword) return false;
    if (isBcryptHash(storedPassword)) {
        return bcrypt.compare(plainPassword, storedPassword);
    }
    // Legacy plaintext match -> upgrade immediately to bcrypt
    if (storedPassword === plainPassword) {
        try {
            const hashed = await bcrypt.hash(plainPassword, 10);
            await dbRun(`UPDATE ${table} SET password = ? WHERE id = ?`, [hashed, userId]);
        } catch (err) {
            console.error('Password auto-upgrade warning:', err.message);
        }
        return true;
    }
    return false;
}

// --- Multer Upload Configurations with Strict Validation ---
const ALLOWED_IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif']);
const ALLOWED_VIDEO_EXT = new Set(['.mp4', '.webm', '.mov', '.ogg', '.m4v']);

function safeRandomFilename(originalName, prefix) {
    const ext = path.extname(originalName || '').toLowerCase().replace(/[^a-z0-9.]/g, '');
    return `${prefix}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
}

function ensureDir(dir) {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

const productMediaStorage = multer.diskStorage({
    destination: (req, file, cb) => {
        const isVideo = file.fieldname === 'video' || (file.mimetype && file.mimetype.startsWith('video/'));
        const dir = isVideo
            ? path.join(publicDir, 'uploads', 'products', 'videos')
            : path.join(publicDir, 'uploads', 'products', 'images');
        ensureDir(dir);
        cb(null, dir);
    },
    filename: (req, file, cb) => {
        const prefix = file.fieldname === 'video' ? 'video' : 'img';
        cb(null, safeRandomFilename(file.originalname, prefix));
    }
});

const productMediaUpload = multer({
    storage: productMediaStorage,
    limits: { fileSize: 120 * 1024 * 1024, files: 30 },
    fileFilter: (req, file, cb) => {
        const ext = path.extname(file.originalname || '').toLowerCase();
        if (file.fieldname === 'video') {
            if (ALLOWED_VIDEO_EXT.has(ext) && (!file.mimetype || file.mimetype.startsWith('video/'))) {
                return cb(null, true);
            }
            return cb(new Error('فرمت ویدیو نامعتبر است. فقط MP4، WebM، MOV یا OGG مجاز است.'));
        }
        if (ALLOWED_IMAGE_EXT.has(ext) && (!file.mimetype || file.mimetype.startsWith('image/'))) {
            return cb(null, true);
        }
        return cb(new Error('فرمت تصویر نامعتبر است. فقط JPG، PNG، WebP، GIF یا AVIF مجاز است.'));
    }
});

const categoryImageStorage = multer.diskStorage({
    destination: (req, file, cb) => {
        const dir = path.join(publicDir, 'uploads', 'categories');
        ensureDir(dir);
        cb(null, dir);
    },
    filename: (req, file, cb) => cb(null, safeRandomFilename(file.originalname, 'cat'))
});

const categoryImageUpload = multer({
    storage: categoryImageStorage,
    limits: { fileSize: 10 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        const ext = path.extname(file.originalname || '').toLowerCase();
        if (ALLOWED_IMAGE_EXT.has(ext) && (!file.mimetype || file.mimetype.startsWith('image/'))) {
            return cb(null, true);
        }
        return cb(new Error('فرمت تصویر دسته‌بندی نامعتبر است.'));
    }
});

const softwareStorage = multer.diskStorage({
    destination: (req, file, cb) => {
        const dir = file.fieldname === 'image'
            ? path.join(publicDir, 'uploads', 'software', 'images')
            : path.join(publicDir, 'uploads', 'software', 'files');
        ensureDir(dir);
        cb(null, dir);
    },
    filename: (req, file, cb) => cb(null, safeRandomFilename(file.originalname, file.fieldname))
});

const softwareUpload = multer({
    storage: softwareStorage,
    limits: { fileSize: 300 * 1024 * 1024 }
});

const companyProductStorage = multer.diskStorage({
    destination: (req, file, cb) => {
        const dir = path.join(publicDir, 'uploads', 'company_products');
        ensureDir(dir);
        cb(null, dir);
    },
    filename: (req, file, cb) => cb(null, safeRandomFilename(file.originalname, 'product'))
});

const companyProductUpload = multer({
    storage: companyProductStorage,
    limits: { fileSize: 15 * 1024 * 1024 }
});

function safeUnlinkPublicFile(webPath) {
    if (!webPath || typeof webPath !== 'string' || !webPath.startsWith('/uploads/')) return;
    const full = path.resolve(publicDir, webPath.replace(/^\/+/, ''));
    const rel = path.relative(path.join(publicDir, 'uploads'), full);
    if (!rel.startsWith('..') && !path.isAbsolute(rel) && fs.existsSync(full)) {
        fs.unlink(full, () => {});
    }
}

// --- Authentication & Authorization Middleware ---
async function resolveUserFromToken(token) {
    if (!token) return null;
    try {
        const decoded = jwt.verify(token, ACCESS_TOKEN_SECRET);
        if (decoded.isCoWorker) {
            const cw = await dbGet('SELECT * FROM co_workers WHERE id = ?', [decoded.id]);
            if (!cw) return null;
            return {
                id: cw.id,
                username: cw.username,
                firstname: cw.firstname,
                lastname: cw.lastname,
                email: cw.email,
                phone: cw.phone,
                company_address: cw.company_address,
                isAdmin: false,
                isCoWorker: true,
                verified: cw.verified === 1,
                role: cw.verified === 1 ? 'coworker' : 'pending_coworker',
                canSeeStock: cw.verified === 1
            };
        } else {
            const u = await dbGet('SELECT * FROM users WHERE id = ?', [decoded.id]);
            if (!u) return null;
            const adminFlag = u.isAdmin === 1;
            return {
                id: u.id,
                username: u.username,
                firstname: u.firstname,
                lastname: u.lastname,
                email: u.email,
                phone: u.phone,
                isAdmin: adminFlag,
                isCoWorker: false,
                verified: true,
                role: adminFlag ? 'admin' : 'user',
                canSeeStock: adminFlag
            };
        }
    } catch {
        return null;
    }
}

function extractBearerToken(req) {
    const authHeader = req.headers['authorization'];
    if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
    return authHeader.slice(7).trim();
}

async function authenticateToken(req, res, next) {
    const token = extractBearerToken(req);
    if (!token) return res.status(401).json({ error: 'احراز هویت الزامی است.', message: 'احراز هویت الزامی است.' });
    const user = await resolveUserFromToken(token);
    if (!user) return res.status(403).json({ error: 'نشست شما منقضی یا نامعتبر است.', message: 'نشست شما منقضی یا نامعتبر است.' });
    req.user = user;
    next();
}

async function attachOptionalUser(req, res, next) {
    const token = extractBearerToken(req);
    req.user = token ? await resolveUserFromToken(token) : null;
    next();
}

function isAdmin(req, res, next) {
    if (!req.user || !req.user.isAdmin) {
        return res.status(403).json({ error: 'دسترسی فقط برای ادمین مجاز است.', message: 'دسترسی فقط برای ادمین مجاز است.' });
    }
    next();
}

function isVerifiedCoWorker(req, res, next) {
    if (!req.user) {
        return res.status(401).json({ error: 'ابتدا وارد حساب کاربری شوید.', message: 'ابتدا وارد حساب کاربری شوید.' });
    }
    if ((req.user.isCoWorker && req.user.verified) || req.user.isAdmin) {
        return next();
    }
    return res.status(403).json({ error: 'این بخش ویژه همکاران تایید شده است.', message: 'این بخش ویژه همکاران تایید شده است.' });
}

function canViewStock(user) {
    return Boolean(user && ((user.isCoWorker && user.verified) || user.isAdmin));
}

function sanitizeProductForUser(product, user) {
    const allowStock = canViewStock(user);
    const copy = { ...product, canSeeStock: allowStock };
    if (!allowStock) {
        delete copy.stock;
    } else {
        copy.stock = Number.isFinite(Number(copy.stock)) ? Number(copy.stock) : 0;
    }
    return copy;
}

async function attachMediaToProducts(products) {
    if (!products || !products.length) return [];
    const ids = products.map((p) => p.id);
    const placeholders = ids.map(() => '?').join(',');
    const mediaRows = await dbAll(
        `SELECT id, product_id, image_path, sort_order FROM product_images WHERE product_id IN (${placeholders}) ORDER BY sort_order ASC, id ASC`,
        ids
    );
    const byProduct = new Map();
    for (const row of mediaRows) {
        if (!byProduct.has(row.product_id)) byProduct.set(row.product_id, []);
        byProduct.get(row.product_id).push({ id: row.id, image_path: row.image_path, sort_order: row.sort_order });
    }
    return products.map((p) => {
        const imgs = byProduct.get(p.id) || [];
        if (!imgs.length && p.image_path) {
            imgs.push({ id: null, image_path: p.image_path, sort_order: 0 });
        }
        return {
            ...p,
            image_path: p.image_path || (imgs[0] ? imgs[0].image_path : null),
            images: imgs
        };
    });
}

// =========================================================
// CAPTCHA ENDPOINT
// =========================================================
app.get('/api/captcha', captchaLimiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.json(createCaptcha());
});

// =========================================================
// AUTHENTICATION & PANELCHI OTP REGISTRATION ENDPOINTS
// =========================================================

// Step 1 (User): Validate form + Hard CAPTCHA -> Send Panelchi OTP SMS
app.post('/api/register/request-otp', authLimiter, otpLimiter, async (req, res) => {
    try {
        const { firstname, lastname, phone, username, password, confirm_password, email, captchaId, captchaAnswer } = req.body || {};

        const captchaCheck = verifyCaptcha(captchaId, captchaAnswer);
        if (!captchaCheck.valid) {
            return res.status(400).json({ error: captchaCheck.reason });
        }

        const cleanFirst = String(firstname || '').trim();
        const cleanLast = String(lastname || '').trim();
        const normalizedPhone = normalizeIranMobile(phone);
        const cleanUser = String(username || '').trim();
        const cleanEmail = email ? String(email).trim().toLowerCase() : null;
        const cleanPass = String(password || '');

        if (!cleanFirst || !cleanLast || !phone || !cleanUser || !cleanPass) {
            return res.status(400).json({ error: 'لطفاً تمام فیلدهای الزامی را تکمیل کنید.' });
        }
        if (!normalizedPhone) {
            return res.status(400).json({ error: 'شماره موبایل معتبر ایران وارد کنید (مثال: 09123456789).' });
        }
        if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(cleanUser)) {
            return res.status(400).json({ error: 'نام کاربری باید بین ۳ تا ۳۲ کاراکتر انگلیسی، عدد یا _ باشد.' });
        }
        if (cleanPass.length < 6) {
            return res.status(400).json({ error: 'رمز عبور باید حداقل ۶ کاراکتر باشد.' });
        }
        if (confirm_password !== undefined && cleanPass !== String(confirm_password)) {
            return res.status(400).json({ error: 'رمز عبور و تکرار آن یکسان نیستند.' });
        }

        const localPhone = '0' + normalizedPhone.slice(3);
        const existingUser = await dbGet(
            'SELECT id, username, phone, email FROM users WHERE lower(username) = lower(?) OR phone IN (?, ?) OR (email IS NOT NULL AND email = ?)',
            [cleanUser, localPhone, normalizedPhone, cleanEmail || '__none__']
        );
        if (existingUser) {
            if (existingUser.username.toLowerCase() === cleanUser.toLowerCase()) {
                return res.status(400).json({ error: 'این نام کاربری قبلاً ثبت شده است.' });
            }
            if (existingUser.phone === localPhone || existingUser.phone === normalizedPhone) {
                return res.status(400).json({ error: 'این شماره موبایل قبلاً ثبت شده است.' });
            }
            return res.status(400).json({ error: 'این ایمیل قبلاً ثبت شده است.' });
        }

        const existingCW = await dbGet('SELECT id FROM co_workers WHERE lower(username) = lower(?)', [cleanUser]);
        if (existingCW) {
            return res.status(400).json({ error: 'این نام کاربری قبلاً در سیستم ثبت شده است.' });
        }

        const passwordHash = await bcrypt.hash(cleanPass, 10);
        const otpSession = createOtpSession({
            type: 'user',
            phone: localPhone,
            userData: {
                username: cleanUser,
                firstname: cleanFirst,
                lastname: cleanLast,
                email: cleanEmail,
                phone: localPhone,
                passwordHash
            }
        });

        const smsResult = await sendOtpSms(normalizedPhone, otpSession.code);
        if (!smsResult.ok) {
            cancelOtpSession(otpSession.otpToken);
            return res.status(502).json({ error: smsResult.error || 'ارسال پیامک کد تایید ناموفق بود.' });
        }

        res.json({
            success: true,
            otpToken: otpSession.otpToken,
            maskedPhone: maskMobile(localPhone),
            expiresInSeconds: otpSession.expiresInSeconds,
            resendCooldownSeconds: otpSession.resendCooldownSeconds,
            devMode: Boolean(smsResult.devMode),
            message: 'کد تایید به شماره موبایل شما پیامک شد.'
        });
    } catch (error) {
        console.error('Register OTP request error:', error);
        res.status(500).json({ error: 'خطا در ارسال کد تایید. لطفاً دوباره تلاش کنید.' });
    }
});

// Direct register blocked without OTP verification
app.post('/api/register', authLimiter, (req, res) => {
    return res.status(400).json({ error: 'ثبت‌نام کاربران فقط از طریق تایید کد پیامکی (OTP) انجام می‌شود.' });
});

app.post('/api/login', authLimiter, async (req, res) => {
    try {
        const { username, password, captchaId, captchaAnswer } = req.body || {};

        const captchaCheck = verifyCaptcha(captchaId, captchaAnswer);
        if (!captchaCheck.valid) {
            return res.status(400).json({ error: captchaCheck.reason });
        }

        const identifier = String(username || '').trim();
        const plainPass = String(password || '');
        if (!identifier || !plainPass) {
            return res.status(400).json({ error: 'نام کاربری و رمز عبور الزامی است.' });
        }

        // 1. Check regular users & admins
        const user = await dbGet(
            'SELECT * FROM users WHERE lower(username) = lower(?) OR phone = ? OR lower(email) = lower(?)',
            [identifier, identifier, identifier]
        );
        if (user) {
            const valid = await verifyAndUpgradePassword(plainPass, user.password, 'users', user.id);
            if (!valid) {
                return res.status(401).json({ error: 'نام کاربری یا رمز عبور اشتباه است.' });
            }
            const adminFlag = user.isAdmin === 1;
            const payload = {
                id: user.id,
                username: user.username,
                firstname: user.firstname,
                lastname: user.lastname,
                isAdmin: adminFlag,
                isCoWorker: false,
                role: adminFlag ? 'admin' : 'user'
            };
            const accessToken = jwt.sign(payload, ACCESS_TOKEN_SECRET, { expiresIn: '12h' });
            return res.json({
                accessToken,
                user: { ...payload, canSeeStock: adminFlag }
            });
        }

        // 2. Also allow verified co-workers to log in smoothly from main login page
        const cw = await dbGet(
            'SELECT * FROM co_workers WHERE lower(username) = lower(?) OR phone = ? OR lower(email) = lower(?)',
            [identifier, identifier, identifier]
        );
        if (cw) {
            const valid = await verifyAndUpgradePassword(plainPass, cw.password, 'co_workers', cw.id);
            if (!valid) {
                return res.status(401).json({ error: 'نام کاربری یا رمز عبور اشتباه است.' });
            }
            if (cw.verified !== 1) {
                return res.status(403).json({ error: 'حساب همکار شما هنوز توسط ادمین تایید نشده است. لطفاً منتظر تایید بمانید.' });
            }
            const payload = {
                id: cw.id,
                username: cw.username,
                firstname: cw.firstname,
                lastname: cw.lastname,
                isAdmin: false,
                isCoWorker: true,
                verified: true,
                role: 'coworker'
            };
            const accessToken = jwt.sign(payload, ACCESS_TOKEN_SECRET, { expiresIn: '12h' });
            return res.json({
                accessToken,
                user: { ...payload, canSeeStock: true }
            });
        }

        return res.status(401).json({ error: 'نام کاربری یا رمز عبور اشتباه است.' });
    } catch (err) {
        console.error('Login error:', err);
        res.status(500).json({ error: 'خطا در سرور هنگام ورود.' });
    }
});

// Step 1 (Co-worker): Validate form + Hard CAPTCHA -> Send Panelchi OTP SMS
app.post('/api/register-co-worker/request-otp', authLimiter, otpLimiter, async (req, res) => {
    try {
        const { username, firstname, lastname, email, company_address, phone, password, password_repeat, captchaId, captchaAnswer } = req.body || {};

        const captchaCheck = verifyCaptcha(captchaId, captchaAnswer);
        if (!captchaCheck.valid) {
            return res.status(400).json({ error: captchaCheck.reason, message: captchaCheck.reason });
        }

        const cleanUser = String(username || '').trim();
        const cleanFirst = String(firstname || '').trim();
        const cleanLast = String(lastname || '').trim();
        const cleanEmail = String(email || '').trim().toLowerCase();
        const cleanAddr = String(company_address || '').trim();
        const normalizedPhone = normalizeIranMobile(phone);
        const cleanPass = String(password || '');

        if (!cleanUser || !cleanFirst || !cleanLast || !cleanEmail || !cleanAddr || !phone || !cleanPass) {
            return res.status(400).json({ message: 'لطفاً تمام فیلدها را پر کنید.' });
        }
        if (!normalizedPhone) {
            return res.status(400).json({ message: 'شماره موبایل معتبر ایران وارد کنید (مثال: 09123456789).' });
        }
        if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(cleanUser)) {
            return res.status(400).json({ message: 'نام کاربری باید بین ۳ تا ۳۲ کاراکتر انگلیسی یا عدد باشد.' });
        }
        if (cleanPass.length < 6) {
            return res.status(400).json({ message: 'رمز عبور باید حداقل ۶ کاراکتر باشد.' });
        }
        if (password_repeat !== undefined && cleanPass !== String(password_repeat)) {
            return res.status(400).json({ message: 'رمز عبور و تکرار آن یکسان نیستند.' });
        }

        const localPhone = '0' + normalizedPhone.slice(3);
        const existingCW = await dbGet(
            'SELECT id FROM co_workers WHERE lower(username) = lower(?) OR lower(email) = lower(?) OR phone IN (?, ?)',
            [cleanUser, cleanEmail, localPhone, normalizedPhone]
        );
        if (existingCW) {
            return res.status(400).json({ message: 'این نام کاربری، ایمیل یا شماره موبایل قبلاً ثبت شده است.' });
        }
        const existingUser = await dbGet('SELECT id FROM users WHERE lower(username) = lower(?)', [cleanUser]);
        if (existingUser) {
            return res.status(400).json({ message: 'این نام کاربری قبلاً انتخاب شده است.' });
        }

        const passwordHash = await bcrypt.hash(cleanPass, 10);
        const otpSession = createOtpSession({
            type: 'coworker',
            phone: localPhone,
            userData: {
                username: cleanUser,
                firstname: cleanFirst,
                lastname: cleanLast,
                email: cleanEmail,
                company_address: cleanAddr,
                phone: localPhone,
                passwordHash
            }
        });

        const smsResult = await sendOtpSms(normalizedPhone, otpSession.code);
        if (!smsResult.ok) {
            cancelOtpSession(otpSession.otpToken);
            return res.status(502).json({ message: smsResult.error || 'ارسال پیامک کد تایید ناموفق بود.' });
        }

        res.json({
            success: true,
            otpToken: otpSession.otpToken,
            maskedPhone: maskMobile(localPhone),
            expiresInSeconds: otpSession.expiresInSeconds,
            resendCooldownSeconds: otpSession.resendCooldownSeconds,
            devMode: Boolean(smsResult.devMode),
            message: 'کد تایید به شماره موبایل شما پیامک شد.'
        });
    } catch (err) {
        console.error('Co-worker OTP request error:', err);
        res.status(500).json({ message: 'خطا در ارسال کد تایید.' });
    }
});

// Direct coworker register blocked without OTP verification
app.post('/api/register-co-worker', authLimiter, (req, res) => {
    return res.status(400).json({ message: 'ثبت‌نام همکاران فقط پس از تایید کد پیامکی (OTP) انجام می‌شود.' });
});

// Step 2 (Shared): Resend OTP via Panelchi
app.post('/api/otp/resend', otpLimiter, async (req, res) => {
    try {
        const { otpToken } = req.body || {};
        if (!otpToken) return res.status(400).json({ error: 'توکن نشست تایید ارسال نشده است.' });

        const next = resendOtpSession(otpToken);
        if (!next.ok) {
            return res.status(next.retryAfterSeconds ? 429 : 400).json({
                error: next.error,
                retryAfterSeconds: next.retryAfterSeconds || 0
            });
        }

        const smsResult = await sendOtpSms(next.phone, next.code);
        if (!smsResult.ok) {
            return res.status(502).json({ error: smsResult.error || 'ارسال مجدد پیامک ناموفق بود.' });
        }

        res.json({
            success: true,
            expiresInSeconds: next.expiresInSeconds,
            resendCooldownSeconds: next.resendCooldownSeconds,
            devMode: Boolean(smsResult.devMode),
            message: 'کد تایید جدید پیامک شد.'
        });
    } catch (err) {
        console.error('OTP resend error:', err);
        res.status(500).json({ error: 'خطا در ارسال مجدد کد.' });
    }
});

// Step 3 (Shared): Verify OTP & Finalize User or Co-worker Account Creation
app.post('/api/otp/verify', authLimiter, async (req, res) => {
    try {
        const { otpToken, code } = req.body || {};
        const check = verifyOtpSession(otpToken, code);
        if (!check.ok) {
            return res.status(400).json({
                error: check.error,
                expired: Boolean(check.expired),
                codeExpired: Boolean(check.codeExpired),
                locked: Boolean(check.locked),
                remainingAttempts: check.remainingAttempts
            });
        }

        const u = check.userData;
        if (check.type === 'coworker') {
            const existing = await dbGet(
                'SELECT id FROM co_workers WHERE lower(username) = lower(?) OR lower(email) = lower(?)',
                [u.username, u.email]
            );
            if (existing) {
                return res.status(400).json({ error: 'این حساب همکار قبلاً ثبت شده است.' });
            }
            const ins = await dbRun(
                'INSERT INTO co_workers (username, firstname, lastname, email, company_address, phone, password, verified) VALUES (?, ?, ?, ?, ?, ?, ?, 0)',
                [u.username, u.firstname, u.lastname, u.email, u.company_address, u.phone, u.passwordHash]
            );
            return res.status(201).json({
                success: true,
                accountType: 'coworker',
                id: ins.lastID,
                message: 'شماره موبایل شما تایید شد و درخواست همکاری ثبت گردید! پس از تایید ادمین، پیامک فعال‌سازی حساب برای شما ارسال خواهد شد.'
            });
        }

        // Regular user
        const existingUser = await dbGet(
            'SELECT id FROM users WHERE lower(username) = lower(?) OR phone = ?',
            [u.username, u.phone]
        );
        if (existingUser) {
            return res.status(400).json({ error: 'این حساب کاربری قبلاً ثبت شده است.' });
        }
        const ins = await dbRun(
            'INSERT INTO users (username, firstname, lastname, email, phone, password, isAdmin) VALUES (?, ?, ?, ?, ?, ?, 0)',
            [u.username, u.firstname, u.lastname, u.email, u.phone, u.passwordHash]
        );
        return res.status(201).json({
            success: true,
            accountType: 'user',
            id: ins.lastID,
            message: 'شماره موبایل شما تایید شد و ثبت‌نام با موفقیت تکمیل گردید! اکنون می‌توانید وارد حساب خود شوید.'
        });
    } catch (err) {
        console.error('OTP verify error:', err);
        res.status(500).json({ error: 'خطا در تکمیل ثبت‌نام. لطفاً دوباره تلاش کنید.' });
    }
});

app.post('/api/login-co-worker', authLimiter, async (req, res) => {
    try {
        const { username, password, captchaId, captchaAnswer } = req.body || {};

        const captchaCheck = verifyCaptcha(captchaId, captchaAnswer);
        if (!captchaCheck.valid) {
            return res.status(400).json({ message: captchaCheck.reason, error: captchaCheck.reason });
        }

        const identifier = String(username || '').trim();
        const plainPass = String(password || '');
        if (!identifier || !plainPass) {
            return res.status(400).json({ message: 'نام کاربری و رمز عبور الزامی است.' });
        }

        // 1. Admin check
        const adminUser = await dbGet('SELECT * FROM users WHERE lower(username) = lower(?) AND isAdmin = 1', [identifier]);
        if (adminUser) {
            const valid = await verifyAndUpgradePassword(plainPass, adminUser.password, 'users', adminUser.id);
            if (valid) {
                const adminData = {
                    id: adminUser.id,
                    username: adminUser.username,
                    firstname: adminUser.firstname,
                    lastname: adminUser.lastname,
                    isAdmin: true,
                    isCoWorker: false,
                    role: 'admin'
                };
                const accessToken = jwt.sign(adminData, ACCESS_TOKEN_SECRET, { expiresIn: '12h' });
                return res.json({ accessToken, user: { ...adminData, canSeeStock: true } });
            }
        }

        // 2. Co-worker check
        const cw = await dbGet(
            'SELECT * FROM co_workers WHERE lower(username) = lower(?) OR lower(email) = lower(?) OR phone = ?',
            [identifier, identifier, identifier]
        );
        if (!cw) {
            return res.status(401).json({ message: 'نام کاربری یا رمز عبور اشتباه است.' });
        }
        const valid = await verifyAndUpgradePassword(plainPass, cw.password, 'co_workers', cw.id);
        if (!valid) {
            return res.status(401).json({ message: 'نام کاربری یا رمز عبور اشتباه است.' });
        }
        if (cw.verified !== 1) {
            return res.status(403).json({ message: 'حساب کاربری همکار شما هنوز توسط ادمین تایید نشده است.' });
        }

        const coWorkerData = {
            id: cw.id,
            username: cw.username,
            firstname: cw.firstname,
            lastname: cw.lastname,
            isAdmin: false,
            isCoWorker: true,
            verified: true,
            role: 'coworker'
        };
        const accessToken = jwt.sign(coWorkerData, ACCESS_TOKEN_SECRET, { expiresIn: '12h' });
        res.json({ accessToken, user: { ...coWorkerData, canSeeStock: true } });
    } catch (err) {
        console.error('Co-worker login error:', err);
        res.status(500).json({ message: 'خطای پایگاه داده.' });
    }
});

app.get('/api/me', authenticateToken, (req, res) => {
    res.json({ user: req.user });
});

// Secure users list (Admin only, NO password returned)
app.get('/api/users', authenticateToken, isAdmin, async (req, res) => {
    try {
        const rows = await dbAll(
            'SELECT id, username, firstname, lastname, email, phone, isAdmin, created_at FROM users ORDER BY created_at DESC'
        );
        res.json(rows);
    } catch (err) {
        console.error('Error fetching users:', err);
        res.status(500).json({ error: 'خطا در دریافت اطلاعات کاربران' });
    }
});

app.delete('/api/admin/users/:id', authenticateToken, isAdmin, async (req, res) => {
    try {
        const target = await dbGet('SELECT id, isAdmin FROM users WHERE id = ?', [req.params.id]);
        if (!target) return res.status(404).json({ message: 'کاربر یافت نشد.' });
        if (target.isAdmin === 1) return res.status(400).json({ message: 'امکان حذف حساب ادمین وجود ندارد.' });
        await dbRun('DELETE FROM users WHERE id = ?', [req.params.id]);
        res.json({ success: true, message: 'کاربر حذف شد.' });
    } catch (err) {
        res.status(500).json({ message: 'خطا در حذف کاربر.' });
    }
});

// =========================================================
// ADMIN STATS & CO-WORKERS MANAGEMENT
// =========================================================
app.get('/api/admin/stats', authenticateToken, isAdmin, async (req, res) => {
    try {
        const [cats, subcats, prods, pendingCW, verifiedCW, users, services, software] = await Promise.all([
            dbGet('SELECT COUNT(*) as c FROM categories'),
            dbGet('SELECT COUNT(*) as c FROM subcategories'),
            dbGet('SELECT COUNT(*) as c FROM products'),
            dbGet('SELECT COUNT(*) as c FROM co_workers WHERE verified = 0'),
            dbGet('SELECT COUNT(*) as c FROM co_workers WHERE verified = 1'),
            dbGet('SELECT COUNT(*) as c FROM users WHERE isAdmin = 0'),
            dbGet('SELECT COUNT(*) as c FROM services'),
            dbGet('SELECT COUNT(*) as c FROM software')
        ]);
        res.json({
            categories: cats.c,
            subcategories: subcats.c,
            products: prods.c,
            pendingCoworkers: pendingCW.c,
            verifiedCoworkers: verifiedCW.c,
            users: users.c,
            services: services.c,
            software: software.c
        });
    } catch (err) {
        res.status(500).json({ error: 'خطا در دریافت آمار داشبورد' });
    }
});

app.get('/api/admin/coworkers', authenticateToken, isAdmin, async (req, res) => {
    try {
        const rows = await dbAll(
            'SELECT id, username, firstname, lastname, email, company_address, phone, verified, created_at FROM co_workers ORDER BY verified ASC, created_at DESC'
        );
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.put('/api/admin/coworkers/verify/:id', authenticateToken, isAdmin, async (req, res) => {
    try {
        const coworker = await dbGet('SELECT * FROM co_workers WHERE id = ?', [req.params.id]);
        if (!coworker) return res.status(404).json({ message: 'همکار یافت نشد.' });

        await dbRun('UPDATE co_workers SET verified = 1 WHERE id = ?', [coworker.id]);

        // Send approval pattern SMS via Panelchi
        const smsResult = await sendCoworkerApprovedSms(coworker);
        let msg = 'حساب همکار با موفقیت تایید و فعال شد.';
        if (smsResult.ok) {
            msg += smsResult.devMode
                ? ' (پیامک تایید در حالت تست محلی در کنسول ثبت شد)'
                : ' پیامک تایید برای همکار ارسال شد.';
        } else if (!smsResult.skipped) {
            msg += ` (هشدار ارسال پیامک: ${smsResult.error})`;
        }

        res.json({
            success: true,
            message: msg,
            smsSent: Boolean(smsResult.ok),
            smsDevMode: Boolean(smsResult.devMode),
            smsError: smsResult.ok ? null : (smsResult.error || null)
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.put('/api/admin/coworkers/unverify/:id', authenticateToken, isAdmin, async (req, res) => {
    try {
        const result = await dbRun('UPDATE co_workers SET verified = 0 WHERE id = ?', [req.params.id]);
        if (result.changes === 0) return res.status(404).json({ message: 'همکار یافت نشد.' });
        res.json({ success: true, message: 'تایید حساب همکار لغو شد.' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.delete('/api/admin/coworkers/:id', authenticateToken, isAdmin, async (req, res) => {
    try {
        const result = await dbRun('DELETE FROM co_workers WHERE id = ?', [req.params.id]);
        if (result.changes === 0) return res.status(404).json({ message: 'همکار یافت نشد.' });
        res.json({ success: true, message: 'درخواست/حساب همکار حذف شد.' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// =========================================================
// DYNAMIC CATEGORIES & SUBCATEGORIES ENDPOINTS
// =========================================================
app.get('/api/categories', async (req, res) => {
    try {
        const [categories, subcategories, prodCounts, subCounts] = await Promise.all([
            dbAll('SELECT * FROM categories ORDER BY sort_order ASC, id ASC'),
            dbAll('SELECT * FROM subcategories ORDER BY id ASC'),
            dbAll('SELECT category_slug, COUNT(*) as cnt FROM products GROUP BY category_slug'),
            dbAll('SELECT subcategory_id, COUNT(*) as cnt FROM products WHERE subcategory_id IS NOT NULL GROUP BY subcategory_id')
        ]);

        const catCountMap = new Map(prodCounts.map((r) => [r.category_slug, r.cnt]));
        const subCountMap = new Map(subCounts.map((r) => [r.subcategory_id, r.cnt]));
        const subByCat = new Map();

        for (const sub of subcategories) {
            if (!subByCat.has(sub.category_id)) subByCat.set(sub.category_id, []);
            subByCat.get(sub.category_id).push({
                ...sub,
                product_count: subCountMap.get(sub.id) || 0
            });
        }

        const result = categories.map((cat) => ({
            ...cat,
            product_count: catCountMap.get(cat.slug) || 0,
            subcategories: subByCat.get(cat.id) || []
        }));

        res.json(result);
    } catch (err) {
        console.error('Error fetching categories:', err);
        res.status(500).json({ error: 'خطا در دریافت دسته‌بندی‌ها' });
    }
});

app.post('/api/admin/categories', authenticateToken, isAdmin, (req, res) => {
    categoryImageUpload.single('image')(req, res, async (uploadErr) => {
        if (uploadErr) {
            return res.status(400).json({ message: uploadErr.message });
        }
        try {
            const name = String(req.body.name || '').trim();
            if (!name) return res.status(400).json({ message: 'نام دسته‌بندی الزامی است.' });

            const rawSlug = req.body.slug ? makeSlug(req.body.slug, 'cat') : makeSlug(name, 'cat');
            const slug = await ensureUniqueCategorySlug(rawSlug);
            const icon = String(req.body.icon || 'fa-layer-group').trim();
            const imagePath = req.file ? `/uploads/categories/${req.file.filename}` : (req.body.image_path || '/images/categories/parts.png');
            const sortOrder = Number.isFinite(Number(req.body.sort_order)) ? Number(req.body.sort_order) : 50;

            const result = await dbRun(
                'INSERT INTO categories (name, slug, icon, image_path, sort_order) VALUES (?, ?, ?, ?, ?)',
                [name, slug, icon, imagePath, sortOrder]
            );

            const created = await dbGet('SELECT * FROM categories WHERE id = ?', [result.lastID]);
            res.status(201).json({
                success: true,
                message: 'دسته‌بندی جدید با موفقیت ایجاد شد!',
                category: { ...created, subcategories: [], product_count: 0 }
            });
        } catch (err) {
            console.error('Error creating category:', err);
            res.status(500).json({ message: 'خطا در ایجاد دسته‌بندی.' });
        }
    });
});

app.put('/api/admin/categories/:id', authenticateToken, isAdmin, (req, res) => {
    categoryImageUpload.single('image')(req, res, async (uploadErr) => {
        if (uploadErr) {
            return res.status(400).json({ message: uploadErr.message });
        }
        try {
            const existing = await dbGet('SELECT * FROM categories WHERE id = ?', [req.params.id]);
            if (!existing) return res.status(404).json({ message: 'دسته‌بندی یافت نشد.' });

            const name = String(req.body.name || existing.name).trim();
            if (!name) return res.status(400).json({ message: 'نام دسته‌بندی نمی‌تواند خالی باشد.' });

            const icon = req.body.icon !== undefined ? String(req.body.icon).trim() : existing.icon;
            const imagePath = req.file ? `/uploads/categories/${req.file.filename}` : existing.image_path;
            const sortOrder = req.body.sort_order !== undefined && req.body.sort_order !== ''
                ? Number(req.body.sort_order)
                : existing.sort_order;

            await dbRun(
                'UPDATE categories SET name = ?, icon = ?, image_path = ?, sort_order = ? WHERE id = ?',
                [name, icon, imagePath, sortOrder, existing.id]
            );

            if (req.file && existing.image_path && existing.image_path.startsWith('/uploads/')) {
                safeUnlinkPublicFile(existing.image_path);
            }

            const updated = await dbGet('SELECT * FROM categories WHERE id = ?', [existing.id]);
            res.json({
                success: true,
                message: 'نام و مشخصات دسته‌بندی با موفقیت بروزرسانی شد!',
                category: updated
            });
        } catch (err) {
            console.error('Error updating category:', err);
            res.status(500).json({ message: 'خطا در ویرایش دسته‌بندی.' });
        }
    });
});

app.delete('/api/admin/categories/:id', authenticateToken, isAdmin, async (req, res) => {
    try {
        const existing = await dbGet('SELECT * FROM categories WHERE id = ?', [req.params.id]);
        if (!existing) return res.status(404).json({ message: 'دسته‌بندی یافت نشد.' });

        await dbRun('DELETE FROM subcategories WHERE category_id = ?', [existing.id]);
        await dbRun('UPDATE products SET subcategory_id = NULL WHERE category_id = ?', [existing.id]);
        await dbRun('DELETE FROM categories WHERE id = ?', [existing.id]);
        if (existing.image_path && existing.image_path.startsWith('/uploads/')) {
            safeUnlinkPublicFile(existing.image_path);
        }
        res.json({ success: true, message: 'دسته‌بندی حذف شد.' });
    } catch (err) {
        console.error('Error deleting category:', err);
        res.status(500).json({ message: 'خطا در حذف دسته‌بندی.' });
    }
});

app.post('/api/admin/categories/:categoryId/subcategories', authenticateToken, isAdmin, async (req, res) => {
    try {
        const category = await dbGet('SELECT * FROM categories WHERE id = ?', [req.params.categoryId]);
        if (!category) return res.status(404).json({ message: 'دسته‌بندی والد یافت نشد.' });

        const name = String(req.body.name || '').trim();
        if (!name) return res.status(400).json({ message: 'نام زیرمجموعه الزامی است.' });

        const baseSlug = req.body.slug ? makeSlug(req.body.slug, 'sub') : makeSlug(name, 'sub');
        const slug = await ensureUniqueSubcategorySlug(category.id, baseSlug);

        const result = await dbRun(
            'INSERT INTO subcategories (category_id, name, slug) VALUES (?, ?, ?)',
            [category.id, name, slug]
        );
        const created = await dbGet('SELECT * FROM subcategories WHERE id = ?', [result.lastID]);
        res.status(201).json({
            success: true,
            message: `زیرمجموعه «${name}» به دسته «${category.name}» اضافه شد!`,
            subcategory: created
        });
    } catch (err) {
        console.error('Error creating subcategory:', err);
        res.status(500).json({ message: 'خطا در افزودن زیرمجموعه.' });
    }
});

app.put('/api/admin/subcategories/:id', authenticateToken, isAdmin, async (req, res) => {
    try {
        const existing = await dbGet('SELECT * FROM subcategories WHERE id = ?', [req.params.id]);
        if (!existing) return res.status(404).json({ message: 'زیرمجموعه یافت نشد.' });

        const name = String(req.body.name || existing.name).trim();
        if (!name) return res.status(400).json({ message: 'نام زیرمجموعه الزامی است.' });

        await dbRun('UPDATE subcategories SET name = ? WHERE id = ?', [name, existing.id]);
        const updated = await dbGet('SELECT * FROM subcategories WHERE id = ?', [existing.id]);
        res.json({ success: true, message: 'زیرمجموعه ویرایش شد.', subcategory: updated });
    } catch (err) {
        res.status(500).json({ message: 'خطا در ویرایش زیرمجموعه.' });
    }
});

app.delete('/api/admin/subcategories/:id', authenticateToken, isAdmin, async (req, res) => {
    try {
        const existing = await dbGet('SELECT * FROM subcategories WHERE id = ?', [req.params.id]);
        if (!existing) return res.status(404).json({ message: 'زیرمجموعه یافت نشد.' });

        await dbRun('UPDATE products SET subcategory_id = NULL WHERE subcategory_id = ?', [existing.id]);
        await dbRun('DELETE FROM subcategories WHERE id = ?', [existing.id]);
        res.json({ success: true, message: 'زیرمجموعه حذف شد.' });
    } catch (err) {
        res.status(500).json({ message: 'خطا در حذف زیرمجموعه.' });
    }
});

// =========================================================
// PRODUCTS ENDPOINTS (Multi-image, Optional Video, Co-worker Stock Isolation)
// =========================================================
const PRODUCT_SELECT_BASE = `
    SELECT
        p.*,
        c.name AS category_name,
        c.icon AS category_icon,
        sc.name AS subcategory_name,
        sc.slug AS subcategory_slug
    FROM products p
    LEFT JOIN categories c ON (c.id = p.category_id OR c.slug = p.category_slug)
    LEFT JOIN subcategories sc ON sc.id = p.subcategory_id
`;

app.post('/api/admin/products', authenticateToken, isAdmin, (req, res) => {
    productMediaUpload.fields([
        { name: 'images', maxCount: 25 },
        { name: 'productImage', maxCount: 1 },
        { name: 'video', maxCount: 1 }
    ])(req, res, async (uploadErr) => {
        if (uploadErr) {
            return res.status(400).json({ message: uploadErr.message || 'خطا در آپلود فایل‌ها' });
        }
        try {
            const name = String(req.body.name || req.body.productName || '').trim();
            const description = String(req.body.description || req.body.productDescription || '').trim();
            const rawPrice = req.body.price ?? req.body.productPrice;
            const rawStock = req.body.stock ?? req.body.quantity ?? 0;
            const catIdInput = req.body.category_id;
            const catSlugInput = req.body.category_slug || req.body.productCategory;
            const subcatInput = req.body.subcategory_id;

            if (!name || rawPrice === undefined || rawPrice === '' || isNaN(Number(rawPrice))) {
                return res.status(400).json({ message: 'نام محصول و قیمت معتبر الزامی است.' });
            }

            // Resolve category
            let category = null;
            if (catIdInput) {
                category = await dbGet('SELECT * FROM categories WHERE id = ?', [catIdInput]);
            } else if (catSlugInput) {
                category = await dbGet('SELECT * FROM categories WHERE slug = ?', [catSlugInput]);
            }
            if (!category && !catSlugInput) {
                return res.status(400).json({ message: 'انتخاب دسته‌بندی الزامی است.' });
            }

            const finalCategoryId = category ? category.id : null;
            const finalCategorySlug = category ? category.slug : String(catSlugInput).trim();

            let finalSubcategoryId = null;
            if (subcatInput && String(subcatInput).trim() !== '') {
                const sub = await dbGet('SELECT id FROM subcategories WHERE id = ?', [subcatInput]);
                if (sub) finalSubcategoryId = sub.id;
            }

            const uploadedImages = [
                ...((req.files && req.files.images) || []),
                ...((req.files && req.files.productImage) || [])
            ];
            const uploadedVideo = req.files && req.files.video && req.files.video[0] ? req.files.video[0] : null;

            const imagePaths = uploadedImages.map((f) => `/uploads/products/images/${f.filename}`);
            const mainImagePath = imagePaths[0] || null;
            const videoPath = uploadedVideo ? `/uploads/products/videos/${uploadedVideo.filename}` : null;
            const stockVal = Math.max(0, parseInt(rawStock, 10) || 0);

            const insertResult = await dbRun(
                `INSERT INTO products (name, description, price, image_path, video_path, category_slug, category_id, subcategory_id, stock)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [name, description, parseFloat(rawPrice), mainImagePath, videoPath, finalCategorySlug, finalCategoryId, finalSubcategoryId, stockVal]
            );

            const productId = insertResult.lastID;
            for (let i = 0; i < imagePaths.length; i++) {
                await dbRun(
                    'INSERT INTO product_images (product_id, image_path, sort_order) VALUES (?, ?, ?)',
                    [productId, imagePaths[i], i]
                );
            }

            res.status(201).json({
                success: true,
                message: 'محصول با موفقیت ثبت شد و در فروشگاه نمایش داده می‌شود!',
                productId,
                images: imagePaths,
                video_path: videoPath
            });
        } catch (err) {
            console.error('Error adding product:', err);
            res.status(500).json({ message: 'خطا در افزودن محصول به پایگاه داده.' });
        }
    });
});

app.put('/api/admin/products/:id', authenticateToken, isAdmin, (req, res) => {
    productMediaUpload.fields([
        { name: 'images', maxCount: 25 },
        { name: 'productImage', maxCount: 1 },
        { name: 'video', maxCount: 1 }
    ])(req, res, async (uploadErr) => {
        if (uploadErr) {
            return res.status(400).json({ message: uploadErr.message || 'خطا در آپلود فایل‌ها' });
        }
        try {
            const productId = req.params.id;
            const existing = await dbGet('SELECT * FROM products WHERE id = ?', [productId]);
            if (!existing) return res.status(404).json({ message: 'محصول یافت نشد.' });

            const name = String(req.body.name || existing.name).trim();
            const description = req.body.description !== undefined ? String(req.body.description) : existing.description;
            const price = req.body.price !== undefined && req.body.price !== '' ? parseFloat(req.body.price) : existing.price;
            const stock = req.body.stock !== undefined && req.body.stock !== ''
                ? Math.max(0, parseInt(req.body.stock, 10) || 0)
                : existing.stock;

            let categoryId = existing.category_id;
            let categorySlug = existing.category_slug;
            if (req.body.category_id) {
                const cat = await dbGet('SELECT * FROM categories WHERE id = ?', [req.body.category_id]);
                if (cat) {
                    categoryId = cat.id;
                    categorySlug = cat.slug;
                }
            } else if (req.body.category_slug) {
                const cat = await dbGet('SELECT * FROM categories WHERE slug = ?', [req.body.category_slug]);
                categorySlug = req.body.category_slug;
                if (cat) categoryId = cat.id;
            }

            let subcategoryId = existing.subcategory_id;
            if (req.body.subcategory_id !== undefined) {
                subcategoryId = req.body.subcategory_id === '' || req.body.subcategory_id === 'null'
                    ? null
                    : Number(req.body.subcategory_id);
            }

            // Remove selected existing images
            if (req.body.remove_image_ids) {
                let idsToRemove = [];
                try {
                    idsToRemove = JSON.parse(req.body.remove_image_ids);
                } catch {}
                if (Array.isArray(idsToRemove) && idsToRemove.length) {
                    for (const imgId of idsToRemove) {
                        const row = await dbGet('SELECT * FROM product_images WHERE id = ? AND product_id = ?', [imgId, productId]);
                        if (row) {
                            await dbRun('DELETE FROM product_images WHERE id = ?', [row.id]);
                            safeUnlinkPublicFile(row.image_path);
                        }
                    }
                }
            }

            // Add any newly uploaded images
            const uploadedImages = [
                ...((req.files && req.files.images) || []),
                ...((req.files && req.files.productImage) || [])
            ];
            if (uploadedImages.length) {
                const maxOrderRow = await dbGet('SELECT MAX(sort_order) as m FROM product_images WHERE product_id = ?', [productId]);
                let nextOrder = (maxOrderRow && maxOrderRow.m !== null ? maxOrderRow.m : -1) + 1;
                for (const file of uploadedImages) {
                    const imgPath = `/uploads/products/images/${file.filename}`;
                    await dbRun(
                        'INSERT INTO product_images (product_id, image_path, sort_order) VALUES (?, ?, ?)',
                        [productId, imgPath, nextOrder++]
                    );
                }
            }

            // Recompute main image_path from product_images
            const firstImg = await dbGet(
                'SELECT image_path FROM product_images WHERE product_id = ? ORDER BY sort_order ASC, id ASC LIMIT 1',
                [productId]
            );
            const mainImagePath = firstImg ? firstImg.image_path : null;

            // Handle video update or removal
            let videoPath = existing.video_path;
            const uploadedVideo = req.files && req.files.video && req.files.video[0] ? req.files.video[0] : null;
            if (uploadedVideo) {
                if (existing.video_path) safeUnlinkPublicFile(existing.video_path);
                videoPath = `/uploads/products/videos/${uploadedVideo.filename}`;
            } else if (req.body.remove_video === '1' || req.body.remove_video === 'true') {
                if (existing.video_path) safeUnlinkPublicFile(existing.video_path);
                videoPath = null;
            }

            await dbRun(
                `UPDATE products
                 SET name = ?, description = ?, price = ?, stock = ?, category_id = ?, category_slug = ?, subcategory_id = ?, image_path = ?, video_path = ?
                 WHERE id = ?`,
                [name, description, price, stock, categoryId, categorySlug, subcategoryId, mainImagePath, videoPath, productId]
            );

            res.json({ success: true, message: 'محصول با موفقیت بروزرسانی شد!' });
        } catch (err) {
            console.error('Error updating product:', err);
            res.status(500).json({ message: 'خطا در بروزرسانی محصول.' });
        }
    });
});

app.delete('/api/admin/products/:id', authenticateToken, isAdmin, async (req, res) => {
    try {
        const product = await dbGet('SELECT * FROM products WHERE id = ?', [req.params.id]);
        if (!product) return res.status(404).json({ message: 'محصول یافت نشد.' });

        const imgs = await dbAll('SELECT image_path FROM product_images WHERE product_id = ?', [product.id]);
        for (const row of imgs) safeUnlinkPublicFile(row.image_path);
        if (product.image_path) safeUnlinkPublicFile(product.image_path);
        if (product.video_path) safeUnlinkPublicFile(product.video_path);

        await dbRun('DELETE FROM product_images WHERE product_id = ?', [product.id]);
        await dbRun('DELETE FROM products WHERE id = ?', [product.id]);
        res.json({ success: true, message: 'محصول با موفقیت حذف شد.' });
    } catch (err) {
        console.error('Error deleting product:', err);
        res.status(500).json({ message: 'خطا در حذف محصول.' });
    }
});

// Public / Auth-aware Product Queries
app.get('/api/products', attachOptionalUser, async (req, res) => {
    try {
        const { category, subcategory, q, sort, limit } = req.query;
        const where = [];
        const params = [];

        if (category) {
            if (/^\d+$/.test(String(category))) {
                where.push('(p.category_id = ? OR c.id = ?)');
                params.push(Number(category), Number(category));
            } else {
                where.push('p.category_slug = ?');
                params.push(String(category));
            }
        }
        if (subcategory) {
            if (/^\d+$/.test(String(subcategory))) {
                where.push('p.subcategory_id = ?');
                params.push(Number(subcategory));
            } else {
                where.push('sc.slug = ?');
                params.push(String(subcategory));
            }
        }
        if (q && String(q).trim()) {
            const term = `%${String(q).trim()}%`;
            where.push('(p.name LIKE ? OR p.description LIKE ? OR c.name LIKE ? OR sc.name LIKE ?)');
            params.push(term, term, term, term);
        }

        let orderBy = 'p.created_at DESC, p.id DESC';
        if (sort === 'price_asc') orderBy = 'p.price ASC';
        else if (sort === 'price_desc') orderBy = 'p.price DESC';

        const lim = Math.min(100, Math.max(1, parseInt(limit, 10) || 48));
        const sql = `${PRODUCT_SELECT_BASE} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} GROUP BY p.id ORDER BY ${orderBy} LIMIT ?`;
        const rows = await dbAll(sql, [...params, lim]);
        const withMedia = await attachMediaToProducts(rows);
        const safe = withMedia.map((p) => sanitizeProductForUser(p, req.user));
        res.json(safe);
    } catch (err) {
        console.error('Error listing products:', err);
        res.status(500).json({ error: 'خطا در دریافت محصولات' });
    }
});

app.get('/api/products/search', attachOptionalUser, async (req, res) => {
    try {
        const query = String(req.query.q || '').trim();
        if (!query) return res.json([]);
        const term = `%${query}%`;
        const rows = await dbAll(
            `${PRODUCT_SELECT_BASE}
             WHERE p.name LIKE ? OR p.description LIKE ? OR c.name LIKE ? OR sc.name LIKE ?
             GROUP BY p.id
             ORDER BY p.created_at DESC
             LIMIT 12`,
            [term, term, term, term]
        );
        const withMedia = await attachMediaToProducts(rows);
        res.json(withMedia.map((p) => sanitizeProductForUser(p, req.user)));
    } catch (err) {
        console.error('Search error:', err);
        res.status(500).json({ error: 'خطا در جستجو' });
    }
});

app.get('/api/products/category-counts', async (req, res) => {
    try {
        const cats = await dbAll('SELECT slug FROM categories');
        const rows = await dbAll('SELECT category_slug, COUNT(*) as count FROM products GROUP BY category_slug');
        const result = {};
        for (const c of cats) result[c.slug] = 0;
        for (const r of rows) result[r.category_slug] = r.count;
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.get('/api/products/category/:slug', attachOptionalUser, async (req, res) => {
    try {
        const { slug } = req.params;
        const { subcategory, sort } = req.query;
        const where = ['p.category_slug = ?'];
        const params = [slug];

        if (subcategory) {
            if (/^\d+$/.test(String(subcategory))) {
                where.push('p.subcategory_id = ?');
                params.push(Number(subcategory));
            } else {
                where.push('sc.slug = ?');
                params.push(String(subcategory));
            }
        }

        let orderBy = 'p.created_at DESC, p.id DESC';
        if (sort === 'price_asc') orderBy = 'p.price ASC';
        else if (sort === 'price_desc') orderBy = 'p.price DESC';

        const rows = await dbAll(
            `${PRODUCT_SELECT_BASE} WHERE ${where.join(' AND ')} GROUP BY p.id ORDER BY ${orderBy}`,
            params
        );
        const withMedia = await attachMediaToProducts(rows);
        res.json(withMedia.map((p) => sanitizeProductForUser(p, req.user)));
    } catch (err) {
        console.error('Category products error:', err);
        res.status(500).json({ message: 'خطا در دریافت محصولات' });
    }
});

app.get('/api/products/:id', attachOptionalUser, async (req, res) => {
    try {
        const productId = Number(req.params.id);
        if (!Number.isInteger(productId)) {
            return res.status(400).json({ error: 'شناسه محصول نامعتبر است.' });
        }
        const row = await dbGet(`${PRODUCT_SELECT_BASE} WHERE p.id = ? GROUP BY p.id`, [productId]);
        if (!row) return res.status(404).json({ error: 'محصول یافت نشد.' });

        const [enriched] = await attachMediaToProducts([row]);
        const relatedRows = await dbAll(
            `${PRODUCT_SELECT_BASE}
             WHERE p.category_slug = ? AND p.id != ?
             GROUP BY p.id
             ORDER BY (CASE WHEN p.subcategory_id = ? THEN 0 ELSE 1 END), p.created_at DESC
             LIMIT 8`,
            [row.category_slug, productId, row.subcategory_id || -1]
        );
        const enrichedRelated = await attachMediaToProducts(relatedRows);

        const safeProduct = sanitizeProductForUser(enriched, req.user);
        safeProduct.related = enrichedRelated.map((r) => sanitizeProductForUser(r, req.user));
        res.json(safeProduct);
    } catch (err) {
        console.error('Product detail error:', err);
        res.status(500).json({ error: 'خطا در دریافت جزئیات محصول' });
    }
});

// =========================================================
// SERVICES & SOFTWARE & COMPANY PRODUCTS (Admin + Public)
// =========================================================
app.post('/api/admin/services', authenticateToken, isAdmin, productMediaUpload.single('serviceImage'), async (req, res) => {
    try {
        const { serviceName, serviceDescription, servicePrice, serviceQuantity } = req.body;
        const imagePath = req.file ? `/uploads/products/images/${req.file.filename}` : null;
        if (!serviceName || !serviceQuantity || !servicePrice) {
            return res.status(400).json({ message: 'نام، قیمت و تعداد خدمات الزامی است.' });
        }
        const result = await dbRun(
            'INSERT INTO services (name, description, price, image_path, quantity) VALUES (?, ?, ?, ?, ?)',
            [serviceName.trim(), serviceDescription || '', parseFloat(servicePrice), imagePath, parseInt(serviceQuantity, 10) || 0]
        );
        res.status(201).json({ success: true, message: 'خدمت همکاری با موفقیت اضافه شد!', serviceId: result.lastID });
    } catch (err) {
        res.status(500).json({ message: 'خطا در افزودن خدمات' });
    }
});

app.put('/api/admin/services/:id', authenticateToken, isAdmin, productMediaUpload.any(), async (req, res) => {
    try {
        const { name, description, price, quantity } = req.body;
        if (!name || !price) return res.status(400).json({ message: 'نام و قیمت الزامی است.' });

        const updates = ['name = ?', 'price = ?'];
        const params = [name.trim(), parseFloat(price)];

        if (description !== undefined) {
            updates.push('description = ?');
            params.push(description);
        }
        if (quantity !== undefined && quantity !== '') {
            updates.push('quantity = ?');
            params.push(parseInt(quantity, 10) || 0);
        }
        if (req.files && req.files.length > 0) {
            updates.push('image_path = ?');
            params.push(`/uploads/products/images/${req.files[0].filename}`);
        }
        params.push(req.params.id);

        const result = await dbRun(`UPDATE services SET ${updates.join(', ')} WHERE id = ?`, params);
        if (result.changes === 0) return res.status(404).json({ message: 'خدمت یافت نشد.' });
        res.json({ success: true, message: 'خدمت بروزرسانی شد.' });
    } catch (err) {
        res.status(500).json({ message: 'خطا در بروزرسانی خدمت.' });
    }
});

app.delete('/api/admin/services/:id', authenticateToken, isAdmin, async (req, res) => {
    try {
        const row = await dbGet('SELECT * FROM services WHERE id = ?', [req.params.id]);
        if (!row) return res.status(404).json({ message: 'خدمت یافت نشد.' });
        if (row.image_path) safeUnlinkPublicFile(row.image_path);
        await dbRun('DELETE FROM services WHERE id = ?', [req.params.id]);
        res.json({ success: true, message: 'خدمت حذف شد.' });
    } catch (err) {
        res.status(500).json({ message: 'خطا در حذف خدمت.' });
    }
});

app.get('/api/services', authenticateToken, isVerifiedCoWorker, async (req, res) => {
    try {
        const rows = await dbAll('SELECT * FROM services ORDER BY created_at DESC');
        res.json(rows);
    } catch (err) {
        res.status(500).json({ message: 'خطا در دریافت خدمات' });
    }
});

app.post('/api/admin/software', authenticateToken, isAdmin, softwareUpload.fields([{ name: 'image', maxCount: 1 }, { name: 'software', maxCount: 1 }]), async (req, res) => {
    try {
        const { name, description } = req.body;
        const image = req.files && req.files.image ? req.files.image[0] : null;
        const softwareFile = req.files && req.files.software ? req.files.software[0] : null;
        if (!name || !softwareFile) {
            return res.status(400).json({ message: 'نام نرم‌افزار و فایل آن الزامی است.' });
        }
        const imagePath = image ? `/uploads/software/images/${image.filename}` : null;
        const filePath = `/uploads/software/files/${softwareFile.filename}`;
        const result = await dbRun(
            'INSERT INTO software (name, description, image_path, file_path) VALUES (?, ?, ?, ?)',
            [name.trim(), description || '', imagePath, filePath]
        );
        res.status(201).json({ success: true, message: 'نرم‌افزار با موفقیت اضافه شد!', softwareId: result.lastID });
    } catch (err) {
        res.status(500).json({ message: 'خطا در افزودن نرم‌افزار.' });
    }
});

app.get('/api/software', async (req, res) => {
    try {
        const rows = await dbAll('SELECT * FROM software ORDER BY created_at DESC');
        res.json(rows);
    } catch (err) {
        res.status(500).json({ message: 'خطا در دریافت لیست نرم‌افزار' });
    }
});

app.delete('/api/admin/software/:id', authenticateToken, isAdmin, async (req, res) => {
    try {
        const row = await dbGet('SELECT * FROM software WHERE id = ?', [req.params.id]);
        if (!row) return res.status(404).json({ message: 'نرم‌افزار یافت نشد.' });
        if (row.image_path) safeUnlinkPublicFile(row.image_path);
        if (row.file_path) safeUnlinkPublicFile(row.file_path);
        await dbRun('DELETE FROM software WHERE id = ?', [req.params.id]);
        res.json({ success: true, message: 'نرم‌افزار حذف شد.' });
    } catch (err) {
        res.status(500).json({ message: 'خطا در حذف نرم‌افزار.' });
    }
});

app.get('/api/admin/all-items', authenticateToken, isAdmin, async (req, res) => {
    try {
        const [products, services] = await Promise.all([
            dbAll(`${PRODUCT_SELECT_BASE} GROUP BY p.id ORDER BY p.created_at DESC`),
            dbAll("SELECT *, 'service' as type FROM services ORDER BY created_at DESC")
        ]);
        const enrichedProds = (await attachMediaToProducts(products)).map((p) => ({ ...p, type: 'product' }));
        const all = [...enrichedProds, ...services].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
        res.json(all);
    } catch (err) {
        res.status(500).json({ message: 'خطا در دریافت لیست آیتم‌ها' });
    }
});

app.get('/api/admin/item', authenticateToken, isAdmin, async (req, res) => {
    try {
        const { id, type } = req.query;
        if (!id || !type) return res.status(400).json({ message: 'شناسه و نوع آیتم الزامی است.' });
        if (type === 'product') {
            const row = await dbGet(`${PRODUCT_SELECT_BASE} WHERE p.id = ? GROUP BY p.id`, [id]);
            if (!row) return res.status(404).json({ message: 'محصول یافت نشد' });
            const [enriched] = await attachMediaToProducts([row]);
            return res.json(enriched);
        }
        if (type === 'service') {
            const row = await dbGet('SELECT * FROM services WHERE id = ?', [id]);
            if (!row) return res.status(404).json({ message: 'خدمت یافت نشد' });
            return res.json(row);
        }
        return res.status(400).json({ message: 'نوع آیتم نامعتبر است' });
    } catch (err) {
        res.status(500).json({ message: 'خطا در دریافت اطلاعات آیتم' });
    }
});

app.put('/api/admin/item/:id', authenticateToken, isAdmin, productMediaUpload.any(), async (req, res) => {
    try {
        const { id } = req.params;
        const { type } = req.query;
        const { name, description, price, category_slug, quantity, stock, image_path } = req.body;
        if (type === 'product') {
            const updates = ['name = ?', 'price = ?'];
            const params = [String(name || '').trim(), parseFloat(price)];
            if (category_slug) {
                const cat = await dbGet('SELECT id FROM categories WHERE slug = ?', [category_slug]);
                updates.push('category_slug = ?');
                params.push(category_slug.trim());
                if (cat) {
                    updates.push('category_id = ?');
                    params.push(cat.id);
                }
            }
            if (description !== undefined) {
                updates.push('description = ?');
                params.push(description);
            }
            if (stock !== undefined && stock !== '') {
                updates.push('stock = ?');
                params.push(parseInt(stock, 10) || 0);
            }
            if (req.files && req.files.length > 0) {
                updates.push('image_path = ?');
                params.push(`/uploads/products/images/${req.files[0].filename}`);
            } else if (image_path) {
                updates.push('image_path = ?');
                params.push(image_path);
            }
            params.push(id);
            await dbRun(`UPDATE products SET ${updates.join(', ')} WHERE id = ?`, params);
            return res.json({ message: 'محصول با موفقیت بروزرسانی شد' });
        }
        if (type === 'service') {
            const updates = ['name = ?', 'price = ?'];
            const params = [String(name || '').trim(), parseFloat(price)];
            if (description !== undefined) {
                updates.push('description = ?');
                params.push(description);
            }
            if (quantity !== undefined && quantity !== '') {
                updates.push('quantity = ?');
                params.push(parseInt(quantity, 10) || 0);
            }
            if (req.files && req.files.length > 0) {
                updates.push('image_path = ?');
                params.push(`/uploads/products/images/${req.files[0].filename}`);
            } else if (image_path) {
                updates.push('image_path = ?');
                params.push(image_path);
            }
            params.push(id);
            await dbRun(`UPDATE services SET ${updates.join(', ')} WHERE id = ?`, params);
            return res.json({ message: 'خدمت با موفقیت بروزرسانی شد' });
        }
        return res.status(400).json({ message: 'نوع آیتم نامعتبر است' });
    } catch (err) {
        res.status(500).json({ message: 'خطا در بروزرسانی آیتم' });
    }
});

// Company products (Admin only)
app.get('/api/company-products', authenticateToken, isAdmin, async (req, res) => {
    try {
        res.json(await dbAll('SELECT * FROM company_products ORDER BY id DESC'));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/company-products/:id', authenticateToken, isAdmin, async (req, res) => {
    try {
        const row = await dbGet('SELECT * FROM company_products WHERE id = ?', [req.params.id]);
        if (!row) return res.status(404).json({ error: 'Product not found' });
        res.json(row);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/company-products', authenticateToken, isAdmin, companyProductUpload.single('image'), async (req, res) => {
    try {
        const { name, category, price, company } = req.body;
        const image_path = req.file ? `/uploads/company_products/${req.file.filename}` : null;
        const result = await dbRun(
            'INSERT INTO company_products (name, category, price, image_path, company) VALUES (?, ?, ?, ?, ?)',
            [name, category, price, image_path, company]
        );
        res.status(201).json({ success: true, id: result.lastID });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.put('/api/company-products/:id', authenticateToken, isAdmin, companyProductUpload.single('image'), async (req, res) => {
    try {
        const { name, category, price, company } = req.body;
        const image_path = req.file ? `/uploads/company_products/${req.file.filename}` : req.body.image_path;
        await dbRun(
            'UPDATE company_products SET name = ?, category = ?, price = ?, image_path = ?, company = ? WHERE id = ?',
            [name, category, price, image_path, company, req.params.id]
        );
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.delete('/api/company-products/:id', authenticateToken, isAdmin, async (req, res) => {
    try {
        const result = await dbRun('DELETE FROM company_products WHERE id = ?', [req.params.id]);
        res.json({ success: true, changes: result.changes });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// =========================================================
// PAGE ROUTES (Including Dynamic Categories & Product Detail)
// =========================================================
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

// Dynamic category route — works for BOTH seeded and admin-created categories!
app.get('/category/:slug', (req, res) => {
    const unified = path.join(htmlDir, 'category.html');
    if (fs.existsSync(unified)) {
        return res.sendFile(unified);
    }
    res.sendFile(path.join(htmlDir, 'category', 'parts.html'));
});

// Dedicated Digikala-style product page
app.get(['/product/:id', '/product.html'], (req, res) => {
    res.sendFile(path.join(htmlDir, 'product.html'));
});

app.get('*', (req, res) => {
    if (req.path.startsWith('/api/')) {
        return res.status(404).json({ error: 'API endpoint not found' });
    }
    const rel = req.path.replace(/^\/+/, '');
    if (sendHtmlIfExists(res, rel)) return;
    if (!rel.endsWith('.html') && sendHtmlIfExists(res, rel + '.html')) return;
    res.sendFile(path.join(htmlDir, 'index.html'));
});

// =========================================================
// DATABASE SCHEMA, MIGRATIONS & DEFAULT CATEGORY SEEDING
// =========================================================
const SCHEMA_SQL = [
    `PRAGMA foreign_keys = ON`,
    `CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        firstname TEXT NOT NULL,
        lastname TEXT,
        email TEXT UNIQUE,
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
    `CREATE TABLE IF NOT EXISTS categories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        slug TEXT UNIQUE NOT NULL,
        icon TEXT DEFAULT 'fa-layer-group',
        image_path TEXT,
        sort_order INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS subcategories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        category_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        slug TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(category_id, slug),
        FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        description TEXT,
        price REAL NOT NULL,
        image_path TEXT,
        video_path TEXT,
        category_slug TEXT NOT NULL,
        category_id INTEGER,
        subcategory_id INTEGER,
        stock INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS product_images (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        product_id INTEGER NOT NULL,
        image_path TEXT NOT NULL,
        sort_order INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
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

const DEFAULT_CATEGORIES = [
    {
        name: 'کامپیوتر و قطعات',
        slug: 'parts',
        icon: 'fa-microchip',
        image_path: '/images/categories/parts.png',
        sort_order: 1,
        subs: ['پردازنده (CPU)', 'مادربرد', 'کارت گرافیک', 'رم (RAM)', 'حافظه SSD و هارد', 'پاور', 'خنک‌کننده', 'کیس']
    },
    {
        name: 'لپ‌تاپ',
        slug: 'laptop',
        icon: 'fa-laptop',
        image_path: '/images/categories/laptop.png',
        sort_order: 2,
        subs: ['ایسوس (ASUS)', 'لنوو (Lenovo)', 'اچ‌پی (HP)', 'دل (Dell)', 'اپل (Apple)']
    },
    {
        name: 'مانیتور',
        slug: 'monitor',
        icon: 'fa-desktop',
        image_path: '/images/categories/monitor.png',
        sort_order: 3,
        subs: ['دل (Dell)', 'ایسوس (ASUS)', 'ال‌جی (LG)', 'سامسونگ (Samsung)', 'ام‌اس‌آی (MSI)']
    },
    {
        name: 'کیس و سیستم اسمبل‌شده',
        slug: 'assembled-cases',
        icon: 'fa-computer',
        image_path: '/images/categories/case.png',
        sort_order: 4,
        subs: ['سیستم گیمینگ', 'سیستم رندرینگ', 'سیستم اداری', 'سیستم اقتصادی']
    },
    {
        name: 'لوازم جانبی و گیمینگ',
        slug: 'accessories',
        icon: 'fa-keyboard',
        image_path: '/images/categories/accessories.png',
        sort_order: 5,
        subs: ['کیبورد', 'ماوس', 'هدست', 'اسپیکر', 'ماوس‌پد', 'دسته بازی']
    },
    {
        name: 'تجهیزات شبکه',
        slug: 'network-equipment',
        icon: 'fa-network-wired',
        image_path: '/images/categories/network.png',
        sort_order: 6,
        subs: ['مودم و روتر', 'سوئیچ شبکه', 'کارت شبکه', 'اکسس‌پوینت']
    },
    {
        name: 'ماشین‌های اداری',
        slug: 'office-machines',
        icon: 'fa-print',
        image_path: '/images/categories/office.png',
        sort_order: 7,
        subs: ['پرینتر', 'اسکنر', 'کارتریج و مواد مصرفی']
    },
    {
        name: 'مینی پی‌سی',
        slug: 'mini-pc',
        icon: 'fa-hdd',
        image_path: '/images/categories/minipc.png',
        sort_order: 8,
        subs: ['Dell', 'HP', 'Lenovo', 'Intel NUC']
    },
    {
        name: 'آل‌این‌وان',
        slug: 'all-in-one',
        icon: 'fa-tv',
        image_path: '/images/categories/aio.png',
        sort_order: 9,
        subs: ['Apple iMac', 'HP', 'Dell', 'Lenovo']
    },
    {
        name: 'نرم‌افزار',
        slug: 'software',
        icon: 'fa-compact-disc',
        image_path: '/images/categories/software.png',
        sort_order: 10,
        subs: ['سیستم‌عامل', 'آفیس', 'ابزار تخصصی']
    }
];

async function initDatabase() {
    fs.mkdirSync(path.join(__dirname, 'db'), { recursive: true });

    for (const sql of SCHEMA_SQL) {
        await execSql(sql);
    }

    // Safely migrate users table if email is still NOT NULL (so users can register with phone + username without email)
    const userCols = await dbAll('PRAGMA table_info(users)');
    const emailCol = userCols.find((c) => c.name === 'email');
    if (emailCol && emailCol.notnull === 1) {
        console.log('🔄 در حال بروزرسانی ساختار جدول users برای اختیاری کردن ایمیل...');
        await execSql(`
            PRAGMA foreign_keys = OFF;
            BEGIN TRANSACTION;
            CREATE TABLE users_new (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                firstname TEXT NOT NULL,
                lastname TEXT,
                email TEXT UNIQUE,
                phone TEXT,
                password TEXT NOT NULL,
                isAdmin INTEGER DEFAULT 0,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );
            INSERT INTO users_new (id, username, firstname, lastname, email, phone, password, isAdmin, created_at)
            SELECT id, username, firstname, lastname, email, phone, password, isAdmin, created_at FROM users;
            DROP TABLE users;
            ALTER TABLE users_new RENAME TO users;
            COMMIT;
            PRAGMA foreign_keys = ON;
        `);
    }

    // Add missing columns to products table safely
    const prodCols = await dbAll('PRAGMA table_info(products)');
    const prodColNames = new Set(prodCols.map((c) => c.name));
    if (!prodColNames.has('category_id')) {
        await dbRun('ALTER TABLE products ADD COLUMN category_id INTEGER');
    }
    if (!prodColNames.has('subcategory_id')) {
        await dbRun('ALTER TABLE products ADD COLUMN subcategory_id INTEGER');
    }
    if (!prodColNames.has('video_path')) {
        await dbRun('ALTER TABLE products ADD COLUMN video_path TEXT');
    }

    // Add missing column to company_products
    const compCols = await dbAll('PRAGMA table_info(company_products)');
    if (compCols.length && !compCols.some((c) => c.name === 'company')) {
        await dbRun('ALTER TABLE company_products ADD COLUMN company TEXT');
    }

    // Seed default categories if table is empty
    const catCount = await dbGet('SELECT COUNT(*) as cnt FROM categories');
    if (!catCount || catCount.cnt === 0) {
        for (const cat of DEFAULT_CATEGORIES) {
            const res = await dbRun(
                'INSERT INTO categories (name, slug, icon, image_path, sort_order) VALUES (?, ?, ?, ?, ?)',
                [cat.name, cat.slug, cat.icon, cat.image_path, cat.sort_order]
            );
            for (const subName of cat.subs) {
                const subSlug = await ensureUniqueSubcategorySlug(res.lastID, makeSlug(subName, 'sub'));
                await dbRun(
                    'INSERT INTO subcategories (category_id, name, slug) VALUES (?, ?, ?)',
                    [res.lastID, subName, subSlug]
                );
            }
        }
        console.log('✅ دسته‌بندی‌ها و زیرمجموعه‌های پیش‌فرض ایجاد شدند.');
    }

    // Link any legacy products without category_id to their matching category
    await dbRun(`
        UPDATE products
        SET category_id = (SELECT c.id FROM categories c WHERE c.slug = products.category_slug LIMIT 1)
        WHERE category_id IS NULL
    `);

    // Ensure default Admin exists
    const admin = await dbGet('SELECT id FROM users WHERE username = ?', ['Admin']);
    if (!admin) {
        const defaultAdminPass = process.env.DEFAULT_ADMIN_PASSWORD || 'شیئهد';
        const hashed = await bcrypt.hash(defaultAdminPass, 10);
        await dbRun(
            'INSERT INTO users (username, firstname, lastname, email, phone, password, isAdmin) VALUES (?, ?, ?, ?, ?, ?, ?)',
            ['Admin', 'مدیر', 'رایاناپ', 'admin@rayanap.local', '09000000000', hashed, 1]
        );
        console.log('✅ کاربر ادمین ساخته شد (Admin)');
    }

    console.log('✅ دیتابیس رایاناپ آماده است.');
}

const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || '0.0.0.0';
let server;

initDatabase()
    .then(() => {
        server = app.listen(PORT, HOST, () => {
            console.log(`🚀 Rayanap Glassmorphism Server running at http://localhost:${PORT}`);
        });
        server.on('error', (error) => {
            if (error.code === 'EADDRINUSE') {
                console.error(`❌ Port ${PORT} is already in use!`);
            } else {
                console.error('❌ Server error:', error);
            }
            process.exit(1);
        });
    })
    .catch((err) => {
        console.error('❌ خطا در آماده‌سازی دیتابیس:', err);
        process.exit(1);
    });

function shutdown() {
    if (!server) return process.exit(0);
    server.close(() => {
        db.close(() => process.exit(0));
    });
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
