(function () {
    const isSubfolder = /\/category\/[^/]*$/i.test(window.location.pathname);
    const P = isSubfolder ? '../' : '';
    const API_BASE = (window.RAYANAP_API_BASE || '').replace(/\/+$/, '');
    const FALLBACK_IMG = P + 'images/placeholder.png';

    const DEFAULT_CATEGORIES_FALLBACK = [
        {
            id: 1, name: 'کامپیوتر و قطعات', slug: 'parts', icon: 'fa-microchip', image_path: 'images/categories/parts.png', product_count: 0,
            subcategories: [
                { id: 101, name: 'پردازنده (CPU)', slug: 'cpu' },
                { id: 102, name: 'مادربرد', slug: 'motherboard' },
                { id: 103, name: 'کارت گرافیک', slug: 'gpu' },
                { id: 104, name: 'رم (RAM)', slug: 'ram' },
                { id: 105, name: 'حافظه SSD و هارد', slug: 'ssd' },
                { id: 106, name: 'پاور', slug: 'psu' }
            ]
        },
        {
            id: 2, name: 'لپ‌تاپ', slug: 'laptop', icon: 'fa-laptop', image_path: 'images/categories/laptop.png', product_count: 0,
            subcategories: [
                { id: 201, name: 'ایسوس (ASUS)', slug: 'asus' },
                { id: 202, name: 'لنوو (Lenovo)', slug: 'lenovo' },
                { id: 203, name: 'اچ‌پی (HP)', slug: 'hp' },
                { id: 204, name: 'دل (Dell)', slug: 'dell' },
                { id: 205, name: 'اپل (Apple)', slug: 'apple' }
            ]
        },
        {
            id: 3, name: 'مانیتور', slug: 'monitor', icon: 'fa-desktop', image_path: 'images/categories/monitor.png', product_count: 0,
            subcategories: [
                { id: 301, name: 'دل (Dell)', slug: 'dell' },
                { id: 302, name: 'ایسوس (ASUS)', slug: 'asus' },
                { id: 303, name: 'ال‌جی (LG)', slug: 'lg' },
                { id: 304, name: 'سامسونگ (Samsung)', slug: 'samsung' },
                { id: 305, name: 'ام‌اس‌آی (MSI)', slug: 'msi' }
            ]
        },
        {
            id: 4, name: 'کیس و سیستم اسمبل‌شده', slug: 'assembled-cases', icon: 'fa-computer', image_path: 'images/categories/case.png', product_count: 0,
            subcategories: [
                { id: 401, name: 'سیستم گیمینگ', slug: 'gaming' },
                { id: 402, name: 'سیستم رندرینگ', slug: 'rendering' },
                { id: 403, name: 'سیستم اداری', slug: 'office' },
                { id: 404, name: 'سیستم اقتصادی', slug: 'budget' }
            ]
        },
        {
            id: 5, name: 'لوازم جانبی و گیمینگ', slug: 'accessories', icon: 'fa-keyboard', image_path: 'images/categories/accessories.png', product_count: 0,
            subcategories: [
                { id: 501, name: 'کیبورد', slug: 'keyboard' },
                { id: 502, name: 'ماوس', slug: 'mouse' },
                { id: 503, name: 'هدست', slug: 'headset' },
                { id: 504, name: 'اسپیکر', slug: 'speaker' }
            ]
        },
        {
            id: 6, name: 'تجهیزات شبکه', slug: 'network-equipment', icon: 'fa-network-wired', image_path: 'images/categories/network.png', product_count: 0,
            subcategories: [
                { id: 601, name: 'مودم و روتر', slug: 'modem' },
                { id: 602, name: 'سوئیچ شبکه', slug: 'switch' },
                { id: 603, name: 'کارت شبکه', slug: 'nic' }
            ]
        },
        {
            id: 7, name: 'ماشین‌های اداری', slug: 'office-machines', icon: 'fa-print', image_path: 'images/categories/office.png', product_count: 0,
            subcategories: [
                { id: 701, name: 'پرینتر', slug: 'printer' },
                { id: 702, name: 'اسکنر', slug: 'scanner' }
            ]
        },
        {
            id: 8, name: 'مینی پی‌سی', slug: 'mini-pc', icon: 'fa-hdd', image_path: 'images/categories/minipc.png', product_count: 0,
            subcategories: [
                { id: 801, name: 'Dell', slug: 'dell' },
                { id: 802, name: 'HP', slug: 'hp' },
                { id: 803, name: 'Lenovo', slug: 'lenovo' }
            ]
        },
        {
            id: 9, name: 'آل‌این‌وان', slug: 'all-in-one', icon: 'fa-tv', image_path: 'images/categories/aio.png', product_count: 0,
            subcategories: [
                { id: 901, name: 'Apple iMac', slug: 'imac' },
                { id: 902, name: 'HP', slug: 'hp' },
                { id: 903, name: 'Dell', slug: 'dell' }
            ]
        },
        {
            id: 10, name: 'نرم‌افزار', slug: 'software', icon: 'fa-compact-disc', image_path: 'images/categories/software.png', product_count: 0,
            subcategories: [
                { id: 1001, name: 'سیستم‌عامل', slug: 'os' },
                { id: 1002, name: 'آفیس', slug: 'office' },
                { id: 1003, name: 'ابزار تخصصی', slug: 'tools' }
            ]
        }
    ];

    window.SITE_PREFIX = P;
    window.apiUrl = function (path) {
        if (/^https?:\/\//i.test(path)) return path;
        return API_BASE + (path.startsWith('/') ? path : '/' + path);
    };

    if (!document.querySelector('.ambient-mesh')) {
        const mesh = document.createElement('div');
        mesh.className = 'ambient-mesh';
        mesh.setAttribute('aria-hidden', 'true');
        document.body.prepend(mesh);
    }

    window.escapeHtml = function (str) {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    };

    window.normalizeImageUrl = function (src) {
        if (!src || typeof src !== 'string') return FALLBACK_IMG;
        let s = src.trim().replace(/\\/g, '/');
        if (!s || s === 'null' || s === 'undefined') return FALLBACK_IMG;
        if (/^https?:\/\//i.test(s) || s.startsWith('data:')) return s;
        s = s.replace(/^\/+/, '').replace(/^(public\/|html\/category\/|html\/|category\/)/, '');
        if (!s) return FALLBACK_IMG;
        if (s.startsWith('uploads/') && API_BASE) return API_BASE + '/' + s;
        return P + s;
    };

    window.getAuthToken = function () {
        return localStorage.getItem('rayan_app_token') || localStorage.getItem('rayan_mehr_token') || null;
    };

    window.authFetch = function (url, options = {}) {
        const token = window.getAuthToken();
        const headers = new Headers(options.headers || {});
        if (token && !headers.has('Authorization')) {
            headers.set('Authorization', 'Bearer ' + token);
        }
        return fetch(window.apiUrl(url), { ...options, headers });
    };

    document.addEventListener('error', function (e) {
        const t = e.target;
        if (t && t.tagName === 'IMG' && !t.dataset.fallbackApplied) {
            t.dataset.fallbackApplied = '1';
            t.src = FALLBACK_IMG;
        }
    }, true);

    let categoriesPromise = null;
    window.getSiteCategories = function (forceRefresh = false) {
        if (!categoriesPromise || forceRefresh) {
            categoriesPromise = fetch(window.apiUrl('/api/categories'))
                .then((r) => {
                    if (!r.ok) throw new Error('offline');
                    return r.json();
                })
                .then((list) => (Array.isArray(list) && list.length ? list : DEFAULT_CATEGORIES_FALLBACK))
                .catch(() => DEFAULT_CATEGORIES_FALLBACK);
        }
        return categoriesPromise;
    };

    window.renderProductCard = function (product, index = 0) {
        const img = window.normalizeImageUrl(product.image_path || (product.images && product.images[0] && product.images[0].image_path));
        const price = new Intl.NumberFormat('fa-IR').format(product.price || 0);
        const safeName = window.escapeHtml(product.name || 'محصول');
        const safeCat = window.escapeHtml(product.category_name || '');
        const safeSub = window.escapeHtml(product.subcategory_name || '');
        const rawDesc = String(product.description || '').split('\n')[0];
        const shortDesc = window.escapeHtml(rawDesc.length > 72 ? rawDesc.slice(0, 72) + '…' : rawDesc);
        const href = P + 'product.html?id=' + encodeURIComponent(product.id);
        const imgCount = Array.isArray(product.images) ? product.images.length : 0;
        const hasVideo = Boolean(product.video_path);
        const inWish = typeof window.isInWishlist === 'function' && window.isInWishlist(product.id) ? ' active' : '';
        const staggerDelay = Math.min(index, 7) * 45;

        let stockBadge = '';
        if (product.canSeeStock === true && typeof product.stock === 'number') {
            if (product.stock > 0) {
                stockBadge = `<span class="tag-chip stock-coworker"><i class="fas fa-boxes-stacked"></i> موجودی: ${new Intl.NumberFormat('fa-IR').format(product.stock)} عدد</span>`;
            } else {
                stockBadge = `<span class="tag-chip stock-out"><i class="fas fa-ban"></i> ناموجود</span>`;
            }
        }

        const mediaBadges = (imgCount > 1 || hasVideo)
            ? `<div class="product-media-badges">
                ${imgCount > 1 ? `<span class="media-pill"><i class="fas fa-images"></i> ${imgCount}</span>` : ''}
                ${hasVideo ? `<span class="media-pill video"><i class="fas fa-play"></i> ویدیو</span>` : ''}
               </div>`
            : '';

        return `
            <article class="product-card stagger-item" style="--stagger-delay:${staggerDelay}ms"
                data-id="${product.id}"
                data-name="${safeName}"
                data-image="${window.escapeHtml(img)}"
                data-description="${encodeURIComponent(product.description || '')}"
                data-price="${Number(product.price) || 0}">
                <button class="wishlist-btn${inWish}" type="button" aria-label="افزودن به علاقه‌مندی‌ها"
                    data-wish-id="${product.id}"
                    data-wish-name="${safeName}"
                    data-wish-price="${Number(product.price) || 0}"
                    data-wish-image="${window.escapeHtml(img)}"
                    data-wish-cat="${safeCat}">
                    <i class="fas fa-heart"></i>
                </button>
                <a class="product-card-media" href="${href}">
                    <img class="product-card-img" src="${window.escapeHtml(img)}" alt="${safeName}" width="210" height="165" loading="lazy">
                    ${mediaBadges}
                </a>
                <div class="product-card-tags">
                    ${safeCat ? `<span class="tag-chip">${safeCat}</span>` : ''}
                    ${safeSub ? `<span class="tag-chip sub">${safeSub}</span>` : ''}
                    ${stockBadge}
                </div>
                <h3><a href="${href}">${safeName}</a></h3>
                ${shortDesc ? `<p class="product-snippet">${shortDesc}</p>` : ''}
                <div class="product-card-footer">
                    <div class="price">${price} <small>تومان</small></div>
                    <button class="add-to-cart" type="button" data-id="${product.id}">
                        <i class="fas fa-cart-plus"></i>
                        <span>افزودن به سبد</span>
                    </button>
                </div>
            </article>
        `;
    };

    window.fillProductRails = function () {
        document.querySelectorAll('[data-product-rail]').forEach(function (rail) {
            const slug = rail.getAttribute('data-product-rail');
            const url = slug === 'latest'
                ? '/api/products?limit=12'
                : '/api/products/category/' + encodeURIComponent(slug);

            rail.innerHTML = Array(4).fill('<div class="skeleton-card"></div>').join('');

            window.authFetch(url)
                .then((r) => (r.ok ? r.json() : []))
                .then((products) => {
                    if (!Array.isArray(products) || !products.length) {
                        rail.innerHTML = '<div style="grid-column:1/-1;padding:24px;text-align:center;color:var(--text-muted);font-weight:600">هنوز محصولی در این بخش ثبت نشده است.</div>';
                        return;
                    }
                    rail.innerHTML = products.slice(0, 10).map((p, idx) => window.renderProductCard(p, idx)).join('');
                })
                .catch(() => {
                    rail.innerHTML = '<div style="grid-column:1/-1;padding:24px;text-align:center;color:var(--text-muted);font-weight:600">محصولات پس از اتصال به سرور نمایش داده می‌شوند.</div>';
                });
        });
    };

    const pageType = document.body.getAttribute('data-page') || 'app';
    const isMain = pageType === 'main';
    const cartHref = P + 'cart.html';

    const headerHTML = `
        <a class="skip-link" href="#main-content">رفتن به محتوای اصلی</a>
        <div class="promo-bar">
            <span class="promo-pill"><i class="fas fa-bolt"></i> رایاناپ</span>
            <span>فروش تخصصی قطعات کامپیوتر، لپ‌تاپ و تجهیزات شبکه — ارسال سریع تبریز و سراسر ایران</span>
            <a href="${P}warranty.html">شرایط گارانتی و اصالت کالا</a>
        </div>
        <header class="site-header" id="main-site-header">
            <div class="header-top">
                <button class="icon-btn mobile-menu-button" type="button" aria-label="منو" aria-expanded="false" aria-controls="mobile-drawer">
                    <i class="fas fa-bars"></i>
                </button>
                <a class="logo" href="${P}index.html" title="رایاناپ">
                    <img src="${P}images/logo.png" alt="رایاناپ — فروشگاه قطعات کامپیوتر" class="site-logo" width="136" height="44">
                </a>
                <div class="search-widget">
                    <i class="fas fa-search search-icon" aria-hidden="true"></i>
                    <input type="search" id="product-search-input" placeholder="جستجو در محصولات، برندها و دسته‌بندی‌ها..." autocomplete="off" aria-label="جستجوی محصولات">
                    <div id="search-results-container" class="search-results" hidden></div>
                </div>
                <div class="header-actions">
                    <div class="user-account-widget" tabindex="0" role="button" aria-label="حساب کاربری">
                        <i class="fas fa-user-circle" aria-hidden="true"></i>
                        <div class="user-text-content">
                            <span>ورود</span>
                            <small>ثبت‌نام</small>
                        </div>
                        <div id="main-user-dropdown-menu" class="user-dropdown-menu"></div>
                    </div>
                    <a class="icon-btn wishlist-widget" href="${P}wishlist.html" aria-label="علاقه‌مندی‌ها">
                        <i class="fas fa-heart"></i>
                        <span class="wishlist-count-display" hidden>0</span>
                    </a>
                    <a class="icon-btn cart-widget" href="${cartHref}" aria-label="سبد خرید">
                        <i class="fas fa-shopping-bag"></i>
                        <span class="item-count" hidden>0</span>
                    </a>
                </div>
            </div>
            <nav class="navbar" aria-label="ناوبری اصلی">
                <div class="nav-inner">
                    <button class="mega-trigger" type="button" id="mega-trigger" aria-expanded="false" aria-controls="mega-menu">
                        <i class="fas fa-th-large"></i>
                        دسته‌بندی کالاها
                    </button>
                    <div class="nav-links" id="dynamic-nav-links">
                        <a href="${P}index.html" class="${!isSubfolder && (location.pathname.endsWith('/') || location.pathname.endsWith('/index.html')) ? 'active' : ''}">خانه</a>
                        <a href="${P}rayanapp.html" class="${location.pathname.includes('rayanapp') ? 'active' : ''}">فروشگاه</a>
                        <a href="${P}category/parts.html">قطعات</a>
                        <a href="${P}category/laptop.html">لپ‌تاپ</a>
                        <a href="${P}category/monitor.html">مانیتور</a>
                        <a href="${P}services.html" class="${location.pathname.includes('services') ? 'active' : ''}">بخش همکاران</a>
                        <a href="${P}warranty.html" class="${location.pathname.includes('warranty') ? 'active' : ''}">گارانتی</a>
                        <a href="${P}about.html" class="${location.pathname.includes('about') ? 'active' : ''}">درباره ما</a>
                        <a href="${P}contact.html" class="${location.pathname.includes('contact') ? 'active' : ''}">تماس با ما</a>
                    </div>
                </div>
                <div class="mega-menu" id="mega-menu" hidden>
                    <div class="mega-inner">
                        <nav class="mega-cats" id="mega-cats-list" aria-label="دسته‌بندی کالاها"></nav>
                        <div class="mega-panels" id="mega-panels-list"></div>
                    </div>
                </div>
            </nav>
        </header>
        <div class="mobile-drawer" id="mobile-drawer" hidden>
            <div class="mobile-drawer-head">
                <strong><i class="fas fa-layer-group" style="color:var(--primary);margin-left:6px"></i> منو و دسته‌بندی‌ها</strong>
                <button class="icon-btn" type="button" data-close-drawer aria-label="بستن"><i class="fas fa-times"></i></button>
            </div>
            <div id="mobile-drawer-content">
                <a class="mobile-drawer-link" href="${P}login.html"><i class="fas fa-right-to-bracket"></i> ورود / ثبت‌نام</a>
                <a class="mobile-drawer-link" href="${P}login-co-worker.html"><i class="fas fa-briefcase"></i> ورود همکاران</a>
            </div>
        </div>
        <div class="drawer-backdrop" id="drawer-backdrop" hidden></div>
        <nav class="mobile-tabbar" aria-label="منوی موبایل">
            <a href="${P}index.html" class="${isMain ? 'active' : ''}"><i class="fas fa-home"></i>خانه</a>
            <button type="button" data-open-drawer><i class="fas fa-th-large"></i>دسته‌بندی</button>
            <a href="${P}wishlist.html"><i class="fas fa-heart"></i>علاقه‌مندی</a>
            <a href="${cartHref}"><i class="fas fa-shopping-bag"></i>سبد خرید</a>
        </nav>
    `;

    const year = new Date().toLocaleDateString('fa-IR', { year: 'numeric' });

    const footerHTML = `
        <footer class="site-footer">
            <div class="footer-top">
                <button class="back-to-top" type="button" id="back-to-top">بازگشت به بالا <i class="fas fa-chevron-up"></i></button>
            </div>
            <div class="footer-features">
                <div><i class="fas fa-shipping-fast"></i><span>ارسال سریع سراسری</span></div>
                <div><i class="fas fa-undo"></i><span>۷ روز ضمانت بازگشت</span></div>
                <div><i class="fas fa-shield-alt"></i><span>ضمانت اصالت و سلامت کالا</span></div>
                <div><i class="fas fa-headset"></i><span>مشاوره و پشتیبانی تخصصی</span></div>
            </div>
            <div class="footer-content">
                <div class="footer-section">
                    <h3>رایاناپ — رایان مهر پرنیان</h3>
                    <p>فروشگاه تخصصی قطعات کامپیوتر، لپ‌تاپ، مانیتور، سیستم‌های اسمبل‌شده و تجهیزات شبکه با تضمین اصالت و پشتیبانی حرفه‌ای.</p>
                    <div class="footer-socials">
                        <a href="#" aria-label="اینستاگرام"><i class="fab fa-instagram"></i></a>
                        <a href="#" aria-label="تلگرام"><i class="fab fa-telegram"></i></a>
                        <a href="#" aria-label="واتساپ"><i class="fab fa-whatsapp"></i></a>
                    </div>
                </div>
                <div class="footer-section">
                    <h3>دسترسی سریع</h3>
                    <ul>
                        <li><a href="${P}index.html">خانه</a></li>
                        <li><a href="${P}rayanapp.html">فروشگاه</a></li>
                        <li><a href="${P}services.html">خدمات همکاران</a></li>
                        <li><a href="${P}warranty.html">شرایط گارانتی</a></li>
                        <li><a href="${P}about.html">درباره ما</a></li>
                    </ul>
                </div>
                <div class="footer-section">
                    <h3>دسته‌بندی‌های محبوب</h3>
                    <ul id="footer-dynamic-cats">
                        <li><a href="${P}category/parts.html">قطعات کامپیوتر</a></li>
                        <li><a href="${P}category/laptop.html">لپ‌تاپ</a></li>
                        <li><a href="${P}category/monitor.html">مانیتور</a></li>
                        <li><a href="${P}category/assembled-cases.html">کیس اسمبل‌شده</a></li>
                    </ul>
                </div>
                <div class="footer-section">
                    <h3>تماس با ما</h3>
                    <p><i class="fas fa-envelope" style="margin-left:6px;color:var(--primary)"></i> info@rayanap.com</p>
                    <p><i class="fas fa-phone" style="margin-left:6px;color:var(--primary)"></i> ۰۴۱-۳۳۳۳۳۳۳۳</p>
                    <p><i class="fas fa-location-dot" style="margin-left:6px;color:var(--primary)"></i> تبریز، خیابان کامپیوتر، پلاک ۱۲۸</p>
                </div>
            </div>
            <div class="footer-bottom">
                <p>© ${year} رایاناپ — رایان مهر پرنیان. تمامی حقوق محفوظ است.</p>
                <p>طراحی شده توسط محمد علی یوسفیان نربین</p>
            </div>
        </footer>
    `;

    const headerMount = document.getElementById('site-header');
    const footerMount = document.getElementById('site-footer');
    if (headerMount) headerMount.outerHTML = headerHTML;
    if (footerMount) footerMount.outerHTML = footerHTML;

    function populateDynamicNavigation(categories) {
        if (!Array.isArray(categories) || !categories.length) return;

        const catsList = document.getElementById('mega-cats-list');
        const panelsList = document.getElementById('mega-panels-list');
        if (catsList && panelsList) {
            catsList.innerHTML = categories.map((c, i) => `
                <a class="mega-cat${i === 0 ? ' is-active' : ''}" href="${P}category/${encodeURIComponent(c.slug)}.html" data-mega="${i}">
                    <i class="fas ${window.escapeHtml(c.icon || 'fa-layer-group')}" aria-hidden="true"></i>
                    <span>${window.escapeHtml(c.name)}</span>
                    <i class="fas fa-chevron-left mega-arrow" aria-hidden="true"></i>
                </a>
            `).join('');

            panelsList.innerHTML = categories.map((c, i) => {
                const subs = Array.isArray(c.subcategories) ? c.subcategories : [];
                const subLinks = subs.length
                    ? subs.map((s) => `<a class="mega-sub-chip" href="${P}category/${encodeURIComponent(c.slug)}.html?sub=${encodeURIComponent(s.id)}">${window.escapeHtml(s.name)}</a>`).join('')
                    : `<a class="mega-sub-chip" href="${P}category/${encodeURIComponent(c.slug)}.html">مشاهده همه محصولات ${window.escapeHtml(c.name)}</a>`;
                return `
                    <div class="mega-panel${i === 0 ? ' is-active' : ''}" data-mega-panel="${i}">
                        <div class="mega-panel-head">
                            <a class="mega-panel-title" href="${P}category/${encodeURIComponent(c.slug)}.html">
                                <i class="fas ${window.escapeHtml(c.icon || 'fa-layer-group')}" style="color:var(--primary)"></i>
                                ${window.escapeHtml(c.name)}
                            </a>
                            <a class="mega-view-all" href="${P}category/${encodeURIComponent(c.slug)}.html">
                                مشاهده همه <i class="fas fa-arrow-left"></i>
                            </a>
                        </div>
                        <div class="mega-links">${subLinks}</div>
                    </div>
                `;
            }).join('');

            const menu = document.getElementById('mega-menu');
            menu.querySelectorAll('.mega-cat').forEach((el) => {
                el.addEventListener('mouseenter', () => {
                    const idx = el.getAttribute('data-mega');
                    menu.querySelectorAll('.mega-cat').forEach((c) => c.classList.remove('is-active'));
                    menu.querySelectorAll('.mega-panel').forEach((p) => p.classList.remove('is-active'));
                    el.classList.add('is-active');
                    menu.querySelector(`[data-mega-panel="${idx}"]`)?.classList.add('is-active');
                });
            });
        }

        const drawerContent = document.getElementById('mobile-drawer-content');
        if (drawerContent) {
            drawerContent.innerHTML = `
                <a class="mobile-drawer-link" href="${P}index.html"><i class="fas fa-home" style="color:var(--primary)"></i> صفحه اصلی</a>
                <a class="mobile-drawer-link" href="${P}login.html"><i class="fas fa-user" style="color:var(--primary)"></i> ورود / ثبت‌نام کاربران</a>
                <a class="mobile-drawer-link" href="${P}login-co-worker.html"><i class="fas fa-briefcase" style="color:var(--accent-blue)"></i> ورود همکاران</a>
                <hr style="border:0;border-top:1px solid var(--border);margin:8px 0">
                ${categories.map((c) => `
                    <div>
                        <a class="mobile-drawer-link" href="${P}category/${encodeURIComponent(c.slug)}.html">
                            <i class="fas ${window.escapeHtml(c.icon || 'fa-layer-group')}" style="color:var(--primary)"></i>
                            ${window.escapeHtml(c.name)}
                        </a>
                        ${(c.subcategories && c.subcategories.length) ? `
                            <div class="mobile-drawer-subs">
                                ${c.subcategories.map((s) => `<a href="${P}category/${encodeURIComponent(c.slug)}.html?sub=${encodeURIComponent(s.id)}">${window.escapeHtml(s.name)}</a>`).join('')}
                            </div>
                        ` : ''}
                    </div>
                `).join('')}
                <hr style="border:0;border-top:1px solid var(--border);margin:8px 0">
                <a class="mobile-drawer-link" href="${P}services.html"><i class="fas fa-handshake"></i> خدمات همکاران</a>
                <a class="mobile-drawer-link" href="${P}warranty.html"><i class="fas fa-shield-alt"></i> گارانتی</a>
                <a class="mobile-drawer-link" href="${P}about.html"><i class="fas fa-info-circle"></i> درباره ما</a>
                <a class="mobile-drawer-link" href="${P}contact.html"><i class="fas fa-phone"></i> تماس با ما</a>
            `;
        }

        const footerCats = document.getElementById('footer-dynamic-cats');
        if (footerCats) {
            footerCats.innerHTML = categories.slice(0, 6).map((c) => `
                <li><a href="${P}category/${encodeURIComponent(c.slug)}.html">${window.escapeHtml(c.name)}</a></li>
            `).join('');
        }
    }

    function bindMega() {
        const trigger = document.getElementById('mega-trigger');
        const menu = document.getElementById('mega-menu');
        if (!trigger || !menu) return;

        const open = () => {
            menu.hidden = false;
            trigger.setAttribute('aria-expanded', 'true');
        };
        const close = () => {
            menu.hidden = true;
            trigger.setAttribute('aria-expanded', 'false');
        };

        trigger.addEventListener('click', (e) => {
            e.stopPropagation();
            menu.hidden ? open() : close();
        });
        trigger.addEventListener('mouseenter', open);
        menu.addEventListener('mouseenter', open);
        document.querySelector('.navbar')?.addEventListener('mouseleave', close);
        document.addEventListener('click', (e) => {
            if (!menu.contains(e.target) && !trigger.contains(e.target)) close();
        });
    }

    function bindDrawer() {
        const btn = document.querySelector('.mobile-menu-button');
        const drawer = document.getElementById('mobile-drawer');
        const backdrop = document.getElementById('drawer-backdrop');
        if (!drawer) return;
        const open = () => {
            drawer.hidden = false;
            if (backdrop) backdrop.hidden = false;
            btn?.setAttribute('aria-expanded', 'true');
            document.body.style.overflow = 'hidden';
        };
        const close = () => {
            drawer.hidden = true;
            if (backdrop) backdrop.hidden = true;
            btn?.setAttribute('aria-expanded', 'false');
            document.body.style.overflow = '';
        };
        btn?.addEventListener('click', open);
        document.querySelector('[data-open-drawer]')?.addEventListener('click', open);
        backdrop?.addEventListener('click', close);
        drawer.querySelector('[data-close-drawer]')?.addEventListener('click', close);
    }

    document.getElementById('back-to-top')?.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    const hdr = document.getElementById('main-site-header');
    if (hdr) {
        window.addEventListener('scroll', () => {
            hdr.classList.toggle('is-scrolled', window.scrollY > 14);
        }, { passive: true });
    }

    bindMega();
    bindDrawer();
    window.getSiteCategories().then(populateDynamicNavigation);
})();
