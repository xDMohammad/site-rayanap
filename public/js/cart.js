// Unified Glassmorphism Cart Page Controller
document.addEventListener('DOMContentLoaded', async function () {
    if (typeof window.checkAuthStatus === 'function') {
        await window.checkAuthStatus();
    }
    renderCart();

    const payBtn = document.getElementById('pay-btn');
    if (payBtn) {
        payBtn.addEventListener('click', function () {
            window.showNotification('در نسخه بعدی به درگاه پرداخت متصل خواهد شد.', 'info');
        });
    }
});

function renderCart() {
    const container = document.getElementById('cart-container');
    const actions = document.getElementById('cart-actions');
    if (!container) return;

    const token = typeof window.getAuthToken === 'function' ? window.getAuthToken() : localStorage.getItem('rayan_app_token');
    if (!token) {
        container.innerHTML = `
            <div class="cart-empty">
                <i class="fas fa-lock" style="font-size:38px;color:var(--primary);margin-bottom:10px"></i>
                <h2 style="margin-bottom:8px">برای مشاهده سبد خرید وارد شوید</h2>
                <p style="color:var(--text-muted);margin-bottom:18px">پس از ورود به حساب کاربری می‌توانید سبد خرید خود را مدیریت کنید.</p>
                <a href="/login.html" class="cta-button">ورود به حساب</a>
            </div>
        `;
        if (actions) actions.style.display = 'none';
        return;
    }

    const cart = typeof window.getCart === 'function' ? window.getCart() : [];
    if (!cart.length) {
        container.innerHTML = `
            <div class="cart-empty">
                <i class="fas fa-shopping-bag" style="font-size:38px;color:var(--primary);margin-bottom:10px"></i>
                <h2 style="margin-bottom:8px">سبد خرید شما خالی است</h2>
                <p style="color:var(--text-muted);margin-bottom:18px">محصولات مورد نظر خود را از فروشگاه انتخاب کنید.</p>
                <a href="/rayanapp.html" class="cta-button">مشاهده فروشگاه</a>
            </div>
        `;
        if (actions) actions.style.display = 'none';
        return;
    }

    const esc = window.escapeHtml || ((s) => s);
    let total = 0;
    let html = `<div class="table-container"><table class="cart-table">
        <thead><tr>
            <th>تصویر</th>
            <th>نام محصول</th>
            <th>تعداد</th>
            <th>قیمت واحد</th>
            <th>قیمت کل</th>
            <th>حذف</th>
        </tr></thead><tbody>`;

    cart.forEach((item, idx) => {
        const itemTotal = (Number(item.price) || 0) * (Number(item.quantity) || 1);
        total += itemTotal;
        html += `<tr>
            <td><img src="${esc(window.normalizeImageUrl(item.image_path))}" alt="${esc(item.name)}" class="cart-product-img"></td>
            <td><a href="/product.html?id=${encodeURIComponent(item.id)}" style="font-weight:800">${esc(item.name)}</a></td>
            <td>
                <div class="cart-qty-controls">
                    <button type="button" class="qty-btn" onclick="changeCartQty(${idx}, -1)"><i class="fas fa-minus"></i></button>
                    <input type="number" min="1" value="${Number(item.quantity) || 1}" onchange="changeCartQty(${idx}, this.value - ${Number(item.quantity) || 1})" class="cart-qty-input">
                    <button type="button" class="qty-btn" onclick="changeCartQty(${idx}, 1)"><i class="fas fa-plus"></i></button>
                </div>
            </td>
            <td>${new Intl.NumberFormat('fa-IR').format(item.price || 0)} تومان</td>
            <td style="font-weight:800;color:var(--primary)">${new Intl.NumberFormat('fa-IR').format(itemTotal)} تومان</td>
            <td><button type="button" class="remove-btn" onclick="removeFromCart(${idx})" title="حذف"><i class="fas fa-trash-alt"></i></button></td>
        </tr>`;
    });

    html += `</tbody></table></div>`;
    html += `<div class="cart-total-row"><span>جمع کل سبد خرید:</span><span class="cart-total-price">${new Intl.NumberFormat('fa-IR').format(total)} تومان</span></div>`;
    container.innerHTML = html;
    if (actions) actions.style.display = 'block';
}

window.removeFromCart = function (idx) {
    const cart = window.getCart();
    cart.splice(idx, 1);
    window.setCart(cart);
    renderCart();
    window.showCartNotification('removed');
};

window.changeCartQty = function (idx, delta) {
    const cart = window.getCart();
    if (!cart[idx]) return;
    let newQty = (Number(cart[idx].quantity) || 1) + Number(delta);
    if (isNaN(newQty) || newQty < 1) newQty = 1;
    cart[idx].quantity = newQty;
    window.setCart(cart);
    renderCart();
    window.showCartNotification('updated');
};
