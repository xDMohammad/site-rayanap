const crypto = require('crypto');

// Unambiguous English uppercase, lowercase, and digits
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWER = 'abcdefghjkmnpqrstuvwxyz';
const DIGITS = '23456789';
const ALL = UPPER + LOWER + DIGITS;

const CAPTCHA_TTL_MS = 3 * 60 * 1000; // 3 minutes
const MAX_STORE_SIZE = 5000;

const store = new Map(); // id -> { answer, expiresAt, createdAt }

function randInt(min, max) {
    return crypto.randomInt(min, max + 1);
}

function pick(charset) {
    return charset[crypto.randomInt(0, charset.length)];
}

function generateCode(length = 6) {
    // Guarantee mix of uppercase, lowercase, and digits
    const chars = [
        pick(UPPER),
        pick(UPPER),
        pick(LOWER),
        pick(LOWER),
        pick(DIGITS),
        pick(DIGITS)
    ];
    while (chars.length < length) {
        chars.push(pick(ALL));
    }
    // Cryptographic Fisher-Yates shuffle
    for (let i = chars.length - 1; i > 0; i--) {
        const j = crypto.randomInt(0, i + 1);
        [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    return chars.join('');
}

function escapeXml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function buildHardSvg(code) {
    const width = 236;
    const height = 76;
    const bgHue1 = randInt(195, 235);
    const bgHue2 = randInt(14, 34);

    const fonts = [
        "'Trebuchet MS', sans-serif",
        "Georgia, serif",
        "'Courier New', monospace",
        "Verdana, sans-serif",
        "Tahoma, sans-serif"
    ];

    const charColors = [
        '#0f172a',
        '#1e3a8a',
        '#9a3412',
        '#0f766e',
        '#3730a3',
        '#7c2d12',
        '#1d4ed8'
    ];

    // Subtle geometric mesh grid
    let gridLines = '';
    for (let x = 14; x < width; x += randInt(16, 22)) {
        const x2 = x + randInt(-6, 6);
        gridLines += `<line x1="${x}" y1="0" x2="${x2}" y2="${height}" stroke="rgba(15,23,42,0.07)" stroke-width="1"/>`;
    }
    for (let y = 14; y < height; y += randInt(14, 20)) {
        const y2 = y + randInt(-5, 5);
        gridLines += `<line x1="0" y1="${y}" x2="${width}" y2="${y2}" stroke="rgba(15,23,42,0.07)" stroke-width="1"/>`;
    }

    // Decoy faint ghost characters to defeat naive OCR
    let ghosts = '';
    for (let i = 0; i < 6; i++) {
        const ch = pick(ALL);
        const gx = randInt(12, width - 20);
        const gy = randInt(18, height - 10);
        const rot = randInt(-45, 45);
        ghosts += `<text x="${gx}" y="${gy}" fill="rgba(15,23,42,0.09)" font-size="${randInt(18, 28)}" font-family="${fonts[randInt(0, fonts.length - 1)]}" transform="rotate(${rot} ${gx} ${gy})">${escapeXml(ch)}</text>`;
    }

    // Background interference bezier curves
    let backCurves = '';
    for (let i = 0; i < 5; i++) {
        const y1 = randInt(5, height - 5);
        const y2 = randInt(5, height - 5);
        const cx1 = randInt(30, 110);
        const cy1 = randInt(-10, height + 10);
        const cx2 = randInt(125, 205);
        const cy2 = randInt(-10, height + 10);
        const stroke = i % 2 === 0 ? 'rgba(255,90,0,0.28)' : 'rgba(37,99,235,0.24)';
        backCurves += `<path d="M 0 ${y1} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${width} ${y2}" fill="none" stroke="${stroke}" stroke-width="${(randInt(12, 24) / 10).toFixed(1)}" stroke-linecap="round"/>`;
    }

    // Foreground distorted characters
    let charsSvg = '';
    const slotWidth = (width - 28) / code.length;
    for (let i = 0; i < code.length; i++) {
        const ch = code[i];
        const x = Math.round(18 + i * slotWidth + randInt(-2, 4));
        const y = randInt(44, 56);
        const rot = randInt(-22, 22);
        const skew = randInt(-12, 12);
        const fontSize = randInt(26, 33);
        const color = charColors[randInt(0, charColors.length - 1)];
        const font = fonts[randInt(0, fonts.length - 1)];
        const weight = randInt(0, 1) ? 800 : 700;

        charsSvg += `<g transform="translate(${x},${y}) rotate(${rot}) skewX(${skew})">`;
        charsSvg += `<text x="1" y="1" fill="rgba(255,255,255,0.75)" font-size="${fontSize}" font-weight="${weight}" font-family="${font}">${escapeXml(ch)}</text>`;
        charsSvg += `<text x="0" y="0" fill="${color}" stroke="${color}" stroke-width="0.4" font-size="${fontSize}" font-weight="${weight}" font-family="${font}">${escapeXml(ch)}</text>`;
        charsSvg += `</g>`;
    }

    // Foreground noise lines & speckle dots
    let frontNoise = '';
    for (let i = 0; i < 3; i++) {
        const y1 = randInt(12, height - 12);
        const y2 = randInt(12, height - 12);
        const cx = randInt(50, width - 50);
        const cy = randInt(0, height);
        frontNoise += `<path d="M ${randInt(0, 20)} ${y1} Q ${cx} ${cy} ${width - randInt(0, 20)} ${y2}" fill="none" stroke="rgba(15,23,42,0.32)" stroke-width="1.2" stroke-dasharray="${randInt(4, 10)} ${randInt(3, 6)}"/>`;
    }
    for (let i = 0; i < 48; i++) {
        const cx = randInt(4, width - 4);
        const cy = randInt(4, height - 4);
        const r = (randInt(8, 20) / 10).toFixed(1);
        const fill = i % 3 === 0 ? 'rgba(255,90,0,0.34)' : 'rgba(15,23,42,0.22)';
        frontNoise += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/>`;
    }

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="کد امنیتی">
  <defs>
    <linearGradient id="cbg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="hsl(${bgHue1}, 65%, 94%)"/>
      <stop offset="55%" stop-color="#f8fafc"/>
      <stop offset="100%" stop-color="hsl(${bgHue2}, 85%, 93%)"/>
    </linearGradient>
  </defs>
  <rect width="100%" height="100%" rx="12" fill="url(#cbg)"/>
  ${gridLines}
  ${ghosts}
  ${backCurves}
  ${charsSvg}
  ${frontNoise}
</svg>`;

    return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
}

function cleanupExpired() {
    const now = Date.now();
    for (const [id, entry] of store.entries()) {
        if (entry.expiresAt <= now) {
            store.delete(id);
        }
    }
    if (store.size > MAX_STORE_SIZE) {
        const overflow = store.size - MAX_STORE_SIZE;
        let removed = 0;
        for (const id of store.keys()) {
            store.delete(id);
            removed++;
            if (removed >= overflow) break;
        }
    }
}

function createCaptcha() {
    cleanupExpired();
    const id = crypto.randomBytes(18).toString('hex');
    const code = generateCode(6);
    const expiresAt = Date.now() + CAPTCHA_TTL_MS;

    store.set(id, {
        answer: code.toLowerCase(),
        expiresAt,
        createdAt: Date.now()
    });

    return {
        captchaId: id,
        image: buildHardSvg(code),
        expiresInSeconds: Math.floor(CAPTCHA_TTL_MS / 1000)
    };
}

function verifyCaptcha(captchaId, userInput) {
    if (!captchaId || typeof captchaId !== 'string' || !userInput || typeof userInput !== 'string') {
        return { valid: false, reason: 'لطفاً کد امنیتی (کپچا) را وارد کنید.' };
    }

    const record = store.get(captchaId);
    // Always consume on first verification attempt (strict one-time token)
    store.delete(captchaId);

    if (!record) {
        return { valid: false, reason: 'کد امنیتی نامعتبر یا قبلاً استفاده شده است. لطفاً کد جدید بگیرید.' };
    }

    if (Date.now() > record.expiresAt) {
        return { valid: false, reason: 'کد امنیتی منقضی شده است. لطفاً کد جدید بگیرید.' };
    }

    const normalizedInput = userInput.trim().toLowerCase();
    const expectedBuf = Buffer.from(record.answer, 'utf8');
    const actualBuf = Buffer.from(normalizedInput, 'utf8');

    if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
        return { valid: false, reason: 'کد امنیتی اشتباه است. لطفاً مجدداً تلاش کنید.' };
    }

    return { valid: true };
}

setInterval(cleanupExpired, 60 * 1000).unref();

module.exports = {
    createCaptcha,
    verifyCaptcha
};
