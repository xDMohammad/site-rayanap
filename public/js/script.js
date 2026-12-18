// Designer Protection - Preserved
(function () {
    const designerCredit = 'محمد علی یوسفیان نربین';
    const designerHash = 'yusefian_narbin_2024';

    function checkDesignerCredit() {
        const footers = document.querySelectorAll('footer, .site-footer');
        if (!footers.length) return true;
        let creditFound = false;
        footers.forEach((footer) => {
            if (footer.textContent.includes(designerCredit)) {
                creditFound = true;
            }
        });

        if (!creditFound) {
            document.body.innerHTML = `
                <div style="position:fixed;inset:0;background:#0f172a;color:#ff5a00;display:flex;flex-direction:column;justify-content:center;align-items:center;font-family:Vazirmatn,sans-serif;z-index:999999;text-align:center;padding:24px;">
                    <h1 style="font-size:2rem;margin-bottom:1rem;">دسترسی غیرمجاز</h1>
                    <p style="font-size:1.15rem;margin-bottom:0.8rem;color:#fff;">اعتبار طراح حذف شده است!</p>
                    <p style="color:#cbd5e1;">این سایت توسط محمد علی یوسفیان نربین طراحی شده است.</p>
                </div>
            `;
            return false;
        }
        return true;
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', checkDesignerCredit);
    } else {
        checkDesignerCredit();
    }
    setInterval(checkDesignerCredit, 8000);
    localStorage.setItem('designer_info', JSON.stringify({
        name: designerCredit,
        hash: designerHash,
        timestamp: Date.now()
    }));
})();

// --- Unified Auth Token & User ID Helpers ---
function getActiveToken() {
    return localStorage.getItem('rayan_app_token') || localStorage.getItem('rayan_mehr_token') || null;
}

function getRayanAppUserId() {
    const token = getActiveToken();
    if (!token) return null;
    try {
        const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
        const payload = JSON.parse(atob(base64));
        return payload.userId || payload.id || payload.sub || payload.username || null;
    } catch {
        return null;
    }
}

// --- Glass Toast Notification System ---
class NotificationSystem {
    constructor() {
        this.container = null;
        this.notifications = [];
    }

    ensureContainer() {
        if (this.container && document.body.contains(this.container)) return this.container;
        let c = document.querySelector('.notification-container');
        if (!c) {
            c = document.createElement('div');
            c.className = 'notification-container';
            document.body.appendChild(c);
        }
        this.container = c;
        return c;
    }

    show(message, type = 'info', duration = 3800, icon = null) {
        const container = this.ensureContainer();
        const el = document.createElement('div');
        el.className = `notification ${type}`;
        const iconClass = icon || this.getDefaultIcon(type);
        const safeMsg = typeof window.escapeHtml === 'function' ? window.escapeHtml(message) : message;

        el.innerHTML = `
            <div class="notification-content">
                <div class="notification-icon"><i class="${iconClass}"></i></div>
                <div class="notification-text">${safeMsg}</div>
                <button class="notification-close" type="button" aria-label="بستن"><i class="fas fa-times"></i></button>
            </div>
        `;
        el.querySelector('.notification-close')?.addEventListener('click', () => this.remove(el));
        container.appendChild(el);
        this.notifications.push(el);

        requestAnimationFrame(() => el.classList.add('show'));
        setTimeout(() => this.remove(el), duration);
        return el;
    }

    getDefaultIcon(type) {
        const icons = {
            success: 'fas fa-check-circle',
            error: 'fas fa-exclamation-circle',
            warning: 'fas fa-exclamation-triangle',
            info: 'fas fa-info-circle',
            'cart-added': 'fas fa-shopping-bag',
            'wishlist-added': 'fas fa-heart',
            'wishlist-removed': 'fas fa-heart-crack',
            'login-success': 'fas fa-user-check'
        };
        return icons[type] || icons.info;
    }

