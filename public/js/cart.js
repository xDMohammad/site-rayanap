// Beautiful Notification System for Cart
class CartNotificationSystem {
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
                <button class="notification-close" onclick="cartNotificationSystem.remove(this.parentElement.parentElement)">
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
            'cart-removed': 'fas fa-trash',
            'cart-updated': 'fas fa-edit'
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

// Initialize cart notification system
const cartNotificationSystem = new CartNotificationSystem();

// Cart notification functions
function showCartNotification(action = 'added') {
    const messages = {
        'added': 'محصول با موفقیت به سبد خرید افزوده شد! 🛒',
        'removed': 'محصول از سبد خرید حذف شد! 🗑️',
        'updated': 'تعداد محصول در سبد خرید بروزرسانی شد! ✨',
        'cleared': 'سبد خرید پاک شد! 🧹'
    };
    const type = action === 'removed' ? 'cart-removed' : 
                 action === 'updated' ? 'cart-updated' : 'cart-added';
    return cartNotificationSystem.show(messages[action] || messages['added'], type, 3000);
}

// Simple cart logic using localStorage
// Cart structure: [{id, name, price, image_path, quantity}]

// --- RayanApp Cart logic using cookies (cart cookie) ---
// NOTE: This cart page only shows the RayanApp cart (cart cookie), not the co-worker/services cart.
// No products from co_worker_cart are shown here.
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
    // Only for RayanApp, not for co-worker/services
    const userId = getRayanAppUserId();
    if (!userId || userId === 'guest') return [];
    
    const match = document.cookie.match(new RegExp('(?:^|; )cart_' + userId.toString().replace(/[^\w]/g, '') + '=([^;]*)'));
    if (!match) return [];
    try {
        return JSON.parse(decodeURIComponent(match[1]));
    } catch {
        return [];
    }
}

function setCart(cart) {
    // Only for RayanApp, not for co-worker/services
    const userId = getRayanAppUserId();
    if (!userId || userId === 'guest') return;
    
    document.cookie = 'cart_' + userId.toString().replace(/[^\w]/g, '') + '=' + encodeURIComponent(JSON.stringify(cart)) + ';path=/;max-age=2592000';
}

function isLoggedIn() {
    // Check for app login token
    return !!localStorage.getItem('rayan_app_token');
}

function renderCart() {
    const container = document.getElementById('cart-container');
    const actions = document.getElementById('cart-actions');
    if (!isLoggedIn()) {
        container.innerHTML = '<div class="cart-empty">برای مشاهده سبد خرید ابتدا وارد حساب کاربری شوید.</div>';
        if (actions) actions.style.display = 'none';
        return;
    }
    const cart = getCart();
    if (!cart.length) {
        container.innerHTML = '<div class="cart-empty">سبد خرید شما خالی است.</div>';
        if (actions) actions.style.display = 'none';
        return;
    }
    let total = 0;
    let html = `<table class="cart-table modern-cart-table">
        <thead><tr>
            <th>تصویر</th>
            <th>نام محصول</th>
            <th>توضیحات</th>
            <th>تعداد</th>
            <th><i class='fas fa-money-bill-wave'></i> قیمت واحد</th>
            <th><i class='fas fa-coins'></i> قیمت کل</th>
            <th>حذف</th>
        </tr></thead><tbody>`;
    cart.forEach((item, idx) => {
        const itemTotal = item.price * item.quantity;
        total += itemTotal;
        html += `<tr>
            <td><img src="${item.image_path || '/images/placeholder.png'}" alt="${item.name}" class="cart-product-img"></td>
            <td><div class="cart-product-name">${item.name}</div></td>
            <td><div class="cart-product-desc">${item.description ? item.description.split('\n')[0].slice(0, 80) : ''}</div></td>
            <td>
                <div class="cart-qty-controls">
                    <button class="qty-btn" onclick="changeCartQty(${idx}, -1)"><i class='fas fa-minus'></i></button>
                    <input type="number" min="1" value="${item.quantity}" onchange="changeCartQty(${idx}, this.value - ${item.quantity})" class="cart-qty-input">
                    <button class="qty-btn" onclick="changeCartQty(${idx}, 1)"><i class='fas fa-plus'></i></button>
                </div>
            </td>
            <td>${new Intl.NumberFormat().format(item.price)} <span class="cart-currency">تومان</span></td>
            <td>${new Intl.NumberFormat().format(itemTotal)} <span class="cart-currency">تومان</span></td>
            <td><button class="remove-btn" onclick="removeFromCart(${idx})" title="حذف"><i class="fas fa-trash-alt"></i></button></td>
        </tr>`;
    });
    html += `</tbody></table>`;
    html += `<div class="cart-total-row">جمع کل: <span class="cart-total-price">${new Intl.NumberFormat().format(total)} تومان</span></div>`;
    container.innerHTML = html;
    if (actions) actions.style.display = 'block';
}

function removeFromCart(idx) {
    let cart = getCart();
    cart.splice(idx, 1);
    setCart(cart);
    renderCart();
    showCartNotification('removed');
}

window.changeCartQty = function(idx, delta) {
    let cart = getCart();
    let newQty = cart[idx].quantity + Number(delta);
    if (isNaN(newQty) || newQty < 1) newQty = 1;
    cart[idx].quantity = newQty;
    setCart(cart);
    renderCart();
    showCartNotification('updated');
}

document.addEventListener('DOMContentLoaded', function() {
    renderCart();
    // Debug: log cart contents
    console.log('Cart contents:', getCart());
    // Attach pay button event listener safely
    var payBtn = document.getElementById('pay-btn');
    if (payBtn) {
        payBtn.addEventListener('click', function() {
            alert('در نسخه بعدی به درگاه زرین‌پال متصل خواهد شد.');
        });
    }
    // Debug: log raw cart cookie and parsed cart on script load
    console.log('Cart.js loaded. Raw cookie:', document.cookie);
    console.log('Cart.js loaded. Parsed cart:', getCart());
});