document.addEventListener('DOMContentLoaded', function() {
    const form = document.getElementById('register-co-worker-form');
    const msgDiv = document.getElementById('register-msg');
    form.addEventListener('submit', async function(e) {
        e.preventDefault();
        msgDiv.textContent = '';
        msgDiv.className = '';
        const formData = new FormData(form);
        const data = {
            username: formData.get('username'),
            firstname: formData.get('firstname'),
            lastname: formData.get('lastname'),
            email: formData.get('email'),
            phone: formData.get('phone'),
            password: formData.get('password'),
            isCoWorker: true,
            company_address: formData.get('company_address')
        };
        try {
            const res = await fetch('/api/request-otp-register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });
            const result = await res.json();
            if (result.success) {
                localStorage.setItem('pending_phone', data.phone);
                localStorage.setItem('pending_reg_data', JSON.stringify(data));
                window.location.href = 'verify_otp.html';
            } else {
                msgDiv.textContent = result.error || 'خطا در ثبت‌نام.';
                msgDiv.className = 'error';
            }
        } catch (err) {
            msgDiv.textContent = 'خطا در ارتباط با سرور.';
            msgDiv.className = 'error';
        }
    });
}); 