    remove(el) {
        if (!el) return;
        el.classList.add('hide');
        setTimeout(() => {
            el.remove();
            const idx = this.notifications.indexOf(el);
            if (idx > -1) this.notifications.splice(idx, 1);
        }, 280);
    }
}

const notificationSystem = new NotificationSystem();

function showNotification(message, type = 'info', duration = 3800) {
    return notificationSystem.show(message, type, duration);
}

function showCartNotification(action = 'added') {
    const messages = {
        added: 'محصول به سبد خرید اضافه شد!',
        removed: 'محصول از سبد خرید حذف شد.',
        updated: 'تعداد محصول در سبد خرید بروزرسانی شد.',
        cleared: 'سبد خرید پاک شد.'
    };
    return showNotification(messages[action] || messages.added, 'success', 2800);
}

function showWishlistNotification(action = 'added') {
    const messages = {
        added: 'محصول به علاقه‌مندی‌ها اضافه شد!',
        removed: 'محصول از علاقه‌مندی‌ها حذف شد.',
        'login-required': 'برای افزودن به علاقه‌مندی‌ها ابتدا وارد حساب شوید.'
    };
    const type = action === 'login-required' ? 'error' : (action === 'removed' ? 'info' : 'success');
    return showNotification(messages[action] || messages.added, type, 3000);
}

window.showNotification = showNotification;
window.showCartNotification = showCartNotification;
window.showWishlistNotification = showWishlistNotification;

// --- Wishlist Functions ---
function getWishlist() {
    const userId = getRayanAppUserId();
    if (!userId) return [];
    try {
        return JSON.parse(localStorage.getItem(`wishlist_${userId}`) || '[]');
    } catch {
        return [];
    }
}

function setWishlist(wishlist) {
    const userId = getRayanAppUserId();
    if (!userId) {
        showWishlistNotification('login-required');
        return;
    }
    localStorage.setItem(`wishlist_${userId}`, JSON.stringify(wishlist));
    updateWishlistCount();
}

function isInWishlist(productId) {
    return getWishlist().some((item) => String(item.id) === String(productId));
}

function addToWishlist(product) {
    const userId = getRayanAppUserId();
    if (!userId) {
        showWishlistNotification('login-required');
        return;
    }
    const wishlist = getWishlist();
    if (wishlist.some((item) => String(item.id) === String(product.id))) {
        showNotification('این محصول قبلاً در علاقه‌مندی‌ها وجود دارد.', 'info');
        return;
    }
    wishlist.push({
        id: product.id,
        name: product.name,
        price: product.price,
        image_path: product.image_path,
        category: product.category
    });
    setWishlist(wishlist);
    showWishlistNotification('added');
}

function removeFromWishlist(productId) {
    const userId = getRayanAppUserId();
    if (!userId) return;
    const next = getWishlist().filter((item) => String(item.id) !== String(productId));
    setWishlist(next);
    showWishlistNotification('removed');
}

function updateWishlistCount() {
    const count = getWishlist().length;
    document.querySelectorAll('.wishlist-count-display').forEach((el) => {
        el.textContent = count;
        el.hidden = count === 0;
        el.style.display = count > 0 ? 'flex' : 'none';
    });
}

function updateWishlistButtons() {
    document.querySelectorAll('.wishlist-btn[data-wish-id]').forEach((btn) => {
        const id = btn.getAttribute('data-wish-id');
        btn.classList.toggle('active', isInWishlist(id));
    });
}

function toggleWishlist(productId, productName, productPrice, productImage, productCategory) {
    if (!getActiveToken()) {
        showWishlistNotification('login-required');
        return;
    }
    if (isInWishlist(productId)) {
        removeFromWishlist(productId);
    } else {
        addToWishlist({
            id: productId,
            name: productName,
            price: productPrice,
            image_path: productImage,
            category: productCategory
        });
    }
    updateWishlistCount();
    updateWishlistButtons();
}

