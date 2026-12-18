/**
 * Shared store chrome for Rayanap (Lion Computer-style layout).
 * Injects into #site-header and #site-footer.
 */
(function () {
    const FALLBACK_IMG = '/images/placeholder.png';

    window.normalizeImageUrl = function (src) {
        if (!src || typeof src !== 'string') return FALLBACK_IMG;
        let s = src.trim().replace(/\\/g, '/');
        if (!s || s === 'null' || s === 'undefined') return FALLBACK_IMG;
        if (/^https?:\/\//i.test(s) || s.startsWith('data:')) return s;
        if (s.startsWith('./')) s = s.slice(2);
        if (!s.startsWith('/')) s = '/' + s.replace(/^(public\/|html\/category\/|html\/|category\/)/, '');
        if (s.startsWith('/category/') && !s.endsWith('.html')) {
            s = FALLBACK_IMG;
        }
        return s;
    };

    document.addEventListener('error', function (e) {
        const t = e.target;
        if (t && t.tagName === 'IMG' && !t.dataset.fallbackApplied) {
            t.dataset.fallbackApplied = '1';
            t.src = FALLBACK_IMG;
        }
    }, true);

    window.renderProductCard = function (product, slug) {
        const img = window.normalizeImageUrl(product.image_path);
        const price = new Intl.NumberFormat('fa-IR').format(product.price || 0);
        const href = slug ? '/category/' + slug + '.html' : '/rayanapp.html';
        const name = String(product.name || 'محصول').replace(/</g, '');
        return (
            '<a class="product-card" href="' + href + '">' +
                '<img src="' + img + '" alt="' + name + '" width="180" height="168" loading="lazy">' +
                '<h3>' + name + '</h3>' +
                '<p class="price">' + price + ' تومان</p>' +
            '</a>'
        );
    };

    window.fillProductRails = function () {
        document.querySelectorAll('[data-product-rail]').forEach(function (rail) {
            const slug = rail.getAttribute('data-product-rail');
            fetch('/api/products/category/' + slug)
                .then(function (r) { return r.json(); })
                .then(function (products) {
                    if (!products || !products.length) {
                        rail.innerHTML = '<p style="padding:12px;color:var(--text-muted)">محصولی در این دسته ثبت نشده است.</p>';
                        return;
                    }
                    rail.innerHTML = products.slice(0, 10).map(function (p) {
                        return window.renderProductCard(p, slug);
                    }).join('');
                })
                .catch(function () {
                    rail.innerHTML = '<p style="padding:12px">بارگذاری محصولات ممکن نشد.</p>';
                });
        });
    };

    const pageType = document.body.getAttribute('data-page') || 'app';
    const isMain = pageType === 'main';
    const cartHref = isMain ? '/co_worker_cart.html' : '/cart.html';

    const categories = [
        {
            slug: 'parts', title: 'کامپیوتر و قطعات', icon: 'fa-microchip',
            children: ['پردازنده', 'مادربرد', 'کارت گرافیک', 'رم', 'هارد و SSD', 'پاور', 'خنک‌کننده', 'کیس']
        },
        {
            slug: 'assembled-cases', title: 'کیس و سیستم اسمبل', icon: 'fa-computer',
            children: ['گیمینگ', 'رندرینگ', 'اداری', 'اقتصادی']
        },
        {
            slug: 'accessories', title: 'لوازم جانبی و گیمینگ', icon: 'fa-keyboard',
            children: ['کیبورد', 'ماوس', 'هدست', 'اسپیکر', 'ماوس پد', 'کول پد', 'دسته بازی', 'کابل و اتصالات']
        },
        {
            slug: 'laptop', title: 'لپ‌تاپ و آل‌این‌وان', icon: 'fa-laptop',
            children: ['لپ‌تاپ اداری', 'لپ‌تاپ گیمینگ', 'آل‌این‌وان']
        },
        { slug: 'monitor', title: 'مانیتور', icon: 'fa-desktop', children: ['گیمینگ', 'اداری', 'منحنی'] },
        {
            slug: 'network-equipment', title: 'تجهیزات شبکه', icon: 'fa-network-wired',
            children: ['مودم', 'سوئیچ شبکه', 'کارت شبکه']
        },
        { slug: 'office-machines', title: 'ماشین‌های اداری', icon: 'fa-print', children: ['پرینتر', 'اسکنر'] },
        { slug: 'mini-pc', title: 'مینی پی‌سی', icon: 'fa-hdd', children: ['Dell', 'HP', 'Lenovo'] },
        { slug: 'all-in-one', title: 'آل‌این‌وان', icon: 'fa-tv', children: ['Apple', 'HP', 'Dell', 'Lenovo'] },
        { slug: 'software', title: 'نرم‌افزار', icon: 'fa-compact-disc', children: ['ویندوز', 'آفیس', 'ابزار تخصصی'] }
    ];

    function megaPanel() {
        const list = categories.map((c, i) => `
            <a class="mega-cat${i === 0 ? ' is-active' : ''}" href="/category/${c.slug}.html" data-mega="${i}">
                <i class="fas ${c.icon}" aria-hidden="true"></i>
                <span>${c.title}</span>
                <i class="fas fa-chevron-left mega-arrow" aria-hidden="true"></i>
            </a>`).join('');

        const panels = categories.map((c, i) => `
            <div class="mega-panel${i === 0 ? ' is-active' : ''}" data-mega-panel="${i}">
                <a class="mega-panel-title" href="/category/${c.slug}.html">${c.title}</a>
                <div class="mega-links">
                    ${(c.children.length ? c.children : ['مشاهده همه محصولات']).map((name) =>
                        `<a href="/category/${c.slug}.html">${name}</a>`
                    ).join('')}
                </div>
            </div>`).join('');

        return `
            <div class="mega-menu" id="mega-menu" hidden>
                <div class="mega-inner">
                    <nav class="mega-cats" aria-label="دسته‌بندی کالاها">${list}</nav>
                    <div class="mega-panels">${panels}</div>
                </div>
            </div>`;
    }

    const headerHTML = `
        <a class="skip-link" href="#main-content">رفتن به محتوای اصلی</a>
        <div class="promo-bar">
            <span>ارسال سریع قطعات کامپیوتر در تبریز و سراسر ایران</span>
            <a href="/warranty.html">گارانتی اصالت کالا</a>
        </div>
        <header class="site-header">
            <div class="header-top">
                <button class="icon-btn mobile-menu-button" type="button" aria-label="منو" aria-expanded="false" aria-controls="mobile-drawer">
                    <i class="fas fa-bars"></i>
                </button>
                <a class="logo" href="/" title="رایاناپ">
                    <img src="/images/logo.png" alt="رایاناپ — فروشگاه قطعات کامپیوتر" class="site-logo" width="132" height="42">
                </a>
                <div class="search-widget">
                    <i class="fas fa-search search-icon" aria-hidden="true"></i>
                    <input type="search" id="product-search-input" placeholder="جستجو در رایاناپ..." autocomplete="off" aria-label="جستجوی محصولات">
                    <div id="search-results-container" class="search-results" hidden></div>
                </div>
                <div class="header-actions">
                    <div class="user-account-widget" tabindex="0">
                        <i class="fas fa-user" aria-hidden="true"></i>
                        <div class="user-text-content">
                            <span>ورود</span>
                            <small>ثبت‌نام</small>
                        </div>
                        <div id="main-user-dropdown-menu" class="user-dropdown-menu"></div>
                    </div>
                    <a class="icon-btn wishlist-widget" href="/wishlist.html" aria-label="علاقه‌مندی‌ها">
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
                        <i class="fas fa-bars"></i>
                        دسته‌بندی کالاها
                    </button>
                    <div class="nav-links">
                        <a href="/" class="${isMain ? 'active' : ''}">خانه</a>
                        <a href="/rayanapp.html" class="${!isMain && location.pathname.includes('rayanapp') ? 'active' : ''}">فروشگاه</a>
                        <a href="/category/parts.html">قطعات</a>
                        <a href="/category/laptop.html">لپ‌تاپ</a>
                        <a href="/category/monitor.html">مانیتور</a>
                        <a href="/services.html">همکاری</a>
                        <a href="/warranty.html" class="warranty-widget">گارانتی</a>
                        <a href="/about.html">درباره ما</a>
                        <a href="/contact.html">تماس با ما</a>
                    </div>
                </div>
                ${megaPanel()}
            </nav>
        </header>
        <div class="mobile-drawer" id="mobile-drawer" hidden>
            <div class="mobile-drawer-head">
                <strong>دسته‌بندی‌ها</strong>
                <button class="icon-btn" type="button" data-close-drawer aria-label="بستن"><i class="fas fa-times"></i></button>
            </div>
            <a href="/login.html">ورود / ثبت‌نام</a>
            ${categories.map((c) => `<a href="/category/${c.slug}.html"><i class="fas ${c.icon}"></i> ${c.title}</a>`).join('')}
            <a href="/about.html">درباره ما</a>
            <a href="/contact.html">تماس با ما</a>
        </div>
        <div class="drawer-backdrop" id="drawer-backdrop" hidden></div>
        <nav class="mobile-tabbar" aria-label="منوی موبایل">
            <a href="/" class="${isMain ? 'active' : ''}"><i class="fas fa-home"></i>خانه</a>
            <button type="button" data-open-drawer><i class="fas fa-th-large"></i>دسته‌بندی</button>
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
                <div><i class="fas fa-shipping-fast"></i><span>ارسال سریع</span></div>
                <div><i class="fas fa-undo"></i><span>۷ روز ضمانت بازگشت</span></div>
                <div><i class="fas fa-shield-alt"></i><span>ضمانت اصالت کالا</span></div>
                <div><i class="fas fa-headset"></i><span>پشتیبانی تخصصی</span></div>
            </div>
            <div class="footer-content">
                <div class="footer-section">
                    <h3>رایاناپ</h3>
                    <p>فروشگاه تخصصی قطعات کامپیوتر، لپ‌تاپ، تجهیزات شبکه و ماشین‌های اداری. متعلق به رایان مهر پرنیان.</p>
                    <div class="footer-socials">
                        <a href="#" aria-label="اینستاگرام"><i class="fab fa-instagram"></i></a>
                        <a href="#" aria-label="تلگرام"><i class="fab fa-telegram"></i></a>
                        <a href="#" aria-label="واتساپ"><i class="fab fa-whatsapp"></i></a>
                    </div>
                </div>
                <div class="footer-section">
                    <h3>دسترسی سریع</h3>
                    <ul>
                        <li><a href="/">خانه</a></li>
                        <li><a href="/rayanapp.html">فروشگاه</a></li>
                        <li><a href="/category/parts.html">قطعات کامپیوتر</a></li>
                        <li><a href="/warranty.html">گارانتی</a></li>
                        <li><a href="/about.html">درباره ما</a></li>
                    </ul>
                </div>
                <div class="footer-section">
                    <h3>دسته‌بندی‌ها</h3>
                    <ul>
                        <li><a href="/category/laptop.html">لپ‌تاپ</a></li>
                        <li><a href="/category/monitor.html">مانیتور</a></li>
                        <li><a href="/category/accessories.html">لوازم جانبی</a></li>
                        <li><a href="/category/assembled-cases.html">کیس اسمبل‌شده</a></li>
                    </ul>
                </div>
                <div class="footer-section">
                    <h3>تماس با ما</h3>
                    <p>ایمیل: info@rayanap.com</p>
                    <p>تلفن: ۰۴۱-۳۳۳۳۳۳۳۳</p>
                    <p>آدرس: تبریز، خیابان کامپیوتر، پلاک ۱۲۸</p>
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
        menu.addEventListener('mouseenter', open);
        document.querySelector('.navbar')?.addEventListener('mouseleave', close);

        menu.querySelectorAll('.mega-cat').forEach((el) => {
            el.addEventListener('mouseenter', () => {
                const i = el.getAttribute('data-mega');
                menu.querySelectorAll('.mega-cat').forEach((c) => c.classList.remove('is-active'));
                menu.querySelectorAll('.mega-panel').forEach((p) => p.classList.remove('is-active'));
                el.classList.add('is-active');
                menu.querySelector(`[data-mega-panel="${i}"]`)?.classList.add('is-active');
            });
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

    function bindCountdown() {
        const root = document.getElementById('offer-countdown');
        if (!root) return;
        const tick = () => {
            const now = new Date();
            const end = new Date();
            end.setHours(23, 59, 59, 999);
            let diff = Math.max(0, end - now);
            const h = String(Math.floor(diff / 3600000)).padStart(2, '0');
            diff %= 3600000;
            const m = String(Math.floor(diff / 60000)).padStart(2, '0');
            const s = String(Math.floor((diff % 60000) / 1000)).padStart(2, '0');
            root.innerHTML = '<span>' + h + '</span>:<span>' + m + '</span>:<span>' + s + '</span>';
        };
        tick();
        setInterval(tick, 1000);
    }

    document.getElementById('back-to-top')?.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    bindMega();
    bindDrawer();
    bindCountdown();
})();
