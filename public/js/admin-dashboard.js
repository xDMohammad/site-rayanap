/**
 * Rayanap Glassmorphism Admin Dashboard Controller
 * Manages Categories, Subcategories, Multi-Image + Video Products, Co-worker Approvals, Users, Services & Software.
 */
(function () {
    let token = null;
    let categoriesData = [];
    let productsData = [];
    let selectedProductImages = []; // Array of File objects for multi-upload
    let editRemoveImageIds = new Set();
    let editRemoveVideo = false;

    const esc = (s) => String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    const fmtNum = (n) => new Intl.NumberFormat('fa-IR').format(Number(n) || 0);
    const fmtDate = (d) => {
        if (!d) return '-';
        try {
            return new Date(d).toLocaleDateString('fa-IR', { year: 'numeric', month: '2-digit', day: '2-digit' });
        } catch {
            return String(d).slice(0, 10);
        }
    };

    async function api(url, options = {}) {
        const headers = new Headers(options.headers || {});
        if (token) headers.set('Authorization', 'Bearer ' + token);
        const res = await fetch(url, { ...options, headers });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            throw new Error(data.message || data.error || 'خطا در ارتباط با سرور');
        }
        return data;
    }

    // --- Tab Switching ---
    function initTabs() {
        const buttons = document.querySelectorAll('.admin-nav-btn[data-tab]');
        const panels = document.querySelectorAll('.admin-tab-panel');
        buttons.forEach((btn) => {
            btn.addEventListener('click', () => {
                const target = btn.getAttribute('data-tab');
                buttons.forEach((b) => b.classList.toggle('active', b === btn));
                panels.forEach((p) => p.classList.toggle('active', p.id === 'tab-' + target));
            });
        });
    }

    // --- Stats ---
    async function loadStats() {
        try {
            const s = await api('/api/admin/stats');
            document.getElementById('stat-products').textContent = fmtNum(s.products);
            document.getElementById('stat-categories').textContent = `${fmtNum(s.categories)} / ${fmtNum(s.subcategories)}`;
            document.getElementById('stat-pending-cw').textContent = fmtNum(s.pendingCoworkers);
            document.getElementById('stat-users').textContent = fmtNum(s.users);

            document.getElementById('badge-products').textContent = fmtNum(s.products);
            document.getElementById('badge-categories').textContent = fmtNum(s.categories);
            document.getElementById('badge-pending-cw').textContent = fmtNum(s.pendingCoworkers);
            document.getElementById('badge-users').textContent = fmtNum(s.users);
        } catch (err) {
            console.error('Stats error:', err);
        }
    }

    // --- Categories & Subcategories ---
    async function loadCategories() {
        categoriesData = await api('/api/categories');
        renderCategorySelects();
        renderCategoriesGrid();
    }

    function populateSubcategorySelect(categoryId, selectEl, selectedSubId = '') {
        if (!selectEl) return;
        const cat = categoriesData.find((c) => String(c.id) === String(categoryId));
        const subs = cat && Array.isArray(cat.subcategories) ? cat.subcategories : [];
        if (!cat) {
            selectEl.innerHTML = '<option value="">ابتدا دسته‌بندی را انتخاب کنید</option>';
            return;
        }
        if (!subs.length) {
            selectEl.innerHTML = '<option value="">بدون زیرمجموعه (قابل افزودن در بخش دسته‌بندی‌ها)</option>';
            return;
        }
        selectEl.innerHTML = '<option value="">بدون زیرمجموعه (انتخابی)</option>' +
            subs.map((s) => `<option value="${s.id}" ${String(s.id) === String(selectedSubId) ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
    }

    function renderCategorySelects() {
        const prodCat = document.getElementById('prodCategory');
        const filterCat = document.getElementById('admin-product-cat-filter');
        const editCat = document.getElementById('editProdCategory');

        const opts = '<option value="">انتخاب دسته‌بندی...</option>' +
            categoriesData.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('');

        if (prodCat) {
            const prev = prodCat.value;
            prodCat.innerHTML = opts;
            if (prev) prodCat.value = prev;
            populateSubcategorySelect(prodCat.value, document.getElementById('prodSubcategory'));
        }
        if (filterCat) {
            const prev = filterCat.value;
            filterCat.innerHTML = '<option value="">همه دسته‌بندی‌ها</option>' +
                categoriesData.map((c) => `<option value="${esc(c.slug)}">${esc(c.name)}</option>`).join('');
            filterCat.value = prev;
        }
        if (editCat) {
            editCat.innerHTML = opts;
        }
    }

    function renderCategoriesGrid() {
        const grid = document.getElementById('admin-categories-grid');
        if (!grid) return;

        if (!categoriesData.length) {
            grid.innerHTML = '<p style="color:var(--text-muted)">هیچ دسته‌بندی ثبت نشده است.</p>';
            return;
        }

        grid.innerHTML = categoriesData.map((cat) => {
            const subs = Array.isArray(cat.subcategories) ? cat.subcategories : [];
            const subHtml = subs.length
                ? subs.map((s) => `
                    <span class="subcat-admin-chip">
                        <span>${esc(s.name)}</span>
                        <button type="button" title="تغییر نام زیرمجموعه" data-rename-sub="${s.id}" data-sub-name="${esc(s.name)}"><i class="fas fa-pen"></i></button>
                        <button type="button" title="حذف زیرمجموعه" data-del-sub="${s.id}" data-sub-name="${esc(s.name)}"><i class="fas fa-times"></i></button>
                    </span>
                `).join('')
                : '<span style="font-size:12px;color:var(--text-light)">هنوز زیرمجموعه‌ای اضافه نشده</span>';

            return `
                <div class="cat-admin-box">
                    <div class="cat-admin-top">
                        <div class="cat-admin-icon"><i class="fas ${esc(cat.icon || 'fa-layer-group')}"></i></div>
                        <div class="cat-admin-title">
                            <strong>${esc(cat.name)}</strong>
                            <small>${fmtNum(cat.product_count)} محصول • /category/${esc(cat.slug)}.html</small>
                        </div>
                        <div class="cat-admin-actions">
                            <button type="button" class="mini-icon-btn edit" title="تغییر نام دسته‌بندی" data-edit-cat="${cat.id}">
                                <i class="fas fa-pen"></i>
                            </button>
                            <button type="button" class="mini-icon-btn del" title="حذف دسته‌بندی" data-del-cat="${cat.id}" data-cat-name="${esc(cat.name)}">
                                <i class="fas fa-trash"></i>
                            </button>
                        </div>
                    </div>

                    <div class="subcat-chip-list">${subHtml}</div>

                    <form class="add-sub-inline" data-add-sub-form="${cat.id}">
                        <input type="text" placeholder="نام زیرمجموعه جدید (مثلاً دل)..." required>
                        <button type="submit"><i class="fas fa-plus"></i> افزودن</button>
                    </form>
                </div>
            `;
        }).join('');

        // Bind inline add subcategory forms
        grid.querySelectorAll('[data-add-sub-form]').forEach((form) => {
            form.addEventListener('submit', async (e) => {
                e.preventDefault();
                const catId = form.getAttribute('data-add-sub-form');
                const input = form.querySelector('input');
                const name = input.value.trim();
                if (!name) return;
                try {
                    const res = await api(`/api/admin/categories/${catId}/subcategories`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ name })
                    });
                    window.showNotification(res.message, 'success');
                    await Promise.all([loadCategories(), loadStats()]);
                } catch (err) {
                    window.showNotification(err.message, 'error');
                }
            });
        });

        // Bind edit category modal
        grid.querySelectorAll('[data-edit-cat]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const cat = categoriesData.find((c) => String(c.id) === btn.getAttribute('data-edit-cat'));
                if (!cat) return;
                document.getElementById('renameCatId').value = cat.id;
                document.getElementById('renameCatName').value = cat.name;
                document.getElementById('renameCatIcon').value = cat.icon || 'fa-layer-group';
                document.getElementById('renameCatImage').value = '';
                document.getElementById('rename-cat-modal').classList.remove('hidden');
            });
        });

        // Bind delete category
        grid.querySelectorAll('[data-del-cat]').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const id = btn.getAttribute('data-del-cat');
                const name = btn.getAttribute('data-cat-name');
                if (!confirm(`آیا از حذف دسته‌بندی «${name}» و زیرمجموعه‌های آن مطمئن هستید؟`)) return;
                try {
                    await api(`/api/admin/categories/${id}`, { method: 'DELETE' });
                    window.showNotification('دسته‌بندی حذف شد.', 'success');
                    await Promise.all([loadCategories(), loadStats()]);
                } catch (err) {
                    window.showNotification(err.message, 'error');
                }
            });
        });

        // Bind rename subcategory
        grid.querySelectorAll('[data-rename-sub]').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const id = btn.getAttribute('data-rename-sub');
                const oldName = btn.getAttribute('data-sub-name');
                const newName = prompt('نام جدید زیرمجموعه را وارد کنید:', oldName);
                if (!newName || !newName.trim() || newName.trim() === oldName) return;
                try {
                    await api(`/api/admin/subcategories/${id}`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ name: newName.trim() })
                    });
                    window.showNotification('نام زیرمجموعه تغییر کرد.', 'success');
                    await loadCategories();
                } catch (err) {
                    window.showNotification(err.message, 'error');
                }
            });
        });

        // Bind delete subcategory
        grid.querySelectorAll('[data-del-sub]').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const id = btn.getAttribute('data-del-sub');
                const name = btn.getAttribute('data-sub-name');
                if (!confirm(`زیرمجموعه «${name}» حذف شود؟`)) return;
                try {
                    await api(`/api/admin/subcategories/${id}`, { method: 'DELETE' });
                    window.showNotification('زیرمجموعه حذف شد.', 'success');
                    await Promise.all([loadCategories(), loadStats()]);
                } catch (err) {
                    window.showNotification(err.message, 'error');
                }
            });
        });
    }

    // --- Multi-Image Picker for New Product ---
    function renderSelectedImagesPreview() {
        const container = document.getElementById('prod-images-preview');
        if (!container) return;
        container.innerHTML = '';
        selectedProductImages.forEach((file, idx) => {
            const url = URL.createObjectURL(file);
            const card = document.createElement('div');
            card.className = 'preview-thumb-card';
            card.innerHTML = `
                <img src="${url}" alt="پیش‌نمایش">
                ${idx === 0 ? '<span class="cover-tag">تصویر اصلی</span>' : ''}
                <button type="button" class="remove-thumb-btn" title="حذف تصویر" data-rm-idx="${idx}"><i class="fas fa-times"></i></button>
            `;
            card.querySelector('.remove-thumb-btn').addEventListener('click', () => {
                selectedProductImages.splice(idx, 1);
                renderSelectedImagesPreview();
            });
            container.appendChild(card);
        });
    }

    function initMediaPickers() {
        const dropzone = document.getElementById('prod-images-dropzone');
        const fileInput = document.getElementById('prodImagesInput');
        if (dropzone && fileInput) {
            dropzone.addEventListener('click', () => fileInput.click());
            fileInput.addEventListener('change', () => {
                Array.from(fileInput.files || []).forEach((f) => {
                    if (f.type.startsWith('image/')) selectedProductImages.push(f);
                });
                fileInput.value = '';
                renderSelectedImagesPreview();
            });
            dropzone.addEventListener('dragover', (e) => {
                e.preventDefault();
                dropzone.classList.add('dragover');
            });
            dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
            dropzone.addEventListener('drop', (e) => {
                e.preventDefault();
                dropzone.classList.remove('dragover');
                Array.from(e.dataTransfer.files || []).forEach((f) => {
                    if (f.type.startsWith('image/')) selectedProductImages.push(f);
                });
                renderSelectedImagesPreview();
            });
        }

        const videoInput = document.getElementById('prodVideo');
        const videoPreview = document.getElementById('prod-video-preview');
        if (videoInput && videoPreview) {
            videoInput.addEventListener('change', () => {
                const file = videoInput.files && videoInput.files[0];
                if (!file) {
                    videoPreview.innerHTML = '';
                    return;
                }
                const url = URL.createObjectURL(file);
                videoPreview.innerHTML = `
                    <div class="video-preview-wrap">
                        <video src="${url}" controls muted></video>
                    </div>
                `;
            });
        }
    }

    // --- Products List & CRUD ---
    async function loadProducts() {
        productsData = await api('/api/products?limit=100');
        renderProductsTable();
    }

    function renderProductsTable() {
        const tbody = document.getElementById('admin-products-tbody');
        if (!tbody) return;
        const q = (document.getElementById('admin-product-search')?.value || '').trim().toLowerCase();
        const catFilter = document.getElementById('admin-product-cat-filter')?.value || '';

        const filtered = productsData.filter((p) => {
            if (catFilter && p.category_slug !== catFilter) return false;
            if (q) {
                const hay = `${p.name || ''} ${p.category_name || ''} ${p.subcategory_name || ''}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });

        if (!filtered.length) {
            tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:26px;color:var(--text-muted)">محصولی یافت نشد.</td></tr>';
            return;
        }

        tbody.innerHTML = filtered.map((p) => {
            const img = p.image_path || '/images/placeholder.png';
            const imgCount = Array.isArray(p.images) ? p.images.length : 0;
            return `
                <tr>
                    <td><img src="${esc(img)}" alt="" style="width:52px;height:52px;object-fit:contain;border-radius:10px;background:#fff;padding:3px;border:1px solid var(--border)"></td>
                    <td>
                        <strong>${esc(p.name)}</strong>
                        <div><a href="/product.html?id=${p.id}" target="_blank" style="font-size:11.5px;color:var(--primary)">مشاهده صفحه محصول <i class="fas fa-arrow-up-left-from-square"></i></a></div>
                    </td>
                    <td>
                        <span class="tag-chip">${esc(p.category_name || p.category_slug)}</span>
                        ${p.subcategory_name ? `<span class="tag-chip sub">${esc(p.subcategory_name)}</span>` : ''}
                    </td>
                    <td style="font-weight:800;white-space:nowrap">${fmtNum(p.price)} تومان</td>
                    <td><span class="status-pill verified">${fmtNum(p.stock)} عدد</span></td>
                    <td style="font-size:12px;color:var(--text-muted)">
                        <div><i class="fas fa-images" style="color:var(--accent-blue)"></i> ${fmtNum(imgCount)} عکس</div>
                        ${p.video_path ? '<div style="color:var(--primary)"><i class="fas fa-video"></i> دارای ویدیو</div>' : ''}
                    </td>
                    <td>
                        <div style="display:flex;gap:6px;flex-wrap:wrap">
                            <button type="button" class="btn-action edit" data-edit-prod="${p.id}"><i class="fas fa-pen"></i> ویرایش</button>
                            <button type="button" class="btn-action delete" data-del-prod="${p.id}" data-prod-name="${esc(p.name)}"><i class="fas fa-trash"></i> حذف</button>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');

        tbody.querySelectorAll('[data-edit-prod]').forEach((btn) => {
            btn.addEventListener('click', () => openEditProductModal(btn.getAttribute('data-edit-prod')));
        });
        tbody.querySelectorAll('[data-del-prod]').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const id = btn.getAttribute('data-del-prod');
                const name = btn.getAttribute('data-prod-name');
                if (!confirm(`آیا از حذف محصول «${name}» مطمئن هستید؟`)) return;
                try {
                    await api(`/api/admin/products/${id}`, { method: 'DELETE' });
                    window.showNotification('محصول حذف شد.', 'success');
                    await Promise.all([loadProducts(), loadCategories(), loadStats()]);
                } catch (err) {
                    window.showNotification(err.message, 'error');
                }
            });
        });
    }

    function openEditProductModal(productId) {
        const prod = productsData.find((p) => String(p.id) === String(productId));
        if (!prod) return;
        editRemoveImageIds = new Set();
        editRemoveVideo = false;

        document.getElementById('editProdId').value = prod.id;
        document.getElementById('editProdName').value = prod.name || '';
        document.getElementById('editProdPrice').value = prod.price || 0;
        document.getElementById('editProdStock').value = prod.stock ?? 0;
        document.getElementById('editProdDesc').value = prod.description || '';
        document.getElementById('editProdNewImages').value = '';
        document.getElementById('editProdVideo').value = '';

        const catSel = document.getElementById('editProdCategory');
        const subSel = document.getElementById('editProdSubcategory');
        const matchedCat = categoriesData.find((c) => String(c.id) === String(prod.category_id) || c.slug === prod.category_slug);
        catSel.value = matchedCat ? matchedCat.id : '';
        populateSubcategorySelect(catSel.value, subSel, prod.subcategory_id || '');

        const existingWrap = document.getElementById('edit-existing-images');
        const imgs = Array.isArray(prod.images) ? prod.images.filter((i) => i.id) : [];
        existingWrap.innerHTML = imgs.length
            ? imgs.map((img) => `
                <div class="preview-thumb-card" data-existing-img="${img.id}">
                    <img src="${esc(img.image_path)}" alt="">
                    <button type="button" class="remove-thumb-btn" title="حذف این تصویر"><i class="fas fa-times"></i></button>
                </div>
            `).join('')
            : '<small style="color:var(--text-light)">تصویری ثبت نشده</small>';

        existingWrap.querySelectorAll('.preview-thumb-card').forEach((card) => {
            card.querySelector('.remove-thumb-btn')?.addEventListener('click', () => {
                editRemoveImageIds.add(Number(card.getAttribute('data-existing-img')));
                card.remove();
            });
        });

        const videoStatus = document.getElementById('edit-video-status');
        if (prod.video_path) {
            videoStatus.innerHTML = `ویدیوی فعلی ثبت شده است. <button type="button" id="btn-remove-existing-video" style="border:0;background:var(--danger-soft);color:var(--danger);padding:2px 8px;border-radius:6px;font-weight:700;margin-right:8px">حذف ویدیو</button>`;
            document.getElementById('btn-remove-existing-video')?.addEventListener('click', () => {
                editRemoveVideo = true;
                videoStatus.textContent = 'ویدیوی فعلی پس از ذخیره حذف خواهد شد.';
            });
        } else {
            videoStatus.textContent = 'ویدیویی ثبت نشده است.';
        }

        document.getElementById('edit-product-modal').classList.remove('hidden');
    }

    // --- Co-workers Management ---
    async function loadCoworkers() {
        const tbody = document.getElementById('admin-coworkers-tbody');
        if (!tbody) return;
        const rows = await api('/api/admin/coworkers');
        if (!rows.length) {
            tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:26px;color:var(--text-muted)">هیچ همکاری ثبت‌نام نکرده است.</td></tr>';
            return;
        }
        tbody.innerHTML = rows.map((cw) => `
            <tr>
                <td><strong>${esc(cw.firstname)} ${esc(cw.lastname)}</strong></td>
                <td dir="ltr" style="text-align:right">${esc(cw.username)}</td>
                <td dir="ltr" style="text-align:right">${esc(cw.phone)}</td>
                <td dir="ltr" style="text-align:right">${esc(cw.email)}</td>
                <td>${esc(cw.company_address)}</td>
                <td>${fmtDate(cw.created_at)}</td>
                <td>
                    ${cw.verified
                        ? '<span class="status-pill verified"><i class="fas fa-check-circle"></i> تایید شده</span>'
                        : '<span class="status-pill pending"><i class="fas fa-hourglass-half"></i> در انتظار تایید</span>'}
                </td>
                <td>
                    <div style="display:flex;gap:6px;flex-wrap:wrap">
                        ${!cw.verified
                            ? `<button type="button" class="btn-action approve" data-verify-cw="${cw.id}"><i class="fas fa-check"></i> تایید حساب</button>`
                            : `<button type="button" class="btn-action revoke" data-unverify-cw="${cw.id}"><i class="fas fa-pause"></i> تعلیق</button>`}
                        <button type="button" class="btn-action delete" data-del-cw="${cw.id}" data-cw-name="${esc(cw.firstname + ' ' + cw.lastname)}"><i class="fas fa-trash"></i> حذف</button>
                    </div>
                </td>
            </tr>
        `).join('');

        tbody.querySelectorAll('[data-verify-cw]').forEach((btn) => {
            btn.addEventListener('click', async () => {
                try {
                    const res = await api(`/api/admin/coworkers/verify/${btn.getAttribute('data-verify-cw')}`, { method: 'PUT' });
                    window.showNotification(res.message, 'success');
                    await Promise.all([loadCoworkers(), loadStats()]);
                } catch (err) {
                    window.showNotification(err.message, 'error');
                }
            });
        });

        tbody.querySelectorAll('[data-unverify-cw]').forEach((btn) => {
            btn.addEventListener('click', async () => {
                try {
                    const res = await api(`/api/admin/coworkers/unverify/${btn.getAttribute('data-unverify-cw')}`, { method: 'PUT' });
                    window.showNotification(res.message, 'info');
                    await Promise.all([loadCoworkers(), loadStats()]);
                } catch (err) {
                    window.showNotification(err.message, 'error');
                }
            });
        });

        tbody.querySelectorAll('[data-del-cw]').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const name = btn.getAttribute('data-cw-name');
                if (!confirm(`درخواست/حساب همکار «${name}» حذف شود؟`)) return;
                try {
                    await api(`/api/admin/coworkers/${btn.getAttribute('data-del-cw')}`, { method: 'DELETE' });
                    window.showNotification('همکار حذف شد.', 'success');
                    await Promise.all([loadCoworkers(), loadStats()]);
                } catch (err) {
                    window.showNotification(err.message, 'error');
                }
            });
        });
    }

    // --- Regular Users List ---
    async function loadUsers() {
        const tbody = document.getElementById('admin-users-tbody');
        if (!tbody) return;
        const rows = await api('/api/users');
        if (!rows.length) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:24px">کاربری ثبت نشده است.</td></tr>';
            return;
        }
        tbody.innerHTML = rows.map((u) => `
            <tr>
                <td><strong>${esc(u.firstname)} ${esc(u.lastname || '')}</strong></td>
                <td dir="ltr" style="text-align:right">${esc(u.username)}</td>
                <td dir="ltr" style="text-align:right">${esc(u.phone || '-')}</td>
                <td>${u.isAdmin ? '<span class="status-pill verified">مدیر سیستم</span>' : '<span class="tag-chip">کاربر عادی</span>'}</td>
                <td>${fmtDate(u.created_at)}</td>
                <td>
                    ${u.isAdmin ? '-' : `<button type="button" class="btn-action delete" data-del-user="${u.id}"><i class="fas fa-trash"></i> حذف</button>`}
                </td>
            </tr>
        `).join('');

        tbody.querySelectorAll('[data-del-user]').forEach((btn) => {
            btn.addEventListener('click', async () => {
                if (!confirm('این کاربر حذف شود؟')) return;
                try {
                    await api(`/api/admin/users/${btn.getAttribute('data-del-user')}`, { method: 'DELETE' });
                    window.showNotification('کاربر حذف شد.', 'success');
                    await Promise.all([loadUsers(), loadStats()]);
                } catch (err) {
                    window.showNotification(err.message, 'error');
                }
            });
        });
    }

    // --- Bind Forms ---
    function bindForms() {
        // Dynamic Subcategory change on Add Product
        document.getElementById('prodCategory')?.addEventListener('change', (e) => {
            populateSubcategorySelect(e.target.value, document.getElementById('prodSubcategory'));
        });
        document.getElementById('editProdCategory')?.addEventListener('change', (e) => {
            populateSubcategorySelect(e.target.value, document.getElementById('editProdSubcategory'));
        });

        // Add Product Form
        const prodForm = document.getElementById('add-product-form');
        const prodAlert = document.getElementById('product-form-alert');
        const prodBtn = document.getElementById('submitProductBtn');

        prodForm?.addEventListener('submit', async (e) => {
            e.preventDefault();
            prodAlert.className = 'form-alert';

            const name = document.getElementById('prodName').value.trim();
            const price = document.getElementById('prodPrice').value;
            const categoryId = document.getElementById('prodCategory').value;
            const subcategoryId = document.getElementById('prodSubcategory').value;
            const stock = document.getElementById('prodStock').value;
            const description = document.getElementById('prodDescription').value.trim();
            const videoFile = document.getElementById('prodVideo').files[0];

            if (!name || !price || !categoryId) {
                prodAlert.textContent = 'لطفاً اسم محصول، دسته‌بندی و قیمت را وارد کنید.';
                prodAlert.className = 'form-alert error';
                return;
            }

            const fd = new FormData();
            fd.append('name', name);
            fd.append('price', price);
            fd.append('category_id', categoryId);
            if (subcategoryId) fd.append('subcategory_id', subcategoryId);
            fd.append('stock', stock || '0');
            fd.append('description', description);
            selectedProductImages.forEach((f) => fd.append('images', f));
            if (videoFile) fd.append('video', videoFile);

            prodBtn.disabled = true;
            prodBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> در حال ثبت و آپلود...';

            try {
                const res = await api('/api/admin/products', { method: 'POST', body: fd });
                prodAlert.textContent = res.message;
                prodAlert.className = 'form-alert success';
                window.showNotification(res.message, 'success');
                prodForm.reset();
                selectedProductImages = [];
                renderSelectedImagesPreview();
                document.getElementById('prod-video-preview').innerHTML = '';
                populateSubcategorySelect('', document.getElementById('prodSubcategory'));
                await Promise.all([loadProducts(), loadCategories(), loadStats()]);
            } catch (err) {
                prodAlert.textContent = err.message;
                prodAlert.className = 'form-alert error';
            } finally {
                prodBtn.disabled = false;
                prodBtn.innerHTML = '<i class="fas fa-check-circle"></i> اتمام و ثبت محصول';
            }
        });

        document.getElementById('resetProductFormBtn')?.addEventListener('click', () => {
            prodForm.reset();
            selectedProductImages = [];
            renderSelectedImagesPreview();
            document.getElementById('prod-video-preview').innerHTML = '';
            prodAlert.className = 'form-alert';
        });

        // Edit Product Form
        document.getElementById('edit-product-form')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const id = document.getElementById('editProdId').value;
            const fd = new FormData();
            fd.append('name', document.getElementById('editProdName').value.trim());
            fd.append('category_id', document.getElementById('editProdCategory').value);
            fd.append('subcategory_id', document.getElementById('editProdSubcategory').value);
            fd.append('price', document.getElementById('editProdPrice').value);
            fd.append('stock', document.getElementById('editProdStock').value);
            fd.append('description', document.getElementById('editProdDesc').value);
            if (editRemoveImageIds.size) {
                fd.append('remove_image_ids', JSON.stringify(Array.from(editRemoveImageIds)));
            }
            if (editRemoveVideo) fd.append('remove_video', '1');
            Array.from(document.getElementById('editProdNewImages').files || []).forEach((f) => fd.append('images', f));
            const newVid = document.getElementById('editProdVideo').files[0];
            if (newVid) fd.append('video', newVid);

            try {
                const res = await api(`/api/admin/products/${id}`, { method: 'PUT', body: fd });
                window.showNotification(res.message, 'success');
                document.getElementById('edit-product-modal').classList.add('hidden');
                await Promise.all([loadProducts(), loadCategories()]);
            } catch (err) {
                window.showNotification(err.message, 'error');
            }
        });

        // Add Category Form
        document.getElementById('add-category-form')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            try {
                const res = await api('/api/admin/categories', { method: 'POST', body: fd });
                window.showNotification(res.message, 'success');
                e.target.reset();
                await Promise.all([loadCategories(), loadStats()]);
            } catch (err) {
                window.showNotification(err.message, 'error');
            }
        });

        // Rename Category Form
        document.getElementById('rename-cat-form')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const id = document.getElementById('renameCatId').value;
            const fd = new FormData();
            fd.append('name', document.getElementById('renameCatName').value.trim());
            fd.append('icon', document.getElementById('renameCatIcon').value);
            const img = document.getElementById('renameCatImage').files[0];
            if (img) fd.append('image', img);

            try {
                const res = await api(`/api/admin/categories/${id}`, { method: 'PUT', body: fd });
                window.showNotification(res.message, 'success');
                document.getElementById('rename-cat-modal').classList.add('hidden');
                await Promise.all([loadCategories(), loadProducts()]);
            } catch (err) {
                window.showNotification(err.message, 'error');
            }
        });

        // Product Table Filters
        document.getElementById('admin-product-search')?.addEventListener('input', renderProductsTable);
        document.getElementById('admin-product-cat-filter')?.addEventListener('change', renderProductsTable);

        // Add Service Form
        document.getElementById('add-service-form')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            try {
                const res = await api('/api/admin/services', { method: 'POST', body: new FormData(e.target) });
                window.showNotification(res.message, 'success');
                e.target.reset();
                await loadStats();
            } catch (err) {
                window.showNotification(err.message, 'error');
            }
        });

        // Add Software Form
        document.getElementById('add-software-form')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            try {
                const res = await api('/api/admin/software', { method: 'POST', body: new FormData(e.target) });
                window.showNotification(res.message, 'success');
                e.target.reset();
                await loadStats();
            } catch (err) {
                window.showNotification(err.message, 'error');
            }
        });

        // Close Modals
        const editModal = document.getElementById('edit-product-modal');
        document.getElementById('close-edit-product-modal')?.addEventListener('click', () => editModal.classList.add('hidden'));
        document.getElementById('cancel-edit-product-btn')?.addEventListener('click', () => editModal.classList.add('hidden'));
        editModal?.addEventListener('click', (e) => { if (e.target === editModal) editModal.classList.add('hidden'); });

        const renameModal = document.getElementById('rename-cat-modal');
        document.getElementById('close-rename-cat-modal')?.addEventListener('click', () => renameModal.classList.add('hidden'));
        renameModal?.addEventListener('click', (e) => { if (e.target === renameModal) renameModal.classList.add('hidden'); });

        document.getElementById('admin-logout-btn')?.addEventListener('click', () => window.logout());
    }

    // --- Boot ---
    document.addEventListener('DOMContentLoaded', async () => {
        token = localStorage.getItem('rayan_app_token') || localStorage.getItem('rayan_mehr_token');
        if (!token) {
            window.location.href = '/login-co-worker.html';
            return;
        }
        try {
            const me = await api('/api/me');
            if (!me.user || !me.user.isAdmin) {
                alert('دسترسی به پنل مدیریت فقط برای ادمین مجاز است.');
                window.location.href = '/';
                return;
            }
            document.getElementById('admin-welcome-name').textContent = `خوش آمدید، ${me.user.firstname || me.user.username}`;
        } catch {
            window.location.href = '/login-co-worker.html';
            return;
        }

        initTabs();
        initMediaPickers();
        bindForms();

        await Promise.all([
            loadStats(),
            loadCategories(),
            loadProducts(),
            loadCoworkers(),
            loadUsers()
        ]);
    });
})();
