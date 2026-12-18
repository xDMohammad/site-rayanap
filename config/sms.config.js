module.exports = {
    apiUrl: process.env.PANELCHI_API_URL || 'https://api.panelchi.com/sms/pattern',
    apiKey: process.env.PANELCHI_API_KEY || '',
    sourceNumber: process.env.PANELCHI_SOURCE_NUMBER || '10001',
    allowDevFallbackWhenNoKey: process.env.NODE_ENV !== 'production',
    otp: {
        length: 6,
        expiresInSeconds: 120,
        resendCooldownSeconds: 60,
        maxAttempts: 5
    },
    patterns: {
        otp: {
            slug: process.env.PANELCHI_OTP_PATTERN || 'otp-code',
            codeVariable: process.env.PANELCHI_OTP_VAR || 'otp'
        },
        coworkerApproved: {
            enabled: true,
            slug: process.env.PANELCHI_COWORKER_APPROVED_PATTERN || 'coworker-approved',
            variables: ['name']
        }
    }
};
