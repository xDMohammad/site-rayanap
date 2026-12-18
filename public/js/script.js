// Designer Protection - DO NOT REMOVE OR MODIFY
(function() {
    const designerCredit = 'محمد علی یوسفیان نربین';
    const designerHash = 'yusefian_narbin_2024';
    
    // Check if designer credit exists in footer
    function checkDesignerCredit() {
        const footers = document.querySelectorAll('footer, .site-footer');
        let creditFound = false;
        
        footers.forEach(footer => {
            if (footer.textContent.includes(designerCredit)) {
                creditFound = true;
            }
        });
        
        if (!creditFound) {
            // Disable site functionality
            document.body.innerHTML = `
                <div style="
                    position: fixed; 
                    top: 0; 
                    left: 0; 
                    width: 100%; 
                    height: 100%; 
                    background: #1a1a1a; 
                    color: #ff4444; 
                    display: flex; 
                    flex-direction: column; 
                    justify-content: center; 
                    align-items: center; 
                    font-family: Arial, sans-serif; 
                    z-index: 999999;
                    text-align: center;
                    padding: 20px;
                ">
                    <h1 style="font-size: 2rem; margin-bottom: 1rem;">⚠️ دسترسی غیرمجاز</h1>
                    <p style="font-size: 1.2rem; margin-bottom: 1rem;">اعتبار طراح حذف شده است!</p>
                    <p style="font-size: 1rem; color: #ccc;">این سایت توسط محمد علی یوسفیان نربین طراحی شده است.</p>
                    <p style="font-size: 0.9rem; color: #999; margin-top: 2rem;">لطفاً با طراح تماس بگیرید.</p>
                </div>
            `;
            return false;
        }
        return true;
    }
    
    // Check on page load
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', checkDesignerCredit);
    } else {
        checkDesignerCredit();
    }
    
    // Check periodically
    setInterval(checkDesignerCredit, 5000);
    
    // Store designer info in localStorage for additional protection
    localStorage.setItem('designer_info', JSON.stringify({
        name: designerCredit,
        hash: designerHash,
        timestamp: Date.now()
    }));
})();

// Wishlist Functions
function getWishlist() {
    const userId = getRayanAppUserId();
    if (!userId) {
        return [];
    }
    const wishlist = localStorage.getItem(`wishlist_${userId}`);
    return wishlist ? JSON.parse(wishlist) : [];
}

function setWishlist(wishlist) {
    const userId = getRayanAppUserId();
    if (!userId) {
        showNotification('برای استفاده از علاقه‌مندی‌ها ابتدا وارد حساب کاربری خود شوید!', 'error');
        return;
    }
    localStorage.setItem(`wishlist_${userId}`, JSON.stringify(wishlist));
    updateWishlistCount();
}

function addToWishlist(product) {
    const userId = getRayanAppUserId();
    if (!userId) {
        showNotification('برای افزودن به علاقه‌مندی‌ها ابتدا وارد حساب کاربری خود شوید!', 'error');
        return;
    }
    
    let wishlist = getWishlist();
    
    // Check if product already exists in wishlist
    const existingItem = wishlist.find(item => item.id === product.id);
    if (existingItem) {
        showNotification('این محصول قبلاً در علاقه‌مندی‌ها وجود دارد!', 'info');
        return;
    }
    
    // Add to wishlist
    wishlist.push({
        id: product.id,
        name: product.name,
        price: product.price,
        image_path: product.image_path,
        category: product.category
    });
    
    setWishlist(wishlist);
    showNotification('محصول به علاقه‌مندی‌ها اضافه شد!', 'success');
}

function removeFromWishlist(productId) {
    const userId = getRayanAppUserId();
    if (!userId) {
        showNotification('برای حذف از علاقه‌مندی‌ها ابتدا وارد حساب کاربری خود شوید!', 'error');
        return;
    }
    
    let wishlist = getWishlist();
    wishlist = wishlist.filter(item => item.id !== productId);
    setWishlist(wishlist);
    showNotification('محصول از علاقه‌مندی‌ها حذف شد!', 'success');
}

