/**
 * Reusable Animated Glassmorphism OTP Verification Stage Controller
 * Used seamlessly in register.html (users), register-co-worker.html (co-workers), and verify_otp.html.
 */
(function () {
    const RING_CIRCUMFERENCE = 2 * Math.PI * 10; // r=10 -> ~62.83

    function toLatinDigits(str) {
        return String(str || '')
            .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
            .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
            .replace(/\D/g, '');
    }

    function fmtClock(sec) {
        const s = Math.max(0, Math.floor(sec));
        const m = String(Math.floor(s / 60)).padStart(2, '0');
        const r = String(s % 60).padStart(2, '0');
        return `${m}:${r}`;
    }

    window.mountOtpStage = function ({
        mountEl,
        otpToken,
        maskedPhone,
        expiresInSeconds = 120,
        resendCooldownSeconds = 60,
        devMode = false,
        theme = 'user', // 'user' | 'coworker'
        onBack = null
    }) {
        if (!mountEl) return;

        const isCoworker = theme === 'coworker';
        let timerInterval = null;
        let remainingExpiry = Number(expiresInSeconds) || 120;
        let totalExpiry = remainingExpiry;
        let remainingCooldown = Number(resendCooldownSeconds) || 60;
        let isSubmitting = false;

        mountEl.innerHTML = `
            <div class="otp-stage-card ${isCoworker ? 'coworker-theme' : ''}">
                <div id="otp-active-view">
                    <div class="otp-emblem-wrap" aria-hidden="true">
                        <span class="otp-sonar-ring"></span>
                        <span class="otp-sonar-ring delay"></span>
                        <div class="otp-emblem-core">
                            <i class="fas fa-comment-sms"></i>
                        </div>
                    </div>

                    <h2 class="otp-stage-title">تایید شماره موبایل</h2>
                    <p class="otp-stage-subtitle">
                        کد تایید ۶ رقمی برای شماره زیر پیامک شد:<br>
                        <span class="otp-phone-pill"><i class="fas fa-mobile-screen"></i> ${window.escapeHtml(maskedPhone || '')}</span>
                    </p>

                    ${devMode ? `<div class="otp-dev-notice"><i class="fas fa-terminal"></i> حالت تست فعال است (کلید API پنلچی در config/sms.config.js تنظیم نشده) — کد تایید در کنسول سرور چاپ شده است.</div>` : ''}

                    <div id="otp-stage-alert" class="form-alert" role="alert"></div>

                    <form id="otp-stage-form" novalidate>
                        <div class="otp-digits-row" id="otp-digits-row">
                            ${[0, 1, 2, 3, 4, 5].map((i) => `
                                <input type="text"
                                    inputmode="numeric"
                                    maxlength="1"
                                    class="otp-digit-box"
                                    data-otp-idx="${i}"
                                    aria-label="رقم ${i + 1} کد تایید"
                                    ${i === 0 ? 'autocomplete="one-time-code"' : 'autocomplete="off"'}>
                            `).join('')}
                        </div>

                        <div class="otp-timer-bar">
                            <div class="otp-ring-wrap" title="زمان اعتبار کد">
                                <svg class="otp-ring-svg" viewBox="0 0 24 24" aria-hidden="true">
                                    <circle class="otp-ring-track" cx="12" cy="12" r="10"></circle>
                                    <circle class="otp-ring-progress" id="otp-ring-progress" cx="12" cy="12" r="10"
                                        stroke-dasharray="${RING_CIRCUMFERENCE.toFixed(2)}"
                                        stroke-dashoffset="0"></circle>
                                </svg>
                                <span id="otp-expiry-clock">${fmtClock(remainingExpiry)}</span>
                            </div>

                            <button type="button" class="otp-resend-btn" id="otp-resend-btn" disabled>
                                <i class="fas fa-rotate-right"></i>
                                <span id="otp-resend-label">ارسال مجدد (${remainingCooldown}s)</span>
                            </button>
                        </div>

                        <button type="submit" class="otp-verify-btn" id="otp-verify-btn">
                            <i class="fas fa-shield-check fas fa-check-circle"></i>
                            <span>تایید کد و تکمیل ثبت‌نام</span>
                        </button>
                    </form>

                    ${onBack ? '<button type="button" class="otp-back-link" id="otp-back-btn"><i class="fas fa-arrow-right"></i> ویرایش شماره یا بازگشت به فرم</button>' : ''}
                </div>

                <div id="otp-success-view" class="otp-success-view hidden"></div>
            </div>
        `;

        const digitsRow = mountEl.querySelector('#otp-digits-row');
        const inputs = Array.from(mountEl.querySelectorAll('.otp-digit-box'));
        const alertEl = mountEl.querySelector('#otp-stage-alert');
        const ringEl = mountEl.querySelector('#otp-ring-progress');
        const clockEl = mountEl.querySelector('#otp-expiry-clock');
        const resendBtn = mountEl.querySelector('#otp-resend-btn');
        const resendLabel = mountEl.querySelector('#otp-resend-label');
        const verifyBtn = mountEl.querySelector('#otp-verify-btn');
        const activeView = mountEl.querySelector('#otp-active-view');
        const successView = mountEl.querySelector('#otp-success-view');

        function setAlert(msg, type) {
            if (!msg) {
                alertEl.className = 'form-alert';
                alertEl.textContent = '';
                return;
            }
            alertEl.textContent = msg;
            alertEl.className = 'form-alert ' + type;
        }

        function getCode() {
            return inputs.map((el) => toLatinDigits(el.value)).join('');
        }

        function triggerShake() {
            digitsRow.classList.remove('is-error-shake');
            void digitsRow.offsetWidth;
            digitsRow.classList.add('is-error-shake');
        }

        function updateTimerUi() {
            clockEl.textContent = remainingExpiry > 0 ? fmtClock(remainingExpiry) : 'منقضی شد';
            const ratio = totalExpiry > 0 ? Math.max(0, remainingExpiry / totalExpiry) : 0;
            ringEl.style.strokeDashoffset = (RING_CIRCUMFERENCE * (1 - ratio)).toFixed(2);

            if (remainingCooldown > 0) {
                resendBtn.disabled = true;
                resendLabel.textContent = `ارسال مجدد (${remainingCooldown} ثانیه)`;
            } else {
                resendBtn.disabled = false;
                resendLabel.textContent = 'ارسال مجدد کد';
            }
        }

        function startTimers() {
            clearInterval(timerInterval);
            updateTimerUi();
            timerInterval = setInterval(() => {
                if (remainingExpiry > 0) remainingExpiry--;
                if (remainingCooldown > 0) remainingCooldown--;
                updateTimerUi();
                if (remainingExpiry === 0 && remainingCooldown === 0) {
                    clearInterval(timerInterval);
                }
            }, 1000);
        }

        startTimers();

        // Focus first digit smoothly
        setTimeout(() => inputs[0]?.focus(), 140);

        // Digit input navigation, Persian digit conversion & full paste wave
        inputs.forEach((input, idx) => {
            input.addEventListener('input', (e) => {
                const digits = toLatinDigits(e.target.value);
                if (!digits) {
                    input.value = '';
                    input.classList.remove('is-filled');
                    return;
                }
                if (digits.length > 1) {
                    // Multi-digit paste or autofill
                    digits.slice(0, 6).split('').forEach((d, offset) => {
                        const target = inputs[idx + offset] || inputs[offset];
                        if (target) {
                            setTimeout(() => {
                                target.value = d;
                                target.classList.add('is-filled');
                            }, offset * 30);
                        }
                    });
                    const lastIdx = Math.min(5, idx + digits.length - 1);
                    setTimeout(() => {
                        inputs[lastIdx]?.focus();
                        if (getCode().length === 6) submitOtp();
                    }, digits.length * 32 + 40);
                    return;
                }

                input.value = digits;
                input.classList.add('is-filled');
                setAlert('');
                if (idx < inputs.length - 1) {
                    inputs[idx + 1].focus();
                } else if (getCode().length === 6) {
                    submitOtp();
                }
            });

            input.addEventListener('keydown', (e) => {
                if (e.key === 'Backspace' && !input.value && idx > 0) {
                    inputs[idx - 1].value = '';
                    inputs[idx - 1].classList.remove('is-filled');
                    inputs[idx - 1].focus();
                } else if (e.key === 'ArrowLeft' && idx > 0) {
                    inputs[idx - 1].focus();
                } else if (e.key === 'ArrowRight' && idx < inputs.length - 1) {
                    inputs[idx + 1].focus();
                }
            });

            input.addEventListener('paste', (e) => {
                const pasted = toLatinDigits((e.clipboardData || window.clipboardData).getData('text'));
                if (!pasted) return;
                e.preventDefault();
                pasted.slice(0, 6).split('').forEach((d, i) => {
                    setTimeout(() => {
                        inputs[i].value = d;
                        inputs[i].classList.add('is-filled');
                    }, i * 32);
                });
                setTimeout(() => {
                    inputs[Math.min(5, pasted.length - 1)]?.focus();
                    if (pasted.length >= 6) submitOtp();
                }, 220);
            });
        });

        // Submit OTP Verification
        async function submitOtp() {
            if (isSubmitting) return;
            const code = getCode();
            if (code.length !== 6) {
                setAlert('لطفاً هر ۶ رقم کد پیامکی را وارد کنید.', 'error');
                triggerShake();
                return;
            }

            isSubmitting = true;
            setAlert('');
            verifyBtn.disabled = true;
            verifyBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> در حال بررسی کد...';

            try {
                const res = await fetch('/api/otp/verify', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ otpToken, code })
                });
                const data = await res.json();

                if (res.ok && data.success) {
                    clearInterval(timerInterval);
                    activeView.classList.add('hidden');
                    successView.classList.remove('hidden');

                    const isCW = data.accountType === 'coworker';
                    successView.innerHTML = `
                        <div class="otp-check-circle">
                            <svg class="otp-check-svg" viewBox="0 0 52 52" aria-hidden="true">
                                <path class="otp-check-path" d="M14 27 L22 35 L38 17"></path>
                            </svg>
                        </div>
                        <h2 class="otp-stage-title" style="color:#047857">${isCW ? 'درخواست همکاری ثبت شد!' : 'ثبت‌نام با موفقیت تکمیل شد!'}</h2>
                        <p class="otp-stage-subtitle" style="margin-bottom:22px">${window.escapeHtml(data.message)}</p>
                        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
                            <a href="${isCW ? '/login-co-worker.html' : '/login.html'}" class="cta-button">
                                <i class="fas fa-right-to-bracket"></i> ${isCW ? 'صفحه ورود همکاران' : 'ورود به حساب کاربری'}
                            </a>
                            <a href="/" class="btn-secondary">بازگشت به خانه</a>
                        </div>
                    `;
                    if (typeof window.showNotification === 'function') {
                        window.showNotification(data.message, 'success', 4500);
                    }
                    if (!isCW) {
                        setTimeout(() => { window.location.href = '/login.html'; }, 2400);
                    }
                } else {
                    setAlert(data.error || 'کد تایید اشتباه است.', 'error');
                    triggerShake();
                    inputs.forEach((el) => {
                        el.value = '';
                        el.classList.remove('is-filled');
                    });
                    inputs[0]?.focus();
                }
            } catch {
                setAlert('خطا در ارتباط با سرور. لطفاً مجدداً تلاش کنید.', 'error');
            } finally {
                isSubmitting = false;
                verifyBtn.disabled = false;
                verifyBtn.innerHTML = '<i class="fas fa-check-circle"></i> <span>تایید کد و تکمیل ثبت‌نام</span>';
            }
        }

        mountEl.querySelector('#otp-stage-form').addEventListener('submit', (e) => {
            e.preventDefault();
            submitOtp();
        });

        // Resend Handler
        resendBtn.addEventListener('click', async () => {
            if (resendBtn.disabled) return;
            resendBtn.disabled = true;
            resendLabel.textContent = 'در حال ارسال...';
            setAlert('');
            try {
                const res = await fetch('/api/otp/resend', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ otpToken })
                });
                const data = await res.json();
                if (res.ok && data.success) {
                    remainingExpiry = Number(data.expiresInSeconds) || 120;
                    totalExpiry = remainingExpiry;
                    remainingCooldown = Number(data.resendCooldownSeconds) || 60;
                    startTimers();
                    setAlert('کد تایید جدید ارسال شد.', 'success');
                    inputs.forEach((el) => { el.value = ''; el.classList.remove('is-filled'); });
                    inputs[0]?.focus();
                } else {
                    if (data.retryAfterSeconds) remainingCooldown = data.retryAfterSeconds;
                    setAlert(data.error || 'ارسال مجدد ناموفق بود.', 'error');
                    updateTimerUi();
                }
            } catch {
                setAlert('خطا در ارسال مجدد کد.', 'error');
                updateTimerUi();
            }
        });

        mountEl.querySelector('#otp-back-btn')?.addEventListener('click', () => {
            clearInterval(timerInterval);
            if (typeof onBack === 'function') onBack();
        });
    };
})();
