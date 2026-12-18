document.addEventListener('DOMContentLoaded', function() {
    // If user is already logged in (simulate with localStorage user), redirect
    if (localStorage.getItem('rememberMe') === 'true' && localStorage.getItem('user')) {
        // In a real app, validate token/session here
        window.location.href = 'rayanapp.html';
        return;
    }
    // Pre-check the remember me box if previously set
    const rememberMeBox = document.getElementById('remember-me');
    if (rememberMeBox && localStorage.getItem('rememberMe') === 'true') {
        rememberMeBox.checked = true;
    }
    const loginForm = document.getElementById('login-form');
    if (loginForm) {
        loginForm.addEventListener('submit', function(e) {
            e.preventDefault();
            // Simulate login check (replace with real logic)
            const username = document.getElementById('username').value;
            const password = document.getElementById('password').value;
            if (username && password) { // Simulate success
                const rememberMe = rememberMeBox && rememberMeBox.checked;
                if (rememberMe) {
                    localStorage.setItem('rememberMe', 'true');
                    localStorage.setItem('user', JSON.stringify({ username }));
                } else {
                    localStorage.removeItem('rememberMe');
                    localStorage.removeItem('user');
                }
                window.location.href = 'rayanapp.html';
            } else {
                // Show error (optional)
                alert('نام کاربری و رمز عبور را وارد کنید.');
            }
        });
    }
});

// On logout (if you have a logout button or function), clear rememberMe and user from localStorage
window.logout = function() {
    localStorage.removeItem('rememberMe');
    localStorage.removeItem('user');
    // ... existing logout logic ...
} 