function updateWishlistCount() {
    const userId = getRayanAppUserId();
    const wishlist = getWishlist();
    const count = wishlist.length;
    
    // Update wishlist count in header
    const wishlistCountElements = document.querySelectorAll('.wishlist-count-display');
    wishlistCountElements.forEach(el => {
        el.textContent = count;
        el.style.display = count > 0 ? 'inline' : 'none';
    });
    
    // Update wishlist button visibility based on auth status
    const wishlistButtons = document.querySelectorAll('.wishlist-btn');
    wishlistButtons.forEach(btn => {
        if (userId) {
            btn.style.display = 'flex';
        } else {
            btn.style.display = 'none';
        }
    });
}

function isInWishlist(productId) {
    const userId = getRayanAppUserId();
    if (!userId) {
        return false;
    }
    const wishlist = getWishlist();
    return wishlist.some(item => item.id === productId);
}

function toggleWishlist(productId, productName, productPrice, productImage, productCategory) {
    const token = localStorage.getItem('rayan_app_token');
    if (!token) {
        showWishlistNotification('login-required');
        return;
    }

    const wishlist = getWishlist();
    const isInWishlistItem = isInWishlist(productId);
    
    if (isInWishlistItem) {
        removeFromWishlist(productId);
        showWishlistNotification('removed');
    } else {
        addToWishlist({
            id: productId,
            name: productName,
            price: productPrice,
            image_path: productImage,
            category: productCategory
        });
        showWishlistNotification('added');
    }
    
    updateWishlistCount();
    updateWishlistButtons();
}

// Cart Functions
function getCart() {
    const userId = getRayanAppUserId();
    if (!userId) return [];
    
    const match = document.cookie.match(new RegExp('(?:^|; )cart_' + userId.toString().replace(/[^\w]/g, '') + '=([^;]*)'));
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
    
    document.cookie = 'cart_' + userId.toString().replace(/[^\w]/g, '') + '=' + encodeURIComponent(JSON.stringify(cart)) + ';path=/;max-age=2592000';
    updateCartCount();
}

function addToCart(product) {
    let cart = getCart();
    const existingItem = cart.find(item => item.id === product.id);
    
    if (existingItem) {
        existingItem.quantity += 1;
    } else {
        cart.push({
            id: product.id,
            name: product.name,
            price: product.price,
            image_path: product.image_path,
            quantity: 1
        });
    }
    
    setCart(cart);
    showCartNotification('added');
}

function updateCartCount() {
    const cart = getCart();
    const count = cart.reduce((total, item) => total + item.quantity, 0);
    
    const cartCountElements = document.querySelectorAll('.item-count');
    cartCountElements.forEach(el => {
        el.textContent = count;
    });
}

// Beautiful Notification System
class NotificationSystem {
    constructor() {
        this.container = this.createContainer();
        this.notifications = [];
    }

    createContainer() {
        let container = document.querySelector('.notification-container');
        if (!container) {
            container = document.createElement('div');
            container.className = 'notification-container';
            document.body.appendChild(container);
        }
        return container;
    }

    show(message, type = 'info', duration = 4000, icon = null) {
        const notification = this.createNotification(message, type, icon);
        this.container.appendChild(notification);
        this.notifications.push(notification);

        // Trigger animation
        setTimeout(() => {
            notification.classList.add('show', 'slide-in');
        }, 10);

        // Auto remove after duration
        setTimeout(() => {
            this.remove(notification);
        }, duration);

        return notification;
    }

    createNotification(message, type, icon) {
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        
        // Set default icon based on type if not provided
        if (!icon) {
            icon = this.getDefaultIcon(type);
        }

        notification.innerHTML = `
            <div class="notification-content">
                <div class="notification-icon">
                    <i class="${icon}"></i>
                </div>
                <div class="notification-text">${message}</div>
                <button class="notification-close" onclick="notificationSystem.remove(this.parentElement.parentElement)">
                    <i class="fas fa-times"></i>
                </button>
            </div>
        `;

        return notification;
    }

