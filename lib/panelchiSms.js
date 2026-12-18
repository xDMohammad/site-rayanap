const smsConfig = require('../config/sms.config');

/**
 * Normalize Iranian mobile number to Panelchi's E.164 format (+989XXXXXXXXX)
 */
function normalizeIranMobile(phone) {
    if (!phone) return null;
    const latin = String(phone)
        .trim()
        .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
        .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
        .replace(/[\s\-()]/g, '');

    if (/^\+989\d{9}$/.test(latin)) return latin;
    if (/^00989\d{9}$/.test(latin)) return '+' + latin.slice(2);
    if (/^989\d{9}$/.test(latin)) return '+' + latin;
    if (/^09\d{9}$/.test(latin)) return '+98' + latin.slice(1);
    if (/^9\d{9}$/.test(latin)) return '+98' + latin;
    return null;
}

function maskMobile(phone) {
    const clean = String(phone || '').replace(/^\+98/, '0');
    if (clean.length < 7) return clean;
    return clean.slice(0, 4) + '•••' + clean.slice(-4);
}

/**
 * Send a pattern SMS through Panelchi API (POST https://api.panelchi.com/sms/pattern)
 */
async function sendPatternSms({ recipient, patternSlug, variables = {} }) {
    const normalizedRecipient = normalizeIranMobile(recipient);
    if (!normalizedRecipient) {
        return {
            ok: false,
            error: 'شماره موبایل معتبر ایران (مثال: 09123456789) وارد کنید.'
        };
    }

    const forceDevMode = process.env.SMS_DEV_MODE === 'true';
    const apiKey = String(smsConfig.apiKey || '').trim();
    if (forceDevMode || !apiKey) {
        if (forceDevMode || smsConfig.allowDevFallbackWhenNoKey) {
            console.log('═══════════════════════════════════════════════════');
            console.log('📩 [SMS DEV MODE — Panelchi apiKey خالی است]');
            console.log(`   گیرنده: ${normalizedRecipient}`);
            console.log(`   پترن:   ${patternSlug}`);
            console.log(`   متغیرها:`, variables);
            console.log('═══════════════════════════════════════════════════');
            return {
                ok: true,
                devMode: true,
                recipient: normalizedRecipient,
                message: 'حالت تست محلی: پیامک در کنسول سرور ثبت شد.'
            };
        }
        return {
            ok: false,
            error: 'تنظیمات پنل پیامک پنلچی (apiKey) انجام نشده است.'
        };
    }

    const payload = {
        pattern: patternSlug,
        variables,
        recipient: normalizedRecipient,
        sourceNumber: String(smsConfig.sourceNumber || '10001')
    };

    try {
        const res = await fetch(smsConfig.apiUrl, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type': 'application/json',
                'Accept': 'application/json'
            },
            body: JSON.stringify(payload)
        });

        const body = await res.json().catch(() => ({}));
        if (res.ok) {
            return {
                ok: true,
                devMode: false,
                recipient: normalizedRecipient,
                response: body
            };
        }

        const apiMsg = body.detail || body.title || (body.meta && body.meta.message) || body.message || `خطای پنلچی (${res.status})`;
        console.error('[Panelchi SMS Error]', res.status, body);
        return {
            ok: false,
            status: res.status,
            error: `خطا در ارسال پیامک: ${apiMsg}`
        };
    } catch (err) {
        console.error('[Panelchi SMS Network Error]', err.message);
        return {
            ok: false,
            error: 'عدم دسترسی به سرویس پیامک پنلچی. لطفاً اتصال اینترنت سرور را بررسی کنید.'
        };
    }
}

async function sendOtpSms(mobile, code) {
    const otpPattern = smsConfig.patterns.otp;
    const varName = otpPattern.codeVariable || 'code';
    return sendPatternSms({
        recipient: mobile,
        patternSlug: otpPattern.slug,
        variables: { [varName]: String(code) }
    });
}

async function sendCoworkerApprovedSms(coworker) {
    const cfg = smsConfig.patterns.coworkerApproved;
    if (!cfg || !cfg.enabled || !cfg.slug) {
        return { ok: false, skipped: true, error: 'پترن پیامک تایید همکار غیرفعال است.' };
    }
    const fullName = `${coworker.firstname || ''} ${coworker.lastname || ''}`.trim() || coworker.username;
    const available = {
        name: fullName,
        firstname: coworker.firstname || coworker.username,
        lastname: coworker.lastname || '',
        username: coworker.username || ''
    };
    const variables = {};
    if (Array.isArray(cfg.variables)) {
        for (const key of cfg.variables) {
            if (available[key] !== undefined) {
                variables[key] = String(available[key]);
            }
        }
    }
    return sendPatternSms({
        recipient: coworker.phone,
        patternSlug: cfg.slug,
        variables
    });
}

module.exports = {
    normalizeIranMobile,
    maskMobile,
    sendPatternSms,
    sendOtpSms,
    sendCoworkerApprovedSms
};
