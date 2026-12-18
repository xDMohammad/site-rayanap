/**
 * Dynamic Category & Subcategory Page Controller for Rayanap
 * Syncs category names & subcategories live from DB and respects co-worker-only stock visibility.
 */
document.addEventListener('DOMContentLoaded', async function () {
    await window.checkAuthStatus();

    const pathParts = window.location.pathname.split('/').filter(Boolean);
    const lastSeg = pathParts[pathParts.length - 1] || '';
    const slug = decodeURIComponent(lastSeg.replace(/\.html$/i, '')) || new URLSearchParams(window.location.search).get('slug') || 'parts';

    const urlParams = new URLSearchParams(window.location.search);
    let activeSubId = urlParams.get('sub') || '';
    let activeSort = 'newest';

    const titleEl = document.getElementById('category-title');
    const crumbEl = document.getElementById('breadcrumb-category');
    const countPill = document.getElementById('category-count-pill');
    const subPillsWrap = document.getElementById('subcategory-pills');
    const sortSelect = document.getElementById('category-sort-select');
    const container = document.getElementById('product-list-container');
    const noProductsMessage = document.getElementById('no-products-message');
    const loader = document.getElementById('loader');

    const categories = await window.getSiteCategories();
    const currentCategory = categories.find((c) => c.slug === slug);

    const categoryName = currentCategory ? currentCategory.name : slug;
    const categoryIcon = currentCategory ? (currentCategory.icon || 'fa-layer-group') : 'fa-layer-group';

    document.title = `${categoryName} | خرید از رایاناپ`;
    if (titleEl) {
        titleEl.innerHTML = `<i class="fas ${window.escapeHtml(categoryIcon)}"></i> <span>${window.escapeHtml(categoryName)}</span>`;
    }
    if (crumbEl) crumbEl.textContent = categoryName;

    // Render Subcategory Filter Pills
    const subcategories = (currentCategory && Array.isArray(currentCategory.subcategories)) ? currentCategory.subcategories : [];
    function renderSubcategoryPills() {
        if (!subPillsWrap) return;
        if (!subcategories.length) {
            subPillsWrap.innerHTML = '';
            return;
        }
        const allBtn = `<button type="button" class="sub-filter-pill${!activeSubId ? ' active' : ''}" data-sub-id="">همه (${window.escapeHtml(categoryName)})</button>`;
        const subBtns = subcategories.map((sub) => `
            <button type="button" class="sub-filter-pill${String(activeSubId) === String(sub.id) ? ' active' : ''}" data-sub-id="${sub.id}">
                ${window.escapeHtml(sub.name)}
                ${sub.product_count ? `<small style="opacity:0.75;margin-right:4px">(${new Intl.NumberFormat('fa-IR').format(sub.product_count)})</small>` : ''}
            </button>
        `).join('');
        subPillsWrap.innerHTML = allBtn + subBtns;

        subPillsWrap.querySelectorAll('.sub-filter-pill').forEach((btn) => {
            btn.addEventListener('click', () => {
                activeSubId = btn.getAttribute('data-sub-id') || '';
                const nextUrl = new URL(window.location.href);
                if (activeSubId) nextUrl.searchParams.set('sub', activeSubId);
                else nextUrl.searchParams.delete('sub');
                window.history.replaceState({}, '', nextUrl.toString());
                renderSubcategoryPills();
                loadProducts();
            });
        });
    }

    async function loadProducts() {
        if (loader) loader.style.display = 'block';
        if (container) container.style.display = 'none';
        if (noProductsMessage) noProductsMessage.style.display = 'none';

        try {
            const qs = new URLSearchParams();
            if (activeSubId) qs.set('subcategory', activeSubId);
            if (activeSort) qs.set('sort', activeSort);

            const [products, softwareList] = await Promise.all([
                window.authFetch(`/api/products/category/${encodeURIComponent(slug)}?${qs.toString()}`).then((r) => r.json()).catch(() => []),
                slug === 'software' && !activeSubId
                    ? fetch('/api/software').then((r) => r.json()).catch(() => [])
                    : Promise.resolve([])
            ]);

            if (loader) loader.style.display = 'none';

            const prodHtml = Array.isArray(products)
                ? products.map((p, idx) => window.renderProductCard(p, idx)).join('')
                : '';

            const softHtml = Array.isArray(softwareList)
                ? softwareList.map((sw, idx) => `
                    <article class="product-card stagger-item" style="--stagger-delay:${Math.min(idx, 6) * 45}ms">
                        <div class="product-card-media">
                            <img class="product-card-img" src="${window.escapeHtml(window.normalizeImageUrl(sw.image_path))}" alt="${window.escapeHtml(sw.name)}" loading="lazy">
                        </div>
                        <div class="product-card-tags"><span class="tag-chip sub">نرم‌افزار دانلودی</span></div>
                        <h3>${window.escapeHtml(sw.name)}</h3>
                        <p class="product-snippet">${window.escapeHtml(sw.description || '')}</p>
                        <div class="product-card-footer">
                            <a href="${window.escapeHtml(sw.file_path)}" class="add-to-cart" download>
                                <i class="fas fa-download"></i>
                                <span>دانلود نرم‌افزار</span>
                            </a>
                        </div>
                    </article>
                `).join('')
                : '';

            const totalCount = (Array.isArray(products) ? products.length : 0) + (Array.isArray(softwareList) ? softwareList.length : 0);
            if (countPill) {
                countPill.textContent = `${new Intl.NumberFormat('fa-IR').format(totalCount)} کالا`;
            }

            if (totalCount > 0) {
                container.innerHTML = prodHtml + softHtml;
                container.style.display = 'grid';
            } else if (noProductsMessage) {
                noProductsMessage.style.display = 'block';
            }
        } catch {
            if (loader) loader.style.display = 'none';
            if (noProductsMessage) noProductsMessage.style.display = 'block';
        }
    }

    sortSelect?.addEventListener('change', (e) => {
        activeSort = e.target.value;
        loadProducts();
    });

    renderSubcategoryPills();
    loadProducts();
});