window.getWishlist = getWishlist;
window.setWishlist = setWishlist;
window.isInWishlist = isInWishlist;
window.addToWishlist = addToWishlist;
window.removeFromWishlist = removeFromWishlist;
window.toggleWishlist = toggleWishlist;
window.updateWishlistCount = updateWishlistCount;
window.updateWishlistButtons = updateWishlistButtons;

// --- Unified Cart Functions (Cookie-backed per user) ---
function getCart() {
    const userId = getRayanAppUserId();
    if (!userId) return [];
    const safeKey = 'cart_' + String(userId).replace(/[^\w]/g, '');
    const match = document.cookie.match(new RegExp('(?:^|; )' + safeKey + '=([^;]*)'));
    if (!match) return [];
    try {
        return JSON.parse(decodeURIComponent(match[1]));
    } catch {
        return [];
    }
}

function setCart(cart) {
    const userId = getRayanAppUserId();
    if (!userId) return;
    const safeKey = 'cart_' + String(userId).replace(/[^\w]/g, '');
    document.cookie = safeKey + '=' + encodeURIComponent(JSON.stringify(cart)) + ';path=/;max-age=2592000;SameSite=Lax';
    updateCartCount();
}

function addToCart(product, qty = 1) {
    const userId = getRayanAppUserId();
    if (!userId) {
        showNotification('برای افزودن به سبد خرید ابتدا وارد حساب کاربری شوید.', 'error');
        setTimeout(() => { window.location.href = '/login.html'; }, 1100);
        return false;
    }
    const cart = getCart();
    const existing = cart.find((item) => String(item.id) === String(product.id));
    if (existing) {
        existing.quantity += Number(qty) || 1;
    } else {
        cart.push({
            id: product.id,
            name: product.name,
            price: Number(product.price) || 0,
            image_path: product.image_path,
            description: product.description || '',
            quantity: Number(qty) || 1
        });
    }
    setCart(cart);
    showCartNotification('added');
    return true;
}

function updateCartCount() {
    const count = getCart().reduce((sum, item) => sum + (Number(item.quantity) || 1), 0);
    document.querySelectorAll('.cart-widget .item-count').forEach((span) => {
        span.textContent = count;
        span.hidden = count === 0;
        span.style.display = count > 0 ? 'flex' : 'none';
    });
}

window.getCart = getCart;
window.setCart = setCart;
window.addToCart = addToCart;
window.updateCartCount = updateCartCount;
window.getRayanAppUserId = getRayanAppUserId;

