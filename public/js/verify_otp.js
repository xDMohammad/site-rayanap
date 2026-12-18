document.addEventListener('DOMContentLoaded', function() {
    const otpForm = document.getElementById('otp-form');
    const otpInput = document.getElementById('otp');
    const msgDiv = document.getElementById('otp-msg');
    const resendBtn = document.getElementById('resend-btn');
    let phone = localStorage.getItem('pending_phone');
    if (!phone) {
        window.location.href = 'register.html';
        return;
    }

    otpForm.addEventListener('submit', async function(e) {
        e.preventDefault();
        msgDiv.textContent = '';
        msgDiv.className = 'msg';
        const otp = otpInput.value.trim();
        if (!otp || otp.length !== 6) {
            msgDiv.textContent = 'کد باید ۶ رقمی باشد.';
            msgDiv.classList.add('error');
            return;
        }
        try {
            const res = await fetch('/api/verify-otp-register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ phone, otp })
            });
            const data = await res.json();
            if (data.success) {
                msgDiv.textContent = 'ثبت نام با موفقیت انجام شد!';
                msgDiv.classList.add('success');
                localStorage.removeItem('pending_phone');
                setTimeout(() => {
                    window.location.href = 'login.html';
                }, 1500);
            } else {
                msgDiv.textContent = data.error || 'کد اشتباه است.';
                msgDiv.classList.add('error');
            }
        } catch (err) {
            msgDiv.textContent = 'خطا در ارتباط با سرور.';
            msgDiv.classList.add('error');
        }
    });

    resendBtn.addEventListener('click', async function() {
        msgDiv.textContent = '';
        msgDiv.className = 'msg';
        resendBtn.disabled = true;
        resendBtn.textContent = 'در حال ارسال...';
        try {
            // فرض: اطلاعات ثبت‌نام در localStorage ذخیره شده (در مرحله قبل)
            const regData = JSON.parse(localStorage.getItem('pending_reg_data'));
            if (!regData) throw new Error('اطلاعات ثبت‌نام یافت نشد.');
            const res = await fetch('/api/request-otp-register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(regData)
            });
            const data = await res.json();
            if (data.success) {
                msgDiv.textContent = 'کد جدید ارسال شد.';
                msgDiv.classList.add('success');
            } else {
                msgDiv.textContent = data.error || 'ارسال مجدد ناموفق بود.';
                msgDiv.classList.add('error');
            }
        } catch (err) {
            msgDiv.textContent = 'خطا در ارسال مجدد.';
            msgDiv.classList.add('error');
        }
        setTimeout(() => {
            resendBtn.disabled = false;
            resendBtn.textContent = 'ارسال مجدد کد';
        }, 30000); // 30 ثانیه تا فعال شدن مجدد
    });
}); 