    getDefaultIcon(type) {
        const icons = {
            'success': 'fas fa-check-circle',
            'error': 'fas fa-exclamation-circle',
            'warning': 'fas fa-exclamation-triangle',
            'info': 'fas fa-info-circle',
            'cart-added': 'fas fa-shopping-cart',
            'wishlist-added': 'fas fa-heart',
            'wishlist-removed': 'fas fa-heart-broken',
            'login-success': 'fas fa-user-check',
            'logout-success': 'fas fa-user-times',
            'product-added': 'fas fa-plus-circle',
            'product-updated': 'fas fa-edit',
            'product-deleted': 'fas fa-trash',
            'service-added': 'fas fa-cogs',
            'service-updated': 'fas fa-wrench',
            'service-deleted': 'fas fa-times-circle'
        };
        return icons[type] || icons['info'];
    }

    remove(notification) {
        if (!notification) return;
        
        notification.classList.add('hide', 'slide-out');
        
        setTimeout(() => {
            if (notification.parentElement) {
                notification.parentElement.removeChild(notification);
            }
            const index = this.notifications.indexOf(notification);
            if (index > -1) {
                this.notifications.splice(index, 1);
            }
        }, 400);
    }

    clearAll() {
        this.notifications.forEach(notification => {
            this.remove(notification);
        });
    }
}

// Initialize notification system
const notificationSystem = new NotificationSystem();

// Enhanced notification functions
function showNotification(message, type = 'info', duration = 4000) {
    return notificationSystem.show(message, type, duration);
}

// Specific notification functions
function showCartNotification(action = 'added') {
    const messages = {
        'added': 'محصول با موفقیت به سبد خرید افزوده شد! 🛒',
        'removed': 'محصول از سبد خرید حذف شد! 🗑️',
        'updated': 'تعداد محصول در سبد خرید بروزرسانی شد! ✨',
        'cleared': 'سبد خرید پاک شد! 🧹'
    };
    return showNotification(messages[action] || messages['added'], 'cart-added', 3000);
}

function showWishlistNotification(action = 'added') {
    const messages = {
        'added': 'محصول به علاقه‌مندی‌ها افزوده شد! ❤️',
        'removed': 'محصول از علاقه‌مندی‌ها حذف شد! 💔',
        'login-required': 'برای افزودن به علاقه‌مندی‌ها ابتدا وارد شوید! 🔐'
    };
    const type = action === 'removed' ? 'wishlist-removed' : 'wishlist-added';
    return showNotification(messages[action] || messages['added'], type, 3000);
}

function showLoginNotification(action = 'success') {
    const messages = {
        'success': 'ورود با موفقیت انجام شد! خوش آمدید! 👋',
        'logout': 'خروج از حساب با موفقیت انجام شد! 👋',
        'error': 'خطا در ورود! لطفاً دوباره تلاش کنید! ❌'
    };
    const type = action === 'logout' ? 'logout-success' : 
                 action === 'error' ? 'error' : 'login-success';
    return showNotification(messages[action] || messages['success'], type, 3000);
}

function showProductNotification(action = 'added') {
    const messages = {
        'added': 'محصول با موفقیت اضافه شد! ✅',
        'updated': 'محصول با موفقیت بروزرسانی شد! ✨',
        'deleted': 'محصول با موفقیت حذف شد! 🗑️',
        'error': 'خطا در عملیات محصول! ❌'
    };
    const type = action === 'error' ? 'error' : `product-${action}`;
    return showNotification(messages[action] || messages['added'], type, 3000);
}

function showServiceNotification(action = 'added') {
    const messages = {
        'added': 'خدمات با موفقیت اضافه شد! ✅',
        'updated': 'خدمات با موفقیت بروزرسانی شد! ✨',
        'deleted': 'خدمات با موفقیت حذف شد! 🗑️',
        'error': 'خطا در عملیات خدمات! ❌'
    };
    const type = action === 'error' ? 'error' : `service-${action}`;
    return showNotification(messages[action] || messages['added'], type, 3000);
}

// Global notification functions
window.showNotification = showNotification;
window.showCartNotification = showCartNotification;
window.showWishlistNotification = showWishlistNotification;
window.showLoginNotification = showLoginNotification;
window.showProductNotification = showProductNotification;
window.showServiceNotification = showServiceNotification;