// --- Unified Auth Status Check ---
window.currentUser = null;
window.checkAuthStatus = async function () {
    const token = getActiveToken();
    const userMenus = document.querySelectorAll('.user-dropdown-menu');
    const userTextContent = document.querySelector('.user-text-content');

    const renderGuestMenus = () => {
        const guestHtml = `
            <a href="/login.html" class="user-dropdown-link"><i class="fas fa-right-to-bracket"></i> ورود کاربران</a>
            <a href="/register.html" class="user-dropdown-link"><i class="fas fa-user-plus"></i> ثبت‌نام کاربران</a>
            <hr style="border:0;border-top:1px solid var(--border);margin:6px 0">
            <a href="/login-co-worker.html" class="user-dropdown-link"><i class="fas fa-briefcase"></i> ورود همکاران / ادمین</a>
            <a href="/register-co-worker.html" class="user-dropdown-link"><i class="fas fa-building"></i> ثبت‌نام همکاران</a>
        `;
        userMenus.forEach((m) => { m.innerHTML = guestHtml; });
        if (userTextContent) {
            userTextContent.style.display = 'flex';
            userTextContent.innerHTML = '<span>ورود</span><small>ثبت‌نام</small>';
        }
        window.currentUser = null;
        updateWishlistCount();
        updateCartCount();
    };

    if (!token) {
        renderGuestMenus();
        return null;
    }

    try {
        const res = await fetch('/api/me', {
            headers: { Authorization: 'Bearer ' + token }
        });
        if (!res.ok) {
            localStorage.removeItem('rayan_app_token');
            localStorage.removeItem('rayan_mehr_token');
            renderGuestMenus();
            return null;
        }
        const data = await res.json();
        const user = data.user;
        window.currentUser = user;

        const roleLabel = user.isAdmin
            ? '<span class="user-role-badge admin"><i class="fas fa-crown"></i> مدیر سیستم</span>'
            : (user.isCoWorker && user.verified
                ? '<span class="user-role-badge coworker"><i class="fas fa-badge-check fas fa-check-circle"></i> همکار تاییدشده</span>'
                : '<span class="user-role-badge"><i class="fas fa-user"></i> کاربر فروشگاه</span>');

        const displayName = window.escapeHtml(user.firstname || user.username);
        const loggedHtml = `
            <div class="user-dropdown-header">
                <strong>سلام ${displayName}!</strong>
                ${roleLabel}
            </div>
            ${user.isAdmin ? '<a href="/admin-dashboard.html" class="user-dropdown-link"><i class="fas fa-gauge-high" style="color:var(--primary)"></i> داشبورد مدیریت</a>' : ''}
            ${(user.isCoWorker && user.verified) || user.isAdmin ? '<a href="/services.html" class="user-dropdown-link"><i class="fas fa-handshake" style="color:var(--accent-blue)"></i> خدمات ویژه همکاران</a>' : ''}
            <a href="/dashboard.html" class="user-dropdown-link"><i class="fas fa-id-card"></i> پنل کاربری</a>
            <a href="/wishlist.html" class="user-dropdown-link"><i class="fas fa-heart"></i> علاقه‌مندی‌ها</a>
            <a href="/cart.html" class="user-dropdown-link"><i class="fas fa-shopping-bag"></i> سبد خرید</a>
            <hr style="border:0;border-top:1px solid var(--border);margin:6px 0">
            <a href="#" class="user-dropdown-link js-logout-btn" style="color:var(--danger)"><i class="fas fa-right-from-bracket"></i> خروج از حساب</a>
        `;

        userMenus.forEach((m) => { m.innerHTML = loggedHtml; });
        if (userTextContent) {
            userTextContent.style.display = 'flex';
            userTextContent.innerHTML = `<span>${displayName}</span><small>${user.isAdmin ? 'ادمین' : (user.isCoWorker ? 'همکار' : 'حساب من')}</small>`;
        }

        document.querySelectorAll('.js-logout-btn').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                window.logout();
            });
        });

        updateWishlistCount();
        updateCartCount();
        return user;
    } catch {
        renderGuestMenus();
        return null;
    }
};

window.logout = function () {
    localStorage.removeItem('rayan_app_token');
    localStorage.removeItem('rayan_mehr_token');
    localStorage.removeItem('rememberMe');
    localStorage.removeItem('user');
    localStorage.removeItem('isAdmin');
    window.location.href = '/';
};

