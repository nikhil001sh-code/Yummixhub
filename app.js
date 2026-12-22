// Yummix HuB: UI logic (storefront, cart, payment, tracking, admin)
function showToast(msg, type = 'success') {
  const container = document.getElementById('toastContainer');
  const el = document.createElement('div');
  const bg = type === 'error' ? 'bg-brand-red text-white' : 'bg-brand-charcoal text-white';
  el.className = `${bg} px-4 py-2.5 rounded-full text-xs font-bold shadow-lg flex items-center gap-2 animate-fade-up`;
  el.innerHTML = `<i class="fa-solid ${type === 'error' ? 'fa-circle-exclamation' : 'fa-circle-check text-brand-yellow'}"></i><span>${escapeHtml(msg)}</span>`;
  container.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

// --- LOGO RENDERING & UPLOAD ---
function renderLogos() {
  document.querySelectorAll('.js-brand-logo').forEach(el => {
    if (state.customLogoDataUrl) {
      el.innerHTML = `<img src="${state.customLogoDataUrl}" alt="Yummix HuB Logo" class="w-full h-full object-cover" />`;
    } else {
      el.innerHTML = `<img src="${DEFAULT_REAL_LOGO}" alt="Yummix HuB Logo" class="w-full h-full object-cover" />`;
    }
  });
}

function triggerLogoUpload() {
  document.getElementById('globalLogoUploadInput').click();
}

function handleLogoUpload(e) {
  // API: POST /api/admin/logo (multipart) -> {url}
  const file = e.target.files[0];
  if (!file) return;
  if (!file.type || !file.type.startsWith('image/')) {
    showToast('Please select a valid image file (PNG, JPG, WebP).', 'error');
    e.target.value = '';
    return;
  }
  if (file.size > 2 * 1024 * 1024) {
    showToast('Image must be smaller than 2 MB.', 'error');
    e.target.value = '';
    return;
  }
  const reader = new FileReader();
  reader.onload = function(evt) {
    state.customLogoDataUrl = evt.target.result;
    saveState();
    renderLogos();
    showToast('Exact Yummix HuB logo updated everywhere!');
  };
  reader.onerror = function() {
    showToast('Failed to read image file. Please try again.', 'error');
  };
  reader.readAsDataURL(file);
}

function resetLogoToSvg() {
  // API: DELETE /api/admin/logo
  state.customLogoDataUrl = null;
  saveState();
  renderLogos();
  showToast('Reverted to default SVG emblem');
}

// --- VIEW SWITCHING & GLOBAL STATUS ---
function switchView(view) {
  if (view === 'admin' && !isAdminAuthenticated) {
    openAdminLoginModal();
    return;
  }
  state.view = view;
  document.getElementById('customerView').classList.toggle('hidden', view !== 'customer');
  document.getElementById('adminView').classList.toggle('hidden', view !== 'admin');
  const btnCust = document.getElementById('switchCustomerBtn');
  const btnAdmin = document.getElementById('switchAdminBtn');
  if (view === 'customer') {
    btnCust.className = 'px-3 sm:px-4 py-1.5 rounded-full text-xs font-bold transition-all flex items-center gap-1.5 bg-brand-red text-white shadow';
    btnAdmin.className = 'px-3 sm:px-4 py-1.5 rounded-full text-xs font-bold transition-all flex items-center gap-1.5 text-white/80 hover:text-white';
  } else {
    btnAdmin.className = 'px-3 sm:px-4 py-1.5 rounded-full text-xs font-bold transition-all flex items-center gap-1.5 bg-brand-yellow text-brand-charcoal shadow';
    btnCust.className = 'px-3 sm:px-4 py-1.5 rounded-full text-xs font-bold transition-all flex items-center gap-1.5 text-white/80 hover:text-white';
    renderAdminAll();
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// --- ADMIN LOGIN & PASSWORD PROTECTION ---
function openAdminLoginModal() {
  const input = document.getElementById('adminLoginPassword');
  input.value = '';
  input.type = 'password';
  document.getElementById('loginPassEyeIcon').className = 'fa-solid fa-eye text-sm';
  document.getElementById('adminLoginError').classList.add('hidden');
  document.getElementById('adminLoginModal').classList.remove('hidden');
  setTimeout(() => input.focus(), 80);
}

function closeAdminLoginModal() {
  document.getElementById('adminLoginModal').classList.add('hidden');
}

function toggleLoginPasswordVisibility() {
  const input = document.getElementById('adminLoginPassword');
  const icon = document.getElementById('loginPassEyeIcon');
  if (input.type === 'password') {
    input.type = 'text';
    icon.className = 'fa-solid fa-eye-slash text-sm';
  } else {
    input.type = 'password';
    icon.className = 'fa-solid fa-eye text-sm';
  }
}

function handleAdminLogin(e) {
  // API: POST /api/admin/login {password} -> {token}
  e.preventDefault();
  const entered = document.getElementById('adminLoginPassword').value;
  const actualPass = state.adminPassword || 'yummix123';
  if (entered === actualPass) {
    isAdminAuthenticated = true;
    closeAdminLoginModal();
    switchView('admin');
    showToast('Admin Dashboard unlocked!');
  } else {
    document.getElementById('adminLoginError').classList.remove('hidden');
  }
}

function logoutAdmin() {
  isAdminAuthenticated = false;
  switchView('customer');
  showToast('Admin Dashboard locked.');
}

function handleChangePassword(e) {
  // API: POST /api/admin/password {current, next}
  e.preventDefault();
  const cur = document.getElementById('curAdminPass').value;
  const next = document.getElementById('newAdminPass').value;
  const confirm = document.getElementById('confirmAdminPass').value;
  const msg = document.getElementById('changePassMsg');
  const actualPass = state.adminPassword || 'yummix123';

  msg.classList.remove('hidden', 'text-brand-red', 'text-emerald-600');
  if (cur !== actualPass) {
    msg.textContent = 'Current password is incorrect.';
    msg.classList.add('text-brand-red');
    return;
  }
  if (next.length < 4) {
    msg.textContent = 'New password must be at least 4 characters.';
    msg.classList.add('text-brand-red');
    return;
  }
  if (next !== confirm) {
    msg.textContent = 'New password and confirm password do not match.';
    msg.classList.add('text-brand-red');
    return;
  }
  state.adminPassword = next;
  saveState();
  e.target.reset();
  msg.textContent = 'Admin password updated successfully!';
  msg.classList.add('text-emerald-600');
  showToast('Admin password updated!');
}

function switchAdminTab(tab) {
  state.adminTab = tab;
  ['overview', 'orders', 'menu', 'settings'].forEach(t => {
    document.getElementById(`adminTab${t.charAt(0).toUpperCase() + t.slice(1)}`).classList.toggle('hidden', t !== tab);
  });
  document.querySelectorAll('.admin-tab-btn').forEach(btn => {
    btn.className = btn.dataset.adminTab === tab
      ? 'admin-tab-btn px-3 py-2 rounded-lg text-xs font-bold transition-all bg-white text-brand-red shadow-sm whitespace-nowrap'
      : 'admin-tab-btn px-3 py-2 rounded-lg text-xs font-bold transition-all text-slate-600 hover:text-brand-charcoal whitespace-nowrap';
  });
}

function syncStoreStatusUI() {
  const topStatus = document.getElementById('topBarStoreStatus');
  const closedBanner = document.getElementById('storeClosedBanner');
  const adminBtn = document.getElementById('adminStoreToggleBtn');

  if (state.storeOpen) {
    topStatus.className = 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-emerald-500/20 text-emerald-300 border border-emerald-400/40';
    topStatus.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span> STORE OPEN`;
    closedBanner.classList.add('hidden');
    adminBtn.className = 'inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-extrabold transition-all bg-emerald-600 text-white';
    adminBtn.innerHTML = `<span class="w-2 h-2 rounded-full bg-white animate-pulse"></span><span>OPEN</span>`;
  } else {
    topStatus.className = 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-red-500/25 text-red-200 border border-red-400/40';
    topStatus.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-red-400"></span> STORE CLOSED`;
    closedBanner.classList.remove('hidden');
    adminBtn.className = 'inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-extrabold transition-all bg-brand-red text-white';
    adminBtn.innerHTML = `<span class="w-2 h-2 rounded-full bg-white"></span><span>CLOSED</span>`;
  }
  syncCheckoutLock();
}

function toggleStoreOpen() {
  // API: PATCH /api/admin/settings {storeOpen}
  state.storeOpen = !state.storeOpen;
  saveState();
  syncStoreStatusUI();
  renderCustomerMenu();
  showToast(state.storeOpen ? 'Store is now OPEN for orders!' : 'Store is now CLOSED. Checkout disabled.');
}

function setSimulatedLocation(isInside) {
  state.isInsideZone = isInside;
  const inBtn = document.getElementById('simInsideBtn');
  const outBtn = document.getElementById('simOutsideBtn');
  const banner = document.getElementById('geofenceWarningBanner');
  const navBadge = document.getElementById('navbarLocationBadge');

  if (isInside) {
    inBtn.className = 'px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all border-emerald-400 bg-emerald-500/20 text-emerald-300';
    outBtn.className = 'px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all border-white/20 text-white/70 hover:bg-white/10';
    banner.classList.add('hidden');
    navBadge.className = 'hidden lg:flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-pointer';
    navBadge.innerHTML = `<span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span><span>Inside <span class="js-radius-label">${state.deliveryRadiusKm}</span> km Zone</span>`;
  } else {
    outBtn.className = 'px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all border-amber-400 bg-amber-500/20 text-amber-300';
    inBtn.className = 'px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all border-white/20 text-white/70 hover:bg-white/10';
    banner.classList.remove('hidden');
    navBadge.className = 'hidden lg:flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-300 cursor-pointer';
    navBadge.innerHTML = `<span class="w-2 h-2 rounded-full bg-amber-500"></span><span>Outside <span class="js-radius-label">${state.deliveryRadiusKm}</span> km Zone</span>`;
  }
  saveState();
  syncCheckoutLock();
}

function syncCheckoutLock() {
  const lockBox = document.getElementById('checkoutLockMessage');
  const lockText = document.getElementById('checkoutLockText');
  const payBtn = document.getElementById('payNowBtn');
  if (!state.storeOpen) {
    lockBox.classList.remove('hidden');
    lockText.textContent = 'Store is currently closed. Checkout is disabled.';
    payBtn.disabled = true;
  } else if (!state.isInsideZone) {
    lockBox.classList.remove('hidden');
    lockText.textContent = `Outside ${state.deliveryRadiusKm} km delivery zone.`;
    payBtn.disabled = true;
  } else {
    lockBox.classList.add('hidden');
    payBtn.disabled = false;
  }
}

function updateRadiusLabels() {
  document.querySelectorAll('.js-radius-label').forEach(el => el.textContent = state.deliveryRadiusKm);
}

// --- CUSTOMER MENU ---
function renderCategoryTabs() {
  const container = document.getElementById('categoryTabs');
  container.innerHTML = categories.map(cat => `
    <button onclick="selectCategory('${cat}')"
      class="px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-all ${state.selectedCategory === cat ? 'bg-brand-red text-white shadow-sm' : 'bg-white text-slate-600 border border-slate-200 hover:border-brand-red/40'}">
      ${cat}
    </button>
  `).join('');
}

function selectCategory(cat) {
  state.selectedCategory = cat;
  renderCategoryTabs();
  renderCustomerMenu();
}

function renderCustomerMenu() {
  // API: GET /api/menu
  renderFeatured();
  const grid = document.getElementById('menuGrid');
  const items = state.selectedCategory === 'All'
    ? state.menuItems
    : state.menuItems.filter(i => i.category === state.selectedCategory);

  grid.innerHTML = items.map(item => {
    const qty = state.cart[item.id] || 0;
    const savings = item.mrp && item.mrp > item.price ? item.mrp - item.price : 0;
    const safeName = escapeHtml(item.name);
    const safeDesc = escapeHtml(item.desc || '');
    const vegDot = item.veg
      ? `<span class="w-4 h-4 border border-emerald-600 flex items-center justify-center rounded-xs shrink-0"><span class="w-2 h-2 rounded-full bg-emerald-600"></span></span>`
      : `<span class="w-4 h-4 border border-brand-red flex items-center justify-center rounded-xs shrink-0"><span class="w-2 h-2 rounded-full bg-brand-red"></span></span>`;

    return `
      <div class="bg-white rounded-3xl overflow-hidden border border-orange-100 card-shadow flex flex-col group ${!item.inStock ? 'opacity-75' : ''}">
        <div class="relative aspect-[16/10] bg-slate-100 overflow-hidden">
          <img src="${escapeHtml(item.img)}" onerror="this.src='https://placehold.co/600x400/FFF9F2/C62828?text=${encodeURIComponent(item.name)}'"
            class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 ${!item.inStock ? 'grayscale' : ''}" />
          <span class="absolute top-3 left-3 bg-white/95 text-brand-charcoal text-[10px] font-extrabold px-2.5 py-1 rounded-full shadow-xs">${escapeHtml(item.category)}</span>
          ${savings > 0 ? `<span class="absolute top-3 right-3 bg-brand-yellow text-brand-charcoal text-[10px] font-extrabold px-2.5 py-1 rounded-full shadow-xs">SAVE ₹${savings}</span>` : ''}
          ${!item.inStock ? `<div class="absolute inset-0 bg-black/50 flex items-center justify-center"><span class="bg-brand-charcoal text-white text-xs font-extrabold px-4 py-1.5 rounded-full uppercase">Out of Stock</span></div>` : ''}
        </div>
        <div class="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
          <div>
            <div class="flex items-center gap-2">${vegDot}<h3 class="font-display font-extrabold text-base text-brand-charcoal leading-tight">${safeName}</h3></div>
            <p class="text-xs text-brand-muted mt-1.5 line-clamp-2">${safeDesc}</p>
          </div>
          <div class="flex items-center justify-between pt-2 border-t border-slate-100">
            <div>
              <span class="font-display font-extrabold text-lg text-brand-charcoal">₹${item.price}</span>
              ${item.mrp && item.mrp > item.price ? `<span class="text-xs text-slate-400 line-through ml-1.5">₹${item.mrp}</span>` : ''}
            </div>
            ${!item.inStock ? `<span class="text-xs font-bold text-slate-400">Unavailable</span>` :
              !state.storeOpen ? `<span class="text-[11px] font-bold text-brand-red">Store Closed</span>` :
              qty === 0 ? `<button onclick="addToCart(${item.id})" class="bg-brand-yellow hover:bg-brand-yellowDark text-brand-charcoal font-extrabold text-xs px-4 py-2 rounded-full transition-all active:scale-95">+ Add</button>` :
              `<div class="flex items-center gap-2 bg-brand-red text-white rounded-full px-2 py-1">
                <button onclick="updateCartQty(${item.id}, -1)" class="w-6 h-6 rounded-full hover:bg-white/20 font-bold">-</button>
                <span class="text-xs font-extrabold min-w-[16px] text-center">${qty}</span>
                <button onclick="updateCartQty(${item.id}, 1)" class="w-6 h-6 rounded-full hover:bg-white/20 font-bold">+</button>
              </div>`}
          </div>
        </div>
      </div>`;
  }).join('');
}

// --- CART & COUPONS ---
function getCartTotals() {
  let subtotal = 0, count = 0;
  Object.entries(state.cart).forEach(([id, qty]) => {
    const item = state.menuItems.find(i => i.id === Number(id) && i.inStock);
    if (item && qty > 0) { subtotal += item.price * qty; count += qty; }
  });
  const minOrder = state.appliedCoupon ? (state.appliedCoupon.minOrder || 0) : 0;
  if (state.appliedCoupon && subtotal < minOrder) {
    state.appliedCoupon = null;
  }
  const rawDiscount = state.appliedCoupon ? Math.round(subtotal * (state.appliedCoupon.percent / 100)) : 0;
  const discount = Math.min(subtotal, Math.max(0, rawDiscount));
  const taxable = Math.max(0, subtotal - discount);
  const tax = Math.round(taxable * 0.05);
  return { subtotal, discount, tax, finalTotal: taxable + tax, count };
}

function addToCart(id) {
  if (!state.storeOpen) {
    showToast('Store is currently closed.', 'error');
    return;
  }
  const item = state.menuItems.find(i => i.id === Number(id));
  if (!item || !item.inStock) {
    showToast('Item is out of stock.', 'error');
    return;
  }
  state.cart[id] = (state.cart[id] || 0) + 1;
  saveState();
  syncCartUI();
  showToast('Added to cart');
}

function quickAddCombo() {
  if (!state.storeOpen) {
    showToast('Store is currently closed.', 'error');
    return;
  }
  const c = state.menuItems.find(i => i.category === 'Combos' && i.inStock) || state.menuItems.find(i => i.inStock);
  if (c) { addToCart(c.id); openCartDrawer(); }
}

function updateCartQty(id, delta) {
  if (!state.cart[id]) return;
  state.cart[id] = Math.max(0, state.cart[id] + delta);
  if (state.cart[id] <= 0) delete state.cart[id];
  const prevCoupon = state.appliedCoupon;
  const { subtotal } = getCartTotals();
  if (prevCoupon && prevCoupon.minOrder && subtotal < prevCoupon.minOrder) {
    state.appliedCoupon = null;
    showToast(`Coupon ${prevCoupon.code} removed (min order ₹${prevCoupon.minOrder}).`, 'error');
  }
  saveState();
  syncCartUI();
}

function applyCoupon() {
  // API: POST /api/coupons/validate {code, subtotal}
  const code = document.getElementById('couponInput').value.trim().toUpperCase();
  if (!code) { showToast('Please enter a promo code.', 'error'); return; }
  const found = state.coupons.find(c => c.code === code);
  if (!found) { showToast('Invalid promo code', 'error'); return; }
  const { subtotal } = getCartTotals();
  const minOrder = found.minOrder || 0;
  if (subtotal < minOrder) {
    showToast(`${found.code} requires a minimum order of ₹${minOrder}.`, 'error');
    return;
  }
  state.appliedCoupon = found;
  saveState();
  syncCartUI();
  showToast(`Coupon ${found.code} applied (${found.percent}% OFF)!`);
}

function removeCoupon() {
  state.appliedCoupon = null;
  syncCartUI();
}

function syncCartUI() {
  const { subtotal, discount, tax, finalTotal, count } = getCartTotals();
  document.getElementById('cartCountBadge').textContent = count;
  document.getElementById('cartTotalNavbar').textContent = `₹${subtotal}`;
  document.getElementById('billSubtotal').textContent = `₹${subtotal}`;
  document.getElementById('billDiscount').textContent = `-₹${discount}`;
  document.getElementById('billDiscountRow').classList.toggle('hidden', discount === 0);
  document.getElementById('billTax').textContent = `₹${tax}`;
  document.getElementById('billFinalTotal').textContent = `₹${finalTotal}`;
  document.getElementById('payBtnAmount').textContent = `₹${finalTotal}`;

  const badge = document.getElementById('appliedCouponBadge');
  if (state.appliedCoupon) {
    badge.classList.remove('hidden');
    badge.classList.add('flex');
    document.getElementById('appliedCouponText').textContent = `${state.appliedCoupon.code} (${state.appliedCoupon.percent}% off)`;
  } else {
    badge.classList.add('hidden');
    badge.classList.remove('flex');
  }

  document.getElementById('emptyCartMessage').classList.toggle('hidden', count > 0);
  document.getElementById('cartCheckoutSection').classList.toggle('hidden', count === 0);
  document.getElementById('cartItemsList').innerHTML = Object.entries(state.cart).map(([id, qty]) => {
    const item = state.menuItems.find(i => i.id === Number(id));
    if (!item) return '';
    return `
      <div class="flex items-center justify-between gap-3 p-3 rounded-2xl border border-slate-100 bg-white shadow-xs">
        <div class="min-w-0">
          <p class="font-bold text-sm text-brand-charcoal truncate">${escapeHtml(item.name)}</p>
          <p class="text-xs text-slate-500">₹${item.price} × ${qty} = <span class="font-bold text-brand-charcoal">₹${item.price * qty}</span></p>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <button onclick="updateCartQty(${item.id}, -1)" class="w-7 h-7 rounded-lg bg-slate-100 font-bold text-sm">-</button>
          <span class="text-xs font-extrabold w-4 text-center">${qty}</span>
          <button onclick="updateCartQty(${item.id}, 1)" class="w-7 h-7 rounded-lg bg-brand-red text-white font-bold text-sm">+</button>
        </div>
      </div>`;
  }).join('');
  renderCustomerMenu();
  syncCheckoutLock();
}

function openCartDrawer() {
  document.getElementById('cartDrawerBackdrop').classList.remove('hidden');
  document.getElementById('cartDrawer').classList.remove('hidden');
}
function closeCartDrawer() {
  document.getElementById('cartDrawerBackdrop').classList.add('hidden');
  document.getElementById('cartDrawer').classList.add('hidden');
}

// --- CHECKOUT & PAYMENT ---
function openPaymentModal(e) {
  e.preventDefault();
  if (!state.storeOpen || !state.isInsideZone) return;
  document.getElementById('gatewayAmount').textContent = `₹${getCartTotals().finalTotal}`;
  document.getElementById('paymentModal').classList.remove('hidden');
}
function closePaymentModal() { document.getElementById('paymentModal').classList.add('hidden'); }

function confirmSimulatedPayment() {
  // API: POST /api/orders {items:[{id,qty}], coupon, customer} -> Razorpay order; server recalculates the total; webhook confirms payment
  if (!state.storeOpen) {
    closePaymentModal();
    showToast('Store just closed! Order could not be placed.', 'error');
    return;
  }
  if (!state.isInsideZone) {
    closePaymentModal();
    showToast(`Outside ${state.deliveryRadiusKm} km delivery zone!`, 'error');
    return;
  }
  const { finalTotal, count } = getCartTotals();
  if (count <= 0) {
    closePaymentModal();
    showToast('Your cart is empty.', 'error');
    return;
  }
  const orderId = `YMX-${state.nextOrderNum++}`;
  const custName = document.getElementById('custName').value.trim() || 'Guest';
  const orderedItems = Object.entries(state.cart).map(([id, qty]) => {
    const i = state.menuItems.find(x => x.id === Number(id));
    return { name: i ? i.name : 'Item', qty };
  });
  state.orders.unshift({
    id: orderId,
    customerName: custName,
    phone: document.getElementById('custPhone').value,
    email: document.getElementById('custEmail').value,
    address: document.getElementById('custAddress').value,
    items: orderedItems,
    total: finalTotal,
    status: 'Placed',
    cancelReason: '',
    time: 'Just now'
  });
  state.lastTrackedOrderId = orderId;
  state.cart = {};
  state.appliedCoupon = null;
  document.getElementById('checkoutForm').reset();
  saveState();
  syncCartUI();
  renderAdminAll();
  closePaymentModal();
  closeCartDrawer();
  document.getElementById('successOrderId').textContent = orderId;
  document.getElementById('whatsappPreviewText').textContent = `"Hey ${custName}! Thanks for ordering from Yummix HuB. Order #${orderId} (₹${finalTotal}) is confirmed & being prepared hot!"`;
  document.getElementById('successModal').classList.remove('hidden');
}

function closeSuccessModal() { document.getElementById('successModal').classList.add('hidden'); }
function trackLatestFromSuccess() { closeSuccessModal(); openTrackOrderModal(state.lastTrackedOrderId); }

// --- LIVE ORDER TRACKING ---
function openTrackOrderModal(orderId) {
  const idToShow = orderId || state.lastTrackedOrderId || (state.orders[0] && state.orders[0].id);
  document.getElementById('trackOrderInput').value = idToShow || '';
  renderTrackedOrder(idToShow);
  document.getElementById('trackOrderModal').classList.remove('hidden');
}
function closeTrackOrderModal() { document.getElementById('trackOrderModal').classList.add('hidden'); }
function searchTrackedOrder() { renderTrackedOrder(document.getElementById('trackOrderInput').value.trim().toUpperCase()); }

function renderTrackedOrder(orderId) {
  // API: GET /api/orders/:id?phone=  (poll or websocket)
  const container = document.getElementById('trackedOrderContent');
  const order = state.orders.find(o => o.id.toUpperCase() === (orderId || '').toUpperCase());
  if (!order) {
    container.innerHTML = `<p class="text-center text-xs text-slate-500 py-6">No order found with ID <strong>${escapeHtml(orderId)}</strong>.</p>`;
    return;
  }
  if (order.status === 'Cancelled') {
    const byLabel = order.cancelledBy === 'Customer' ? 'Cancelled by Customer' : (order.cancelledBy === 'Admin' ? 'Cancelled by Store' : 'Cancelled');
    container.innerHTML = `
      <div class="bg-red-50 border border-red-200 rounded-2xl p-4 text-center space-y-2">
        <i class="fa-solid fa-circle-xmark text-brand-red text-3xl"></i>
        <p class="font-display font-extrabold text-brand-red">Order ${escapeHtml(order.id)} — ${byLabel}</p>
        <p class="text-xs text-red-800 font-semibold">Reason: ${escapeHtml(order.cancelReason || 'Cancelled')}</p>
        <p class="text-[11px] text-red-700/80 pt-1">Refund (if paid online) will reflect in 3–5 business days (demo).</p>
      </div>`;
    return;
  }
  const steps = ['Placed', 'Preparing', 'Out for Delivery', 'Delivered'];
  const currentIdx = steps.indexOf(order.status);
  const canCustomerCancel = order.status === 'Placed' || order.status === 'New' || order.status === 'Preparing';
  container.innerHTML = `
    <div class="space-y-4">
      <div class="bg-slate-50 rounded-2xl p-3.5 border border-slate-100 text-xs flex justify-between">
        <div><p class="font-extrabold text-brand-charcoal">${escapeHtml(order.id)} • ${escapeHtml(order.customerName)}</p><p class="text-slate-500">${order.items.map(i => `${i.qty}× ${escapeHtml(i.name)}`).join(', ')}</p></div>
        <p class="font-display font-extrabold text-brand-red text-sm">₹${order.total}</p>
      </div>
      <div class="space-y-3 pl-2">
        ${steps.map((step, idx) => {
          const done = idx <= currentIdx;
          return `
            <div class="flex items-center gap-3">
              <span class="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${done ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-400'}">
                <i class="fa-solid ${done ? 'fa-check' : 'fa-circle text-[6px]'}"></i>
              </span>
              <span class="text-sm font-bold ${done ? 'text-brand-charcoal' : 'text-slate-400'}">${step}</span>
            </div>`;
        }).join('')}
      </div>
      <div class="pt-3 border-t border-slate-100">
        ${canCustomerCancel ? `
          <button type="button" onclick="openCustomerCancelOrderModal('${escapeHtml(order.id)}')"
            class="w-full py-2.5 px-4 rounded-xl border-2 border-brand-red text-brand-red hover:bg-brand-red hover:text-white font-bold text-xs transition-all flex items-center justify-center gap-2">
            <i class="fa-solid fa-ban"></i>
            <span>Cancel Order</span>
          </button>
        ` : `
          <p class="text-[11px] text-slate-500 font-semibold text-center bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
            <i class="fa-solid fa-circle-info mr-1 text-slate-400"></i>
            Order can no longer be cancelled once out for delivery.
          </p>
        `}
      </div>
    </div>`;
}

// --- CUSTOMER ORDER CANCELLATION ---
function openCustomerCancelOrderModal(id) {
  custOrderIdToCancel = id;
  document.getElementById('custCancelOrderIdLabel').textContent = id;
  document.getElementById('custCancelReasonSelect').value = 'Changed my mind';
  document.getElementById('custCancelOtherInput').value = '';
  document.getElementById('custCancelOtherInput').classList.add('hidden');
  document.getElementById('customerCancelOrderModal').classList.remove('hidden');
}

function closeCustomerCancelOrderModal() {
  document.getElementById('customerCancelOrderModal').classList.add('hidden');
  custOrderIdToCancel = null;
}

function toggleCustCancelOtherInput() {
  const sel = document.getElementById('custCancelReasonSelect').value;
  document.getElementById('custCancelOtherInput').classList.toggle('hidden', sel !== 'Other');
}

function confirmCustomerCancelOrder() {
  // API: POST /api/orders/:id/cancel {reason, phone}
  const order = state.orders.find(o => o.id === custOrderIdToCancel);
  if (!order) {
    closeCustomerCancelOrderModal();
    return;
  }
  if (order.status === 'Out for Delivery' || order.status === 'Delivered') {
    closeCustomerCancelOrderModal();
    showToast('Order can no longer be cancelled once out for delivery.', 'error');
    renderTrackedOrder(order.id);
    return;
  }
  const sel = document.getElementById('custCancelReasonSelect').value;
  const otherText = document.getElementById('custCancelOtherInput').value.trim();
  const finalReason = sel === 'Other' ? (otherText || 'Cancelled by customer') : sel;

  order.status = 'Cancelled';
  order.cancelledBy = 'Customer';
  order.cancelReason = finalReason;
  saveState();
  renderTrackedOrder(order.id);
  renderAdminAll();
  closeCustomerCancelOrderModal();
  showToast(`Order ${order.id} cancelled. Refund (if paid) will be processed in 3–5 days.`);
}

// --- ADMIN DASHBOARD ---
function renderAdminAll() {
  const validOrders = state.orders.filter(o => o.status !== 'Cancelled');
  const activeOrders = state.orders.filter(o => o.status === 'Placed' || o.status === 'Preparing' || o.status === 'Out for Delivery').length;
  const revenue = validOrders.reduce((s, o) => s + o.total, 0);
  const outOfStock = state.menuItems.filter(i => !i.inStock).length;

  document.getElementById('topBarActiveOrders').textContent = activeOrders;
  document.getElementById('statRevenue').textContent = `₹${revenue}`;
  document.getElementById('statTotalOrders').textContent = state.orders.length;
  document.getElementById('statActiveOrders').textContent = activeOrders;
  document.getElementById('statOutOfStock').textContent = outOfStock;
  document.getElementById('statTotalItemsSub').textContent = `of ${state.menuItems.length} total menu items`;

  renderAdminOrders();
  renderAdminMenuTable();
  renderAdminCoupons();
  renderInactiveCustomers();
}

function renderAdminOrders() {
  // API: GET /api/admin/orders (poll or websocket)
  const statusBadges = {
    'Placed': 'bg-red-50 text-brand-red border-red-200',
    'Preparing': 'bg-amber-50 text-amber-800 border-amber-200',
    'Out for Delivery': 'bg-blue-50 text-blue-700 border-blue-200',
    'Delivered': 'bg-emerald-50 text-emerald-700 border-emerald-200',
    'Cancelled': 'bg-slate-200 text-slate-600 border-slate-300'
  };
  const html = state.orders.map(o => `
    <div class="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      <div class="space-y-1">
        <div class="flex flex-wrap items-center gap-2">
          <span class="font-display font-extrabold text-sm text-brand-charcoal">${escapeHtml(o.id)}</span>
          <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${statusBadges[o.status]}">${escapeHtml(o.status)}</span>
          ${o.status === 'Cancelled' && o.cancelledBy === 'Customer' ? `<span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-red-100 text-brand-red border border-red-200">Cancelled by Customer</span>` : ''}
          <span class="text-xs text-slate-400">• ${escapeHtml(o.time)}</span>
        </div>
        <p class="text-sm font-semibold">${escapeHtml(o.customerName)} <span class="text-xs font-normal text-slate-500">(${escapeHtml(o.phone)})</span></p>
        <p class="text-xs text-slate-600">${o.items.map(i => `${i.qty}× ${escapeHtml(i.name)}`).join(', ')}</p>
        ${o.status === 'Cancelled' ? `<p class="text-xs text-brand-red font-bold">Reason: ${escapeHtml(o.cancelReason)}</p>` : ''}
      </div>
      <div class="flex flex-wrap items-center gap-2.5">
        <span class="font-display font-extrabold text-base text-brand-red mr-2">₹${o.total}</span>
        ${o.status !== 'Cancelled' && o.status !== 'Delivered' ? `
          <select onchange="updateOrderStatus('${escapeHtml(o.id)}', this.value)" class="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold bg-white">
            ${['Placed', 'Preparing', 'Out for Delivery', 'Delivered'].map(s => `<option value="${s}" ${o.status === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
          <button onclick="openCancelOrderModal('${escapeHtml(o.id)}')" class="px-3 py-1.5 rounded-xl bg-red-50 hover:bg-brand-red text-brand-red hover:text-white text-xs font-bold transition-colors">Cancel</button>
        ` : ''}
      </div>
    </div>
  `).join('');
  document.getElementById('adminOrdersFullList').innerHTML = html;
  document.getElementById('overviewOrdersList').innerHTML = state.orders.slice(0, 3).map(o => `
    <div class="p-4 flex items-center justify-between text-xs">
      <div><p class="font-bold text-brand-charcoal">${o.id} • ${escapeHtml(o.customerName)}</p><p class="text-slate-500">${o.status}</p></div>
      <span class="font-extrabold text-brand-red text-sm">₹${o.total}</span>
    </div>
  `).join('');
}

function updateOrderStatus(id, status) {
  // API: PATCH /api/admin/orders/:id/status {status}
  const o = state.orders.find(x => x.id === id);
  if (!o || o.status === 'Cancelled' || o.status === 'Delivered') return;
  o.status = status;
  saveState();
  renderAdminAll();
  showToast(`Order ${id} → ${status}`);
}

function openCancelOrderModal(id) {
  orderIdToCancel = id;
  document.getElementById('cancelOrderIdLabel').textContent = id;
  document.getElementById('cancelOrderModal').classList.remove('hidden');
}
function closeCancelOrderModal() { document.getElementById('cancelOrderModal').classList.add('hidden'); }
function confirmCancelOrder() {
  // API: POST /api/admin/orders/:id/cancel {reason}
  const o = state.orders.find(x => x.id === orderIdToCancel);
  if (o && o.status !== 'Delivered') {
    o.status = 'Cancelled';
    o.cancelledBy = 'Admin';
    o.cancelReason = document.getElementById('cancelReasonSelect').value;
    saveState();
    renderAdminAll();
    showToast(`Order ${o.id} cancelled`);
  }
  closeCancelOrderModal();
}

// --- MENU & COMBO BUILDER ---
function renderAdminMenuTable() {
  document.getElementById('adminMenuTableBody').innerHTML = state.menuItems.map(item => `
    <tr>
      <td class="px-5 py-3 flex items-center gap-3">
        <img src="${escapeHtml(item.img)}" onerror="this.src='https://placehold.co/60x60/C62828/FFC107?text=YH'" class="w-10 h-10 rounded-xl object-cover shrink-0" />
        <div><p class="font-bold text-brand-charcoal">${escapeHtml(item.name)}</p><p class="text-[11px] text-slate-400">${item.veg ? 'Veg' : 'Non-Veg'}</p></div>
      </td>
      <td class="px-5 py-3 text-xs font-semibold text-slate-600">${item.category}</td>
      <td class="px-5 py-3">
        <div class="flex items-center gap-1.5">
          <input id="editPrice-${item.id}" type="number" value="${item.price}" class="w-20 px-2 py-1 rounded-lg border border-slate-200 text-xs font-bold" />
          <button onclick="saveItemPrice(${item.id})" class="px-2 py-1 rounded-lg bg-brand-yellow text-brand-charcoal text-xs font-bold">Save</button>
        </div>
      </td>
      <td class="px-5 py-3">
        <button onclick="toggleStock(${item.id})" class="px-3 py-1 rounded-full text-xs font-bold ${item.inStock ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-200 text-slate-600'}">
          ${item.inStock ? '● Available' : '○ Out of Stock'}
        </button>
      </td>
      <td class="px-5 py-3 text-right">
        <label class="text-slate-400 hover:text-brand-red p-2 cursor-pointer" title="Change photo"><i class="fa-solid fa-camera"></i><input type="file" accept="image/*" class="hidden" onchange="changeItemPhoto(${item.id}, this.files[0])" /></label>
        <button onclick="deleteItem(${item.id})" class="text-slate-400 hover:text-brand-red p-2"><i class="fa-solid fa-trash-can"></i></button>
      </td>
    </tr>
  `).join('');
}

function openAddItemModal() { document.getElementById('addItemModal').classList.remove('hidden'); }
function closeAddItemModal() { document.getElementById('addItemModal').classList.add('hidden'); }
function handleAddMenuItem(e) {
  // API: POST /api/admin/menu (multipart)
  e.preventDefault();
  const name = document.getElementById('newItemName').value.trim();
  const imgUrl = pendingItemImg || document.getElementById('newItemImg').value.trim() || `https://placehold.co/600x400/FFF9F2/C62828?text=${encodeURIComponent(name)}`;
  state.menuItems.unshift({
    id: Date.now(),
    name,
    category: document.getElementById('newItemCategory').value,
    price: Number(document.getElementById('newItemPrice').value),
    mrp: Number(document.getElementById('newItemMrp').value) || null,
    desc: document.getElementById('newItemDesc').value.trim(),
    veg: document.getElementById('newItemVeg').value === 'veg',
    inStock: true,
    img: imgUrl
  });
  e.target.reset();
  saveState();
  renderAdminAll();
  renderCustomerMenu();
  pendingItemImg = null;
  closeAddItemModal();
  showToast(`Added "${name}" to live menu!`);
}

function openComboBuilderModal() {
  const list = document.getElementById('comboItemsChecklist');
  list.innerHTML = state.menuItems.filter(i => i.category !== 'Combos').map(i => `
    <label class="flex items-center justify-between text-xs p-1.5 rounded-lg hover:bg-slate-50 cursor-pointer">
      <span class="flex items-center gap-2">
        <input type="checkbox" class="combo-item-cb accent-brand-red" data-price="${i.price}" data-name="${escapeHtml(i.name)}" onchange="recalcComboTotal()" />
        <span class="font-semibold">${escapeHtml(i.name)}</span>
      </span>
      <span class="font-bold text-slate-600">₹${i.price}</span>
    </label>
  `).join('');
  document.getElementById('comboOriginalTotal').textContent = '₹0';
  document.getElementById('comboBuilderModal').classList.remove('hidden');
}
function closeComboBuilderModal() { document.getElementById('comboBuilderModal').classList.add('hidden'); }
function recalcComboTotal() {
  let total = 0;
  document.querySelectorAll('.combo-item-cb:checked').forEach(cb => total += Number(cb.dataset.price));
  document.getElementById('comboOriginalTotal').textContent = `₹${total}`;
}
function handleCreateCombo(e) {
  // API: POST /api/admin/combos
  e.preventDefault();
  const checked = Array.from(document.querySelectorAll('.combo-item-cb:checked'));
  if (checked.length < 2) { showToast('Pick at least 2 items for a combo!', 'error'); return; }
  const origTotal = checked.reduce((s, cb) => s + Number(cb.dataset.price), 0);
  const desc = checked.map(cb => cb.dataset.name).join(' + ');
  const name = document.getElementById('comboName').value.trim();
  state.menuItems.unshift({
    id: Date.now(),
    name,
    category: 'Combos',
    price: Number(document.getElementById('comboPrice').value),
    mrp: origTotal,
    desc,
    veg: true,
    inStock: true,
    img: 'https://images.unsplash.com/photo-1550547660-d9450f859349?auto=format&fit=crop&w=700&q=80'
  });
  e.target.reset();
  saveState();
  renderAdminAll();
  renderCustomerMenu();
  closeComboBuilderModal();
  showToast(`Combo "${name}" published to Storefront!`);
}

function saveItemPrice(id) {
  // API: PATCH /api/admin/menu/:id {price}
  const val = Number(document.getElementById(`editPrice-${id}`).value);
  const item = state.menuItems.find(i => i.id === id);
  if (item && val > 0) { item.price = val; saveState(); syncCartUI(); showToast('Price updated live!'); }
}
function toggleStock(id) {
  // API: PATCH /api/admin/menu/:id {inStock}
  const item = state.menuItems.find(i => i.id === id);
  if (item) {
    item.inStock = !item.inStock;
    if (!item.inStock && state.cart[id]) delete state.cart[id];
    saveState(); renderAdminAll(); syncCartUI();
  }
}
function deleteItem(id) {
  // API: DELETE /api/admin/menu/:id
  state.menuItems = state.menuItems.filter(i => i.id !== id);
  delete state.cart[id];
  saveState(); renderAdminAll(); syncCartUI(); showToast('Item deleted');
}

// --- SETTINGS: COUPONS, RADIUS, RETENTION & RESET ---
function renderAdminCoupons() {
  document.getElementById('adminCouponsList').innerHTML = state.coupons.map(c => `
    <div class="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
      <span class="font-extrabold text-brand-red">${c.code} <span class="text-slate-500 font-semibold">(${c.percent}% OFF)</span></span>
      <button onclick="deleteCoupon('${c.code}')" class="text-slate-400 hover:text-brand-red"><i class="fa-solid fa-trash-can"></i></button>
    </div>
  `).join('');
}
function handleAddCoupon(e) {
  // API: POST /api/admin/coupons
  e.preventDefault();
  const code = document.getElementById('newCouponCode').value.trim().toUpperCase();
  const percent = Number(document.getElementById('newCouponPercent').value);
  state.coupons.push({ code, percent });
  e.target.reset(); saveState(); renderAdminCoupons(); showToast(`Coupon ${code} created!`);
}
function deleteCoupon(code) {
  // API: DELETE /api/admin/coupons/:code
  state.coupons = state.coupons.filter(c => c.code !== code);
  saveState(); renderAdminCoupons();
}
function updateDeliveryRadius() {
  // API: PATCH /api/admin/settings {deliveryRadiusKm}
  const val = Number(document.getElementById('radiusInput').value);
  if (val > 0) { state.deliveryRadiusKm = val; saveState(); updateRadiusLabels(); showToast(`Delivery radius set to ${val} km`); }
}
function renderInactiveCustomers() {
  document.getElementById('inactiveCustomersList').innerHTML = state.inactiveCustomers.map((c, idx) => `
    <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
      <div>
        <p class="font-bold text-xs text-brand-charcoal">${escapeHtml(c.name)} <span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 ml-1">${c.daysAgo}d inactive</span></p>
        <p class="text-[11px] text-slate-500">Last ordered: ${escapeHtml(c.lastItem)}</p>
      </div>
      ${c.reminded
        ? `<span class="text-[10px] font-bold px-2.5 py-1.5 rounded-lg bg-emerald-100 text-emerald-800 shrink-0"><i class="fa-solid fa-check mr-1"></i>Sent</span>`
        : `<button onclick="sendInactiveReminder(${idx})" class="bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold px-3 py-1.5 rounded-lg shrink-0">Send WhatsApp</button>`}
    </div>
  `).join('');
}
function sendInactiveReminder(idx) {
  // API: POST /api/admin/reminders {customerId}
  const c = state.inactiveCustomers[idx];
  if (!c) return;
  c.reminded = true;
  saveState();
  renderInactiveCustomers();
  showToast(`WhatsApp Reminder sent to ${c.name}!`);
}
function resetDemoData() {
  try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
  state = structuredClone(defaultState);
  isAdminAuthenticated = false;
  switchView('customer');
  initApp();
  showToast('Demo data reset to default!');
}

// Close drawers/modals on Escape key
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeCartDrawer();
    closeTrackOrderModal();
    closePaymentModal();
    closeSuccessModal();
    closeAddItemModal();
    closeComboBuilderModal();
    closeCancelOrderModal();
    closeCustomerCancelOrderModal();
    closeAdminLoginModal();
  }
});

// --- EXTRA: nav, featured cards, shop details, photo upload, real GPS ---
let pendingItemImg = null;
function scrollToSection(id) {
  if (id === 'top') return window.scrollTo({ top: 0, behavior: 'smooth' });
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function readResized(file, max, cb) {
  if (!file) return;
  if (!file.type || !file.type.startsWith('image/')) return showToast('Please choose an image file.', 'error');
  const r = new FileReader();
  r.onload = () => {
    const im = new Image();
    im.onload = () => {
      const k = Math.min(1, max / Math.max(im.width, im.height));
      const c = document.createElement('canvas');
      c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      cb(c.toDataURL('image/jpeg', 0.82));
    };
    im.onerror = () => showToast('Could not read that image.', 'error');
    im.src = r.result;
  };
  r.readAsDataURL(file);
}
function changeItemPhoto(id, file) {
  // API: POST /api/admin/menu/:id/photo (multipart)
  readResized(file, 700, u => {
    const it = state.menuItems.find(x => x.id === id);
    if (!it) return;
    it.img = u; saveState(); renderAdminAll(); renderCustomerMenu(); showToast('Photo updated');
  });
}
function renderFeatured() {
  const g = document.getElementById('featuredGrid');
  if (!g) return;
  const items = state.menuItems.filter(i => i.inStock).slice(0, 3);
  g.innerHTML = items.map(item => {
    const qty = state.cart[item.id] || 0;
    const ctl = !state.storeOpen ? '<span class="text-[11px] font-bold text-brand-red">Store Closed</span>'
      : qty === 0 ? `<button onclick="addToCart(${item.id})" class="bg-brand-yellow hover:bg-brand-yellowDark text-brand-charcoal font-extrabold text-xs px-4 py-2 rounded-full">+ Add</button>`
      : `<div class="flex items-center gap-2 bg-brand-red text-white rounded-full px-2 py-1"><button onclick="updateCartQty(${item.id}, -1)" class="w-6 h-6 rounded-full hover:bg-white/20 font-bold">-</button><span class="text-xs font-extrabold min-w-[16px] text-center">${qty}</span><button onclick="updateCartQty(${item.id}, 1)" class="w-6 h-6 rounded-full hover:bg-white/20 font-bold">+</button></div>`;
    return `<div class="bg-white rounded-3xl overflow-hidden border border-orange-100 card-shadow flex flex-col"><div class="aspect-[16/10] bg-slate-100 overflow-hidden"><img src="${escapeHtml(item.img)}" alt="${escapeHtml(item.name)}" onerror="this.src='https://placehold.co/600x400/FFF9F2/C62828?text=Yummix'" class="w-full h-full object-cover" /></div><div class="p-4 flex items-center justify-between gap-3"><div class="min-w-0"><h3 class="font-display font-extrabold text-base text-brand-charcoal truncate">${escapeHtml(item.name)}</h3><p class="font-display font-extrabold text-brand-red">₹${item.price}</p></div>${ctl}</div></div>`;
  }).join('');
}
function renderShopInfo() {
  const s = state.shop || {};
  const set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
  set('shopAddressText', s.address || 'Cart address will be added soon.');
  set('shopHoursText', s.hours || 'Opening hours will be added soon.');
  set('shopPhoneText', s.phone || 'Phone number will be added soon.');
  const m = document.getElementById('shopMapLink');
  if (m) {
    if (s.lat && s.lng) { m.href = 'https://www.google.com/maps?q=' + encodeURIComponent(s.lat) + ',' + encodeURIComponent(s.lng); m.classList.remove('hidden'); }
    else m.classList.add('hidden');
  }
  [['shopAddress', 'address'], ['shopHours', 'hours'], ['shopPhone', 'phone'], ['shopLat', 'lat'], ['shopLng', 'lng']].forEach(([id, k]) => {
    const e = document.getElementById(id);
    if (e && document.activeElement !== e) e.value = s[k] || '';
  });
}
function saveShopDetails(e) {
  // API: PATCH /api/admin/shop
  e.preventDefault();
  const v = id => document.getElementById(id).value.trim();
  const lat = v('shopLat'), lng = v('shopLng');
  if ((lat || lng) && (isNaN(lat) || isNaN(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || !lat || !lng)) return showToast('Enter a valid latitude and longitude.', 'error');
  state.shop = { address: v('shopAddress'), hours: v('shopHours'), phone: v('shopPhone'), lat, lng };
  saveState(); renderShopInfo(); showToast('Shop details saved');
}
function fillShopLocation() {
  if (!navigator.geolocation) return showToast('Location is not available on this device.', 'error');
  navigator.geolocation.getCurrentPosition(p => {
    document.getElementById('shopLat').value = p.coords.latitude.toFixed(6);
    document.getElementById('shopLng').value = p.coords.longitude.toFixed(6);
    showToast('Location filled. Tap Save details.');
  }, () => showToast('Location permission denied.', 'error'), { enableHighAccuracy: true, timeout: 10000 });
}
function haversineKm(a, b, c, d) {
  const R = 6371, r = x => x * Math.PI / 180, dl = r(c - a), dn = r(d - b);
  const h = Math.sin(dl / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(dn / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function useRealLocation() {
  // API: POST /api/geofence/check {lat, lng} -> {inside, distanceKm}
  const s = state.shop || {};
  if (!navigator.geolocation) return showToast('Location is not available on this device.', 'error');
  if (!s.lat || !s.lng) return showToast('Cart location is not set. Admin: Settings, Shop Details.', 'error');
  navigator.geolocation.getCurrentPosition(p => {
    const d = haversineKm(p.coords.latitude, p.coords.longitude, parseFloat(s.lat), parseFloat(s.lng));
    const inside = d <= state.deliveryRadiusKm;
    setSimulatedLocation(inside);
    showToast(`You are ${d.toFixed(2)} km from the cart. ${inside ? 'Inside' : 'Outside'} the zone.`, inside ? 'success' : 'error');
  }, () => showToast('Location permission denied.', 'error'), { enableHighAccuracy: true, timeout: 10000 });
}

function initApp() {
  renderLogos();
  renderShopInfo();
  updateRadiusLabels();
  syncStoreStatusUI();
  setSimulatedLocation(state.isInsideZone);
  renderCategoryTabs();
  renderCustomerMenu();
  syncCartUI();
  renderAdminAll();
}

window.addEventListener('DOMContentLoaded', initApp);