// Function to render products
function renderProducts() {
    if (typeof products === 'undefined') return;
    const productsGrid = document.querySelector('.products-grid');
    if (productsGrid) {
        productsGrid.innerHTML = products.map(product => createProductCard(product)).join('');
    }
}

// Function to handle mobile menu
function initializeMobileMenu() {
    if (document.querySelector('.mobile-menu-button')) return;
    const navbar = document.querySelector('.navbar');
    const navLinks = document.querySelector('.nav-links');
    if (!navbar || !navLinks) return;

    const menuButton = document.createElement('button');
    menuButton.className = 'mobile-menu-button';
    menuButton.innerHTML = '<i class="fas fa-bars"></i>';
    
    if (window.innerWidth <= 768) {
        navbar.insertBefore(menuButton, navLinks);
        menuButton.addEventListener('click', () => {
            navLinks.style.display = navLinks.style.display === 'flex' ? 'none' : 'flex';
        });
    }
}

// THIS IS THE MAIN CHANGE: Define the function in the global scope
window.checkAuthStatus = async function (pageType = 'main') {
    const tokenKey = pageType === 'app' ? 'rayan_app_token' : 'rayan_mehr_token';
    const token = localStorage.getItem(tokenKey);
    const userMenu = document.querySelector('.user-dropdown-menu');
    const userTextContent = document.querySelector('.user-text-content');
    const mainUserMenu = document.querySelector('#main-user-dropdown-menu');
    
    const updateMenuForGuest = (menu, page) => {
        if (!menu) return;
        // On the main page, we only show co-worker login
        if (page === 'main') {
            menu.innerHTML = `
                <a href="/login-co-worker.html" class="user-dropdown-link">ورود همکاران</a>
                <a href="/register-co-worker.html" class="user-dropdown-link">ثبت نام همکاران</a>
            `;
        } else { // On the app page, we show both user and co-worker/admin login
            menu.innerHTML = `
                <a href="/login.html" class="user-dropdown-link">ورود کاربر</a>
                <a href="/register.html" class="user-dropdown-link">ثبت نام کاربر</a>
                <hr style="margin: 5px 0; border-color: rgba(255,255,255,0.1);">
                <a href="/login-co-worker.html" class="user-dropdown-link">ورود همکار/ادمین</a>
            `;
        }
    };

    if (!token) {
        // Not logged in
        updateMenuForGuest(userMenu, pageType);
        // Special handling for the uniquely identified main page menu
        updateMenuForGuest(mainUserMenu, 'main');
        if (userTextContent) userTextContent.style.display = 'block';
        // Update wishlist count after auth check
        updateWishlistCount();
        return null;
    }

    try {
        const res = await fetch('/api/me', {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (res.ok) {
            const data = await res.json();
            const user = data.user;

            let adminDashboardLink = '';
            // Admin link should only show on the 'app' page for an admin user
            if (pageType === 'app' && user && user.isAdmin) {
                adminDashboardLink = '<a href="/admin-dashboard.html" class="user-dropdown-link">داشبورد ادمین</a>';
            }

            const loggedInMenuHTML = `
                <span style="display:block;padding:10px 0;font-weight:700;">سلام ${user.firstname || user.username}!</span>
                <a href="/dashboard.html" class="user-dropdown-link">داشبورد</a>
                ${adminDashboardLink}
                <a href="#" class="user-dropdown-link" id="logoutBtn">خروج از حساب</a>
            `;

            // Update the correct menu based on the page
            const targetMenu = pageType === 'main' ? mainUserMenu : userMenu;
            if (targetMenu) targetMenu.innerHTML = loggedInMenuHTML;

            if (userTextContent) userTextContent.style.display = 'none';

            // Attach logout functionality
            const logoutBtn = document.getElementById('logoutBtn');
            if(logoutBtn) {
                logoutBtn.onclick = function() {
                    localStorage.removeItem(tokenKey);
                    window.location.reload();
                };
            }

            // Show admin dashboard button if user is admin
            const isAdmin = localStorage.getItem('isAdmin');
            if (isAdmin === '1') {
                document.getElementById('admin-dashboard-link').style.display = 'block';
            }

            // Update wishlist count after auth check
            updateWishlistCount();
            return user;
        } else {
            // Token is invalid or expired
            localStorage.removeItem(tokenKey);
            updateMenuForGuest(userMenu, pageType);
            updateMenuForGuest(mainUserMenu, 'main');
            if (userTextContent) userTextContent.style.display = 'block';
            // Update wishlist count after auth check
            updateWishlistCount();
            return null;
        }
    } catch (error) {
        console.error('Authentication check failed:', error);
        if (userTextContent) userTextContent.style.display = 'block';
        // Update wishlist count after auth check
        updateWishlistCount();
        return null;
    }
};

// Fade-in sections on scroll and load
function revealSections() {
    const sections = document.querySelectorAll('section, .categories-grid-section, .advertisement-slider');
    const triggerBottom = window.innerHeight * 0.95;
    sections.forEach(section => {
        const rect = section.getBoundingClientRect();
        if (rect.top < triggerBottom) {
            section.classList.add('visible');
        }
    });
}

// Initialize the website
document.addEventListener('DOMContentLoaded', () => {
    if (typeof products !== 'undefined') renderProducts();
    initializeMobileMenu();
    
    // Add smooth scrolling for navigation links
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', function (e) {
            const href = this.getAttribute('href');
            if (!href || href === '#') return;
            const targetElement = document.querySelector(href);
            if (targetElement) {
                e.preventDefault();
                targetElement.scrollIntoView({ behavior: 'smooth' });
            }
        });
    });

    // Slider functionality
    const sliderInner = document.querySelector('.advertisement-slider .slider-inner');
    if (sliderInner) { // Check if slider exists on the page
    const sliderItems = document.querySelectorAll('.advertisement-slider .slider-item');
    const prevButton = document.querySelector('.advertisement-slider .prev-slide');
    const nextButton = document.querySelector('.advertisement-slider .next-slide');
    const dots = document.querySelectorAll('.advertisement-slider .dot');
    let currentIndex = 0;
    const totalSlides = sliderItems.length;

    function showSlide(index) {
            currentIndex = (index + totalSlides) % totalSlides;
            sliderItems.forEach((item, i) => item.classList.toggle('active', i === currentIndex));
            dots.forEach((dot, i) => dot.classList.toggle('active', i === currentIndex));
        }

        if(prevButton && nextButton) {
            prevButton.addEventListener('click', () => showSlide(currentIndex - 1));
            nextButton.addEventListener('click', () => showSlide(currentIndex + 1));
        }
        
        dots.forEach((dot, index) => {
            dot.addEventListener('click', () => showSlide(index));
        });

        let autoTimer = setInterval(() => showSlide(currentIndex + 1), 5200);
        const sliderRoot = document.querySelector('.advertisement-slider');
        sliderRoot?.addEventListener('mouseenter', () => clearInterval(autoTimer));
        sliderRoot?.addEventListener('mouseleave', () => {
            autoTimer = setInterval(() => showSlide(currentIndex + 1), 5200);
        });
    }

    const userAccountWidget = document.querySelector('.user-account-widget');
    if (userAccountWidget) {
        userAccountWidget.addEventListener('click', function (event) {
            event.stopPropagation();
            const dropdown = this.querySelector('.user-dropdown-menu');
            if(dropdown) dropdown.classList.toggle('show');
        });
    }

    // Close dropdown when clicking outside
    document.addEventListener('click', function (event) {
        const dropdowns = document.querySelectorAll('.user-dropdown-menu.show');
        dropdowns.forEach(dropdown => {
             dropdown.classList.remove('show');
        });

        // Also handle hiding the search results dropdown
        const searchResultsContainer = document.getElementById('search-results-container');
        const searchInput = document.getElementById('product-search-input');
        if (searchResultsContainer && searchInput && !searchResultsContainer.contains(event.target) && event.target !== searchInput) {
            searchResultsContainer.style.display = 'none';
        }
    });
    
    if (typeof revealSections === 'function') revealSections();

    // Search functionality for rayanapp
    const searchInput = document.getElementById('product-search-input');
    const searchResultsContainer = document.getElementById('search-results-container');

    if (searchInput && searchResultsContainer) {
        let debounceTimer;

        searchInput.addEventListener('input', (e) => {
            const query = e.target.value.trim();
            clearTimeout(debounceTimer);
            if (query.length < 2) {
                searchResultsContainer.hidden = true;
                searchResultsContainer.style.display = 'none';
                return;
            }
            debounceTimer = setTimeout(() => {
                fetch(`/api/products/search?q=${encodeURIComponent(query)}`)
                    .then(res => res.json())
                    .then(products => {
                        searchResultsContainer.innerHTML = '';
                        if (products.length > 0) {
                            products.forEach(product => {
                                const item = document.createElement('div');
                                item.classList.add('search-result-item');
                                const img = (typeof window.normalizeImageUrl === 'function') ? window.normalizeImageUrl(product.image_path) : (product.image_path || '/images/placeholder.png');
                                item.innerHTML = `<a href="${product.category_slug ? '/category/' + product.category_slug + '.html' : '/rayanapp.html'}"><img src="${img}" alt="" width="36" height="36">${product.name}</a>`;
                                item.addEventListener('click', () => {
                                    if (product.category_slug) {
                                        window.location.href = '/category/' + product.category_slug + '.html';
                                    }
                                });
                                searchResultsContainer.appendChild(item);
                            });
                            searchResultsContainer.hidden = false;
                            searchResultsContainer.style.display = 'block';
                        } else {
                            searchResultsContainer.hidden = true;
                            searchResultsContainer.style.display = 'none';
                        }
                    })
                    .catch(err => {
                        console.error('Error fetching search results:', err);
                        searchResultsContainer.style.display = 'none';
                    });
            }, 300); // 300ms debounce
        });
    }

    document.body.addEventListener('click', function(e) {
        const btn = e.target.closest('.add-to-cart');
        if (btn) {
            console.log('Add to cart button clicked:', btn); // Debug log
            // Find product info from card
            const card = btn.closest('.product-card');
            if (!card) {
                console.log('No .product-card found for add-to-cart button!');
                return;
            }
            const id = card.getAttribute('data-id');
            const name = card.getAttribute('data-name');
            const price = Number(card.getAttribute('data-price'));
            const image_path = card.getAttribute('data-image');
            const description = decodeURIComponent(card.getAttribute('data-description') || '');
            let cart = getCart();
            const idx = cart.findIndex(item => item.id == id);
            if (idx > -1) {
                cart[idx].quantity += 1;
            } else {
                cart.push({ id, name, price, image_path, description, quantity: 1 });
            }
            setCart(cart);
            updateCartCount();
            showCartNotification('added');
            btn.textContent = 'افزوده شد!';
            setTimeout(() => { btn.innerHTML = '<i class="fas fa-shopping-cart"></i> <span>افزودن به سبد خرید</span>'; }, 1200);
            // Force reload if on cart page
            console.log('Current page:', window.location.pathname);
            if (window.location.pathname.endsWith('/cart.html')) {
                window.location.reload();
            }
        }
    });

    // Debug: log cookie and cart on every page load
    console.log('PAGE LOAD:', window.location.pathname);
    console.log('Cookie on load:', document.cookie);
    console.log('Cart on load:', getCart());

    updateCartCount();
    // Make cart-widget button go to cart.html if not already
    document.querySelectorAll('.cart-widget').forEach(btn => {
        if (btn.tagName === 'A' && btn.getAttribute('href')) return;
        if (!btn.onclick) {
            btn.onclick = () => { window.location.href = 'cart.html'; };
        }
    });

    updateCategoryCounts();
    setupCategoryCardLinks();
});