// --- Reusable Hard CAPTCHA Widget Controller ---
window.initCaptchaWidget = function (containerEl) {
    if (!containerEl) return null;
    containerEl.innerHTML = `
        <div class="captcha-widget">
            <div class="captcha-header">
                <span><i class="fas fa-shield-halved"></i> کد امنیتی (ضد ربات)</span>
                <small style="color:var(--text-light)">ترکیب حروف انگلیسی و عدد</small>
            </div>
            <div class="captcha-visual-row">
                <div class="captcha-img-frame">
                    <img class="js-captcha-img" alt="کد امنیتی کپچا" width="236" height="76">
                </div>
                <button type="button" class="captcha-refresh-btn js-captcha-refresh" title="دریافت کد جدید" aria-label="دریافت کد امنیتی جدید">
                    <i class="fas fa-rotate"></i>
                </button>
            </div>
            <input type="text" class="captcha-input js-captcha-input" name="captchaAnswer" placeholder="کد تصویر بالا را وارد کنید" maxlength="8" required autocomplete="off" spellcheck="false">
            <div class="captcha-hint"><i class="fas fa-lock"></i> هر کد امنیتی یک‌بارمصرف است و پس از ۳ دقیقه منقضی می‌شود.</div>
        </div>
    `;

    const imgEl = containerEl.querySelector('.js-captcha-img');
    const refreshBtn = containerEl.querySelector('.js-captcha-refresh');
    const inputEl = containerEl.querySelector('.js-captcha-input');
    let currentCaptchaId = null;

    async function load() {
        refreshBtn.classList.add('spinning');
        try {
            const res = await fetch('/api/captcha', { cache: 'no-store' });
            const data = await res.json();
            currentCaptchaId = data.captchaId;
            imgEl.src = data.image;
            inputEl.value = '';
        } catch {
            showNotification('خطا در بارگذاری کد امنیتی.', 'error');
        } finally {
            setTimeout(() => refreshBtn.classList.remove('spinning'), 450);
        }
    }

    refreshBtn.addEventListener('click', load);
    load();

    return {
        refresh: load,
        getPayload: () => ({
            captchaId: currentCaptchaId,
            captchaAnswer: inputEl.value.trim()
        })
    };
};

// --- Scroll Reveal Choreography ---
function initScrollReveal() {
    const targets = document.querySelectorAll('.reveal-on-scroll');
    if (!targets.length) return;
    if (!('IntersectionObserver' in window)) {
        targets.forEach((el) => el.classList.add('is-visible'));
        return;
    }
    const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (entry.isIntersecting) {
                entry.target.classList.add('is-visible');
                observer.unobserve(entry.target);
            }
        });
    }, { threshold: 0.08, rootMargin: '0px 0px -40px 0px' });
    targets.forEach((el) => observer.observe(el));
}

