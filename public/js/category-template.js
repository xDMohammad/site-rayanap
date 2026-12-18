// Shared functionality for category pages
document.addEventListener('DOMContentLoaded', function () {
    if (typeof window.checkAuthStatus === 'function') {
        window.checkAuthStatus('app');
    }

    const path = window.location.pathname;
    const filename = path.split('/').pop().replace('.html', '');

    const categoryTitles = {
        laptop: 'لپ‌تاپ',
        monitor: 'مانیتور',
        parts: 'قطعات کامپیوتر',
        accessories: 'لوازم جانبی',
        software: 'نرم‌افزار',
        'network-equipment': 'تجهیزات شبکه',
        'office-machines': 'ماشین‌های اداری',
        'assembled-cases': 'کیس‌های اسمبل‌شده',
        'mini-pc': 'مینی پی‌سی',
        'all-in-one': 'آل‌این‌وان'
    };

    const title = categoryTitles[filename] || 'دسته‌بندی';
    document.title = title + ' | خرید از رایاناپ';
    const titleEl = document.getElementById('category-title');
    const crumbEl = document.getElementById('breadcrumb-category');
    if (titleEl) titleEl.textContent = title;
    if (crumbEl) crumbEl.textContent = title;

    const desc = document.querySelector('meta[name="description"]');
    if (desc) {
        desc.setAttribute('content', 'خرید ' + title + ' با قیمت مناسب، ضمانت اصالت و ارسال سریع از فروشگاه رایاناپ.');
    }

    const container = document.getElementById('product-list-container');
    const noProductsMessage = document.getElementById('no-products-message');
    const loader = document.getElementById('loader');
    if (!container) return;

    function fallbackImg(src) {
        return (typeof window.normalizeImageUrl === 'function')
            ? window.normalizeImageUrl(src)
            : (src || '/images/placeholder.png');
    }

    function productCard(product) {
        let descText = (product.description || '').split('\n')[0];
        if (descText.length > 60) descText = descText.slice(0, 60) + '…';
        const img = fallbackImg(product.image_path);
        const price = new Intl.NumberFormat('fa-IR').format(product.price);
        const inWish = typeof isInWishlist === 'function' && isInWishlist(product.id) ? ' active' : '';
        return `
            <article class="product-card" data-id="${product.id}" data-name="${product.name}" data-image="${img}" data-description="${encodeURIComponent(product.description || '')}" data-price="${product.price}">
                <button class="wishlist-btn${inWish}" type="button" aria-label="علاقه‌مندی" onclick="toggleWishlist(${product.id}, '${String(product.name).replace(/'/g, '')}', ${product.price}, '${img}', '${product.category_slug || ''}')">
                    <i class="fas fa-heart"></i>
                </button>
                <img src="${img}" alt="${product.name}" width="220" height="160" loading="lazy" onerror="this.src='/images/placeholder.png'">
                <h3>${product.name}</h3>
                <p>${descText}</p>
                <p class="price">${price} تومان</p>
                <button class="add-to-cart" type="button" data-id="${product.id}">
                    <i class="fas fa-shopping-cart"></i>
                    <span>افزودن به سبد</span>
                </button>
            </article>`;
    }

    const afterLoad = () => { if (loader) loader.style.display = 'none'; };

    if (filename === 'software') {
        fetch('/api/software')
            .then((r) => r.json())
            .then((list) => {
                afterLoad();
                if (list && list.length) {
                    container.style.display = 'grid';
                    container.innerHTML = list.map((software) => `
                        <article class="product-card">
                            <img src="${fallbackImg(software.image_path)}" alt="${software.name}" width="220" height="160" loading="lazy" onerror="this.src='/images/placeholder.png'">
                            <h3>${software.name}</h3>
                            <p>${software.description || ''}</p>
                            <a href="${software.file_path}" class="add-to-cart" download>
                                <i class="fas fa-download"></i>
                                <span>دانلود نرم‌افزار</span>
                            </a>
                        </article>`).join('');
                } else if (noProductsMessage) {
                    noProductsMessage.style.display = 'block';
                }
            })
            .catch(() => {
                afterLoad();
                if (noProductsMessage) {
                    noProductsMessage.textContent = 'خطا در بارگذاری اطلاعات.';
                    noProductsMessage.style.display = 'block';
                }
            });
    } else {
        fetch('/api/products/category/' + filename)
            .then((r) => r.json())
            .then((products) => {
                afterLoad();
                if (products && products.length) {
                    container.style.display = 'grid';
                    container.innerHTML = products.map(productCard).join('');
                } else if (noProductsMessage) {
                    noProductsMessage.style.display = 'block';
                }
            })
            .catch(() => {
                afterLoad();
                container.innerHTML = '<p style="color:var(--primary);text-align:center">خطا در بارگذاری محصولات.</p>';
                container.style.display = 'block';
            });
    }

    const modal = document.getElementById('product-detail-modal');
    const closeModal = document.getElementById('close-modal');
    const modalImg = document.getElementById('modal-product-image');
    const modalName = document.getElementById('modal-product-name');
    const modalDesc = document.getElementById('modal-product-description');
    const modalPrice = document.getElementById('modal-product-price');

    container.addEventListener('click', function (e) {
        if (e.target.closest('.add-to-cart') || e.target.closest('.wishlist-btn')) return;
        const card = e.target.closest('.product-card');
        if (!card || !modal) return;
        if (modalImg) {
            modalImg.src = fallbackImg(card.getAttribute('data-image'));
            modalImg.onerror = function () { this.src = '/images/placeholder.png'; };
        }
        if (modalName) modalName.textContent = card.getAttribute('data-name') || '';
        if (modalDesc) modalDesc.textContent = decodeURIComponent(card.getAttribute('data-description') || '');
        if (modalPrice) {
            modalPrice.textContent = new Intl.NumberFormat('fa-IR').format(card.getAttribute('data-price')) + ' تومان';
        }
        modal.classList.remove('hidden');
    });

    closeModal?.addEventListener('click', () => modal?.classList.add('hidden'));
    modal?.addEventListener('click', (e) => {
        if (e.target === modal) modal.classList.add('hidden');
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') modal?.classList.add('hidden');
    });
});