window.addEventListener('scroll', revealSections);
window.addEventListener('DOMContentLoaded', revealSections);
window.addEventListener('load', () => {
    const loadingScreen = document.getElementById('loading-screen');
    const mainContent = document.getElementById('main-content');
    if (mainContent) mainContent.classList.remove('hidden');
    if (loadingScreen) loadingScreen.style.display = 'none';
});

// --- Cart logic for add-to-cart buttons (cookie version) ---
function getRayanAppUserId() {
    const token = localStorage.getItem('rayan_app_token');
    if (!token) return null;
    try {
        const payload = JSON.parse(atob(token.split('.')[1]));
        return payload.userId || payload.id || payload.sub || payload.username;
    } catch {
        return null;
    }
}
function getCart() {
    const userId = getRayanAppUserId();
    if (!userId) return [];
    
    const match = document.cookie.match(new RegExp('(?:^|; )cart_' + userId.toString().replace(/[^\w]/g, '') + '=([^;]*)'));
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
    
    document.cookie = 'cart_' + userId.toString().replace(/[^\w]/g, '') + '=' + encodeURIComponent(JSON.stringify(cart)) + ';path=/;max-age=2592000';
    updateCartCount();
}

function getCoWorkerCart() {
    const match = document.cookie.match(/(?:^|; )co_worker_cart=([^;]*)/);
    if (!match) return [];
    try {
        return JSON.parse(decodeURIComponent(match[1]));
    } catch {
        return [];
    }
}

