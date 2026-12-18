const crypto = require('crypto');
const smsConfig = require('../config/sms.config');

const sessions = new Map(); // otpToken -> { type, phone, userData, otpHash, expiresAt, resendAvailableAt, attempts }
const MAX_SESSIONS = 4000;

function normalizeDigits(str) {
    return String(str || '')
        .trim()
        .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
        .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
        .replace(/\s+/g, '');
}

function generateNumericCode(length = 6) {
    const min = Math.pow(10, length - 1);
    const max = Math.pow(10, length);
    return String(crypto.randomInt(min, max));
}

function hashCode(code) {
    return crypto.createHash('sha256').update(String(code)).digest();
}

function cleanupExpired() {
    const now = Date.now();
    for (const [token, s] of sessions.entries()) {
        // Keep session briefly after code expiry so user can hit "resend" within 10 minutes
        if (s.sessionHardExpireAt <= now) {
            sessions.delete(token);
        }
    }
    if (sessions.size > MAX_SESSIONS) {
        const overflow = sessions.size - MAX_SESSIONS;
        let removed = 0;
        for (const token of sessions.keys()) {
            sessions.delete(token);
            if (++removed >= overflow) break;
        }
    }
}

function createOtpSession({ type, phone, userData }) {
    cleanupExpired();
    const cfg = smsConfig.otp || {};
    const length = cfg.length || 6;
    const expiresInSeconds = cfg.expiresInSeconds || 120;
    const resendCooldownSeconds = cfg.resendCooldownSeconds || 60;

    const otpToken = crypto.randomBytes(20).toString('hex');
    const code = generateNumericCode(length);
    const now = Date.now();

    sessions.set(otpToken, {
        type,
        phone,
        userData,
        otpHash: hashCode(code),
        expiresAt: now + expiresInSeconds * 1000,
        resendAvailableAt: now + resendCooldownSeconds * 1000,
        sessionHardExpireAt: now + 15 * 60 * 1000,
        attempts: 0
    });

    return {
        otpToken,
        code,
        expiresInSeconds,
        resendCooldownSeconds
    };
}

function resendOtpSession(otpToken) {
    const session = sessions.get(otpToken);
    if (!session || Date.now() > session.sessionHardExpireAt) {
        sessions.delete(otpToken);
        return { ok: false, error: 'نشست تایید شماره منقضی شده است. لطفاً دوباره فرم ثبت‌نام را ارسال کنید.' };
    }
    const now = Date.now();
    if (now < session.resendAvailableAt) {
        const retryAfterSeconds = Math.ceil((session.resendAvailableAt - now) / 1000);
        return {
            ok: false,
            retryAfterSeconds,
            error: `لطفاً ${retryAfterSeconds} ثانیه دیگر برای ارسال مجدد صبر کنید.`
        };
    }

    const cfg = smsConfig.otp || {};
    const length = cfg.length || 6;
    const expiresInSeconds = cfg.expiresInSeconds || 120;
    const resendCooldownSeconds = cfg.resendCooldownSeconds || 60;
    const code = generateNumericCode(length);

    session.otpHash = hashCode(code);
    session.expiresAt = now + expiresInSeconds * 1000;
    session.resendAvailableAt = now + resendCooldownSeconds * 1000;
    session.attempts = 0;

    return {
        ok: true,
        code,
        phone: session.phone,
        expiresInSeconds,
        resendCooldownSeconds
    };
}

function verifyOtpSession(otpToken, rawCode) {
    const session = sessions.get(otpToken);
    if (!session || Date.now() > session.sessionHardExpireAt) {
        sessions.delete(otpToken);
        return { ok: false, expired: true, error: 'نشست تایید کد منقضی شده است. لطفاً دوباره ثبت‌نام کنید.' };
    }

    const now = Date.now();
    if (now > session.expiresAt) {
        return { ok: false, codeExpired: true, error: 'زمان اعتبار این کد به پایان رسیده است. روی «ارسال مجدد کد» بزنید.' };
    }

    const maxAttempts = (smsConfig.otp && smsConfig.otp.maxAttempts) || 5;
    if (session.attempts >= maxAttempts) {
        sessions.delete(otpToken);
        return { ok: false, locked: true, error: 'تعداد تلاش‌های اشتباه بیش از حد مجاز بود. لطفاً مجدداً ثبت‌نام کنید.' };
    }

    const cleanCode = normalizeDigits(rawCode);
    if (!cleanCode) {
        return { ok: false, error: 'لطفاً کد تایید پیامکی را وارد کنید.' };
    }

    const candidateHash = hashCode(cleanCode);
    const match = candidateHash.length === session.otpHash.length &&
        crypto.timingSafeEqual(candidateHash, session.otpHash);

    if (!match) {
        session.attempts += 1;
        const left = maxAttempts - session.attempts;
        if (left <= 0) {
            sessions.delete(otpToken);
            return { ok: false, locked: true, error: 'تعداد تلاش‌های اشتباه به پایان رسید. لطفاً مجدداً ثبت‌نام کنید.' };
        }
        return {
            ok: false,
            remainingAttempts: left,
            error: `کد تایید اشتباه است (${left} تلاش باقی‌مانده).`
        };
    }

    // Strict one-time consumption on success
    sessions.delete(otpToken);
    return {
        ok: true,
        type: session.type,
        phone: session.phone,
        userData: session.userData
    };
}

function cancelOtpSession(otpToken) {
    sessions.delete(otpToken);
}

setInterval(cleanupExpired, 2 * 60 * 1000).unref();

module.exports = {
    createOtpSession,
    resendOtpSession,
    verifyOtpSession,
    cancelOtpSession
};