// --- Global DOM Initialization ---
document.addEventListener('DOMContentLoaded', () => {
    initScrollReveal();

    // Hero Slider
    const sliderInner = document.querySelector('.advertisement-slider .slider-inner');
    if (sliderInner) {
        const sliderItems = document.querySelectorAll('.advertisement-slider .slider-item');
        const prevButton = document.querySelector('.advertisement-slider .prev-slide');
        const nextButton = document.querySelector('.advertisement-slider .next-slide');
        const dots = document.querySelectorAll('.advertisement-slider .dot');
        let currentIndex = 0;
        const totalSlides = sliderItems.length;

        function showSlide(index) {
            if (!totalSlides) return;
            currentIndex = (index + totalSlides) % totalSlides;
            sliderItems.forEach((item, i) => item.classList.toggle('active', i === currentIndex));
            dots.forEach((dot, i) => dot.classList.toggle('active', i === currentIndex));
        }

        prevButton?.addEventListener('click', () => showSlide(currentIndex - 1));
        nextButton?.addEventListener('click', () => showSlide(currentIndex + 1));
        dots.forEach((dot, idx) => dot.addEventListener('click', () => showSlide(idx)));

        let autoTimer = setInterval(() => showSlide(currentIndex + 1), 5400);
        const sliderRoot = document.querySelector('.advertisement-slider');
        sliderRoot?.addEventListener('mouseenter', () => clearInterval(autoTimer));
        sliderRoot?.addEventListener('mouseleave', () => {
            autoTimer = setInterval(() => showSlide(currentIndex + 1), 5400);
        });
    }

    // User Account Dropdown Toggle
    const userAccountWidget = document.querySelector('.user-account-widget');
    if (userAccountWidget) {
        userAccountWidget.addEventListener('click', function (event) {
            if (event.target.closest('.user-dropdown-menu a')) return;
            event.stopPropagation();
            const dropdown = this.querySelector('.user-dropdown-menu');
            if (dropdown) dropdown.classList.toggle('show');
        });
    }

    document.addEventListener('click', function (event) {
        document.querySelectorAll('.user-dropdown-menu.show').forEach((d) => {
            if (!d.closest('.user-account-widget')?.contains(event.target)) {
                d.classList.remove('show');
            }
        });
        const searchResults = document.getElementById('search-results-container');
        const searchInput = document.getElementById('product-search-input');
        if (searchResults && searchInput && !searchResults.contains(event.target) && event.target !== searchInput) {
            searchResults.hidden = true;
        }
    });

    // Live Search with Auth-aware fetch & direct product links
    const searchInput = document.getElementById('product-search-input');
    const searchResultsContainer = document.getElementById('search-results-container');
    if (searchInput && searchResultsContainer) {
        let debounceTimer;
        searchInput.addEventListener('input', (e) => {
            const query = e.target.value.trim();
            clearTimeout(debounceTimer);
            if (query.length < 2) {
                searchResultsContainer.hidden = true;
                return;
            }
            debounceTimer = setTimeout(() => {
                window.authFetch(`/api/products/search?q=${encodeURIComponent(query)}`)
                    .then((r) => r.json())
                    .then((products) => {
                        if (!Array.isArray(products) || !products.length) {
                            searchResultsContainer.innerHTML = '<div style="padding:14px;text-align:center;color:var(--text-muted);font-size:13px">نتیجه‌ای یافت نشد.</div>';
                            searchResultsContainer.hidden = false;
                            return;
                        }
                        searchResultsContainer.innerHTML = products.map((p) => {
                            const img = window.normalizeImageUrl(p.image_path);
                            const price = new Intl.NumberFormat('fa-IR').format(p.price || 0);
                            const subtitle = [p.category_name, p.subcategory_name].filter(Boolean).join(' / ');
                            return `
                                <div class="search-result-item">
                                    <a href="/product.html?id=${encodeURIComponent(p.id)}">
                                        <img src="${window.escapeHtml(img)}" alt="" width="44" height="44">
                                        <div class="search-result-meta">
                                            <span>${window.escapeHtml(p.name)}</span>
                                            ${subtitle ? `<small>${window.escapeHtml(subtitle)}</small>` : ''}
                                        </div>
                                        <span class="search-result-price">${price} تومان</span>
                                    </a>
                                </div>
                            `;
                        }).join('');
                        searchResultsContainer.hidden = false;
                    })
                    .catch(() => {
                        searchResultsContainer.hidden = true;
                    });
            }, 260);
        });
    }

    // Delegated Wishlist & Add-to-Cart clicks
    document.body.addEventListener('click', function (e) {
        const wishBtn = e.target.closest('.wishlist-btn[data-wish-id]');
        if (wishBtn) {
            e.preventDefault();
            e.stopPropagation();
            toggleWishlist(
                Number(wishBtn.getAttribute('data-wish-id')),
                wishBtn.getAttribute('data-wish-name'),
                Number(wishBtn.getAttribute('data-wish-price')),
                wishBtn.getAttribute('data-wish-image'),
                wishBtn.getAttribute('data-wish-cat')
            );
            return;
        }

        const cartBtn = e.target.closest('.add-to-cart');
        if (cartBtn && cartBtn.tagName === 'BUTTON') {
            const card = cartBtn.closest('.product-card');
            if (!card) return;
            e.preventDefault();
            e.stopPropagation();
            const ok = addToCart({
                id: card.getAttribute('data-id'),
                name: card.getAttribute('data-name'),
                price: Number(card.getAttribute('data-price')),
                image_path: card.getAttribute('data-image'),
                description: decodeURIComponent(card.getAttribute('data-description') || '')
            });
            if (ok) {
                const origHtml = cartBtn.innerHTML;
                cartBtn.innerHTML = '<i class="fas fa-check"></i> افزوده شد!';
                setTimeout(() => { cartBtn.innerHTML = origHtml; }, 1200);
            }
        }
    });

    updateCartCount();
    updateWishlistCount();
});