function updateCartCount() {
    // On index.html, show co_worker_cart count; elsewhere, show RayanApp cart count
    const isIndex = window.location.pathname.endsWith('/index.html') || window.location.pathname === '/' || window.location.pathname === '';
    let count = 0;
    if (isIndex) {
        count = (getCoWorkerCart() || []).reduce((sum, item) => sum + (item.quantity || 1), 0);
    } else {
        const isLoggedIn = !!localStorage.getItem('rayan_app_token');
        if (isLoggedIn) {
            count = (getCart() || []).reduce((sum, item) => sum + (item.quantity || 1), 0);
        }
    }
    document.querySelectorAll('.cart-widget .item-count').forEach(span => {
        span.textContent = count;
        span.classList.add('cart-icon-badge');
        span.style.display = (count > 0) ? 'flex' : 'none';
    });
}

window.removeFromCart = function(idx) {
    let cart = getCart();
    cart.splice(idx, 1);
    setCart(cart);
    renderCart();
    updateCartCount();
    showCartNotification('removed');
}
window.changeCartQty = function(idx, delta) {
    let cart = getCart();
    let newQty = cart[idx].quantity + Number(delta);
    if (isNaN(newQty) || newQty < 1) newQty = 1;
    cart[idx].quantity = newQty;
    setCart(cart);
    renderCart();
    updateCartCount();
    showCartNotification('updated');
}

