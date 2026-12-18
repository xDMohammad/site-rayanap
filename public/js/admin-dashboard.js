// --- Modern Edit Modal Logic ---
const editModal = document.getElementById('edit-item-modal');
const editForm = document.getElementById('edit-item-form');
const closeEditModalBtn = document.getElementById('close-edit-modal');
const editItemImageInput = document.getElementById('editItemImage');
const editItemImagePreview = document.getElementById('editItemImagePreview');
const editItemImagePreviewContainer = document.getElementById('editItemImagePreviewContainer');
const editItemFormMessage = document.getElementById('edit-item-form-message');
let currentEditItem = null;

function openEditModal(item) {
  currentEditItem = item;
  editForm.reset();
  editItemFormMessage.textContent = '';
  document.getElementById('edit-modal-title').textContent = `ویرایش ${item.type === 'product' ? 'محصول' : 'خدمت'}`;
  document.getElementById('editItemName').value = item.name || '';
  document.getElementById('editItemDescription').value = item.description || '';
  document.getElementById('editItemPrice').value = item.price || '';
  document.getElementById('editItemQuantity').value = item.quantity !== null && item.quantity !== undefined ? item.quantity : (item.stock !== null && item.stock !== undefined ? item.stock : '');
  if (item.image_path) {
    editItemImagePreview.src = item.image_path;
    editItemImagePreview.style.display = 'block';
  } else {
    editItemImagePreview.src = '';
    editItemImagePreview.style.display = 'none';
  }
  editModal.classList.remove('hidden');
}

function closeEditModal() {
  editModal.classList.add('hidden');
  currentEditItem = null;
}

if (closeEditModalBtn) closeEditModalBtn.onclick = closeEditModal;
if (editModal) editModal.addEventListener('click', (e) => {
  if (e.target === editModal) closeEditModal();
});

if (editItemImageInput) {
  editItemImageInput.addEventListener('change', function() {
    if (this.files && this.files[0]) {
      const reader = new FileReader();
      reader.onload = function(e) {
        editItemImagePreview.src = e.target.result;
        editItemImagePreview.style.display = 'block';
      };
      reader.readAsDataURL(this.files[0]);
    } else {
      editItemImagePreview.src = '';
      editItemImagePreview.style.display = 'none';
    }
  });
}

// Attach to all edit buttons in the all-items table (after table is loaded)
window.attachEditButtons = function(items) {
  document.querySelectorAll('#all-items-table .btn-secondary').forEach(button => {
    button.addEventListener('click', (e) => {
      const id = e.target.dataset.id;
      const type = e.target.dataset.type;
      const item = items.find(i => i.id == id && i.type === type);
      if (item) openEditModal(item);
    });
  });
};

// Handle edit form submit
if (editForm) {
  editForm.onsubmit = async function(e) {
    e.preventDefault();
    if (!currentEditItem) return;
    editItemFormMessage.textContent = '';
    const formData = new FormData();
    formData.append('name', document.getElementById('editItemName').value);
    formData.append('description', document.getElementById('editItemDescription').value);
    formData.append('price', document.getElementById('editItemPrice').value);
    formData.append('quantity', document.getElementById('editItemQuantity').value);
    if (editItemImageInput.files[0]) {
      formData.append('image', editItemImageInput.files[0]);
    }
    const token = localStorage.getItem('rayan_app_token');
    try {
      const res = await fetch(`/api/admin/${currentEditItem.type}s/${currentEditItem.id}`, {
        method: 'PUT',
        headers: { 'Authorization': 'Bearer ' + token },
        body: formData
      });
      if (!res.ok) throw new Error('خطا در ویرایش آیتم');
      editItemFormMessage.style.color = 'green';
      editItemFormMessage.textContent = 'تغییرات با موفقیت ذخیره شد!';
      setTimeout(() => {
        closeEditModal();
        // Reload the all items table
        if (typeof loadAllItems === 'function') loadAllItems();
      }, 1200);
    } catch (err) {
      editItemFormMessage.style.color = 'red';
      editItemFormMessage.textContent = err.message;
    }
  };
} 