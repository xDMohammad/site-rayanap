/**
 * ═══════════════════════════════════════════════════════════════════════
 *  تنظیمات پنل پیامک پنلچی (Panelchi SMS API Configuration)
 *  مستندات رسمی: https://docs.panelchi.com/
 * ═══════════════════════════════════════════════════════════════════════
 *
 * راهنمای سریع راه‌اندازی:
 * 1. کلید API خود را از https://panelchi.com/api-keys دریافت کرده و در `apiKey` قرار دهید
 *    (یا در فایل .env متغیر PANELCHI_API_KEY را تنظیم کنید).
 * 2. در پنلچی دو پترن (الگو) بسازید و پس از تایید، اسلاگ (slug) آن‌ها را پایین وارد کنید:
 *    - پترن ۱ (کد تایید OTP): مثلاً متن «کد تایید شما در رایاناپ: {code}» -> اسلاگ را در patterns.otp.slug بگذارید.
 *    - پترن ۲ (تایید حساب همکار): مثلاً متن «{name} عزیز، حساب همکاری شما در رایاناپ تایید شد.» -> اسلاگ را در patterns.coworkerApproved.slug بگذارید.
 * 3. اگر در پترن تایید همکار از متغیری استفاده نکرده‌اید (متن ساده بدون متغیر)، `variables` را خالی `[]` بگذارید.
 */

module.exports = {
    // آدرس رسمی ارسال پیامک پترن پنلچی (طبق OpenAPI رسمی)
    apiUrl: process.env.PANELCHI_API_URL || 'https://api.panelchi.com/sms/pattern',

    // کلید API پنلچی (Bearer Token) — اینجا وارد کنید یا در .env بگذارید
    apiKey: process.env.PANELCHI_API_KEY || '1382|gLwk6EHtcSKc9gFNFuwskSBj8fqNIwP4lx2SitLxa768b77d',

    // سرشماره ارسال پترن (طبق مستندات پنلچی مقدار 10001 باشد)
    sourceNumber: process.env.PANELCHI_SOURCE_NUMBER || '10001',

    // حالت تست محلی: اگر apiKey خالی باشد، کد OTP به جای ارسال واقعی در ترمینال سرور چاپ می‌شود
    // پس از قرار دادن apiKey واقعی، ارسال واقعی به پنلچی انجام می‌شود.
    allowDevFallbackWhenNoKey: process.env.NODE_ENV !== 'production',

    // تنظیمات زمان‌بندی کد تایید (OTP)
    otp: {
        length: 6,                 // تعداد ارقام کد تایید
        expiresInSeconds: 120,     // مدت اعتبار کد (۲ دقیقه)
        resendCooldownSeconds: 60, // فاصله مجاز برای ارسال مجدد (۶۰ ثانیه)
        maxAttempts: 5             // حداکثر تلاش اشتباه برای هر کد
    },

    // تنظیمات پترن‌ها (الگوهای پیامکی پنلچی)
    patterns: {
        // ۱) پترن ارسال کد تایید ثبت‌نام (کاربران و همکاران)
        otp: {
            slug: process.env.PANELCHI_OTP_PATTERN || 'otp-code',
            // نام متغیر کد داخل متن پترن پنلچی (مطابق %otp%)
            codeVariable: process.env.PANELCHI_OTP_VAR || 'otp'
        },

        // ۲) پترن پیامک اطلاع‌رسانی پس از تایید حساب همکار توسط ادمین
        coworkerApproved: {
            enabled: true,
            slug: process.env.PANELCHI_COWORKER_APPROVED_PATTERN || 'coworker-approved',
            // متغیرهایی که باید به پترن پنلچی ارسال شوند.
            // مقادیر پشتیبانی‌شده: 'name' (نام و نام خانوادگی)، 'firstname' (نام)، 'username' (نام کاربری)
            // اگر پترن شما هیچ متغیری ندارد، این آرایه را خالی [] بگذارید.
            variables: ['name']
        }
    }
};