// On logout, also update cart count
window.logout = function() {
    localStorage.removeItem('rememberMe');
    localStorage.removeItem('user');
    localStorage.removeItem('rayan_app_token');
    updateCartCount();
    // ... existing logout logic ...
}

// --- Update category product counts in rayanapp.html ---
function updateCategoryCounts() {
    fetch('/api/products/category-counts')
        .then(res => res.json())
        .then(counts => {
            const mapping = {
                'laptop': 'count-laptop',
                'software': 'count-software',
                'network-equipment': 'count-network-equipment',
                'office-machines': 'count-office-machines',
                'assembled-cases': 'count-assembled-cases',
                'mini-pc': 'count-mini-pc'
            };
            Object.entries(mapping).forEach(([slug, elId]) => {
                const el = document.getElementById(elId);
                if (el && typeof counts[slug] !== 'undefined') {
                    el.textContent = `${counts[slug]}+ محصول`;
                }
            });
        })
        .catch(err => {
            // Optionally show error or keep default
            // console.error('Error fetching category counts:', err);
        });
}

// --- Add click handlers to category cards in rayanapp.html ---
function setupCategoryCardLinks() {
    const categoryLinks = [
        { selector: '.category-card-laptop', url: '/category/laptop.html' },
        { selector: '.category-card-software', url: '/category/software.html' },
        { selector: '.category-card-network', url: '/category/network-equipment.html' },
        { selector: '.category-card-office', url: '/category/office-machines.html' },
        { selector: '.category-card-assembled-case', url: '/category/assembled-cases.html' },
        { selector: '.category-card-mini-pc', url: '/category/mini-pc.html' }
    ];
    categoryLinks.forEach(item => {
        const el = document.querySelector(item.selector);
        if (el) {
            el.style.cursor = 'pointer';
            el.addEventListener('click', () => {
                window.location.href = item.url;
            });
        }
    });
}