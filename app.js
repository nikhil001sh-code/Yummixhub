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

// --- SUPABASE HELPERS ---
const supa = window.yummixDb || { isConfigured: false };
let adminAuthMode = 'local'; // 'local' | 'signup' | 'signin'
let realtimeChannel = null;

function isSupaReady() {
  return Boolean(supa && supa.isConfigured);
}

function updateSupabaseStatusUI() {
  const dot = document.getElementById('supabaseStatusDot');
  const badge = document.getElementById('supabaseStatusBadge');
  const desc = document.getElementById('supabaseStatusDesc');
  const passSub = document.getElementById('changePassSubtitle');
  const newPassInput = document.getElementById('newAdminPass');
  const confirmPassInput = document.getElementById('confirmAdminPass');
  if (!dot || !badge || !desc) return;

  if (isSupaReady()) {
    dot.className = 'w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse';
    badge.className = 'text-[11px] font-extrabold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200';
    badge.textContent = 'Supabase Connected';
    desc.innerHTML = `Live database, realtime sync &amp; single-admin lock active${supa.adminEmail ? ` • Signed in as <strong class="text-brand-charcoal">${escapeHtml(supa.adminEmail)}</strong>` : ''}.`;
    if (passSub) passSub.textContent = 'Updates your Supabase Auth admin password (minimum 6 characters).';
    if (newPassInput) newPassInput.minLength = 6;
    if (confirmPassInput) confirmPassInput.minLength = 6;
  } else {
    dot.className = 'w-2.5 h-2.5 rounded-full bg-amber-400';
    badge.className = 'text-[11px] font-extrabold px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200';
    badge.textContent = 'Local Demo Mode';
    desc.innerHTML = 'Add your Supabase Project URL and Anon Key in <code class="bg-slate-100 px-1.5 py-0.5 rounded font-semibold">supabase-config.js</code> and run <code class="bg-slate-100 px-1.5 py-0.5 rounded font-semibold">supabase/schema.sql</code> to enable live sync &amp; single-admin auth.';
    if (passSub) passSub.textContent = 'Update your dashboard login password (stored locally in localStorage).';
    if (newPassInput) newPassInput.minLength = 4;
    if (confirmPassInput) confirmPassInput.minLength = 4;
  }
}

async function syncPublicFromSupabase() {
  if (!isSupaReady()) return;
  try {
    const [settings, menu] = await Promise.all([
      supa.loadStoreSettings(),
      supa.loadMenuItems()
    ]);
    state.storeOpen = settings.storeOpen;
    state.deliveryRadiusKm = settings.deliveryRadiusKm;
    state.customLogoDataUrl = settings.customLogoDataUrl;
    state.shop = settings.shop;
    state.menuItems = menu;
    renderLogos();
    renderShopInfo();
    updateRadiusLabels();
    syncStoreStatusUI();
    renderCustomerMenu();
    syncCartUI();
  } catch (err) {
    console.warn('Supabase public sync failed:', err.message || err);
  }
}

async function syncAdminFromSupabase() {
  if (!isSupaReady() || !isAdminAuthenticated) return;
  try {
    const [orders, coupons, inactive] = await Promise.all([
      supa.fetchAdminOrders(),
      supa.fetchCoupons(),
      supa.fetchInactiveCustomers()
    ]);
    state.orders = orders;
    state.coupons = coupons;
    state.inactiveCustomers = inactive;
    renderAdminAll();
  } catch (err) {
    console.warn('Supabase admin sync failed:', err.message || err);
    showToast('Failed to sync admin data from Supabase.', 'error');
  }
}

function setupSupabaseRealtime() {
  if (!isSupaReady() || realtimeChannel) return;
  realtimeChannel = supa.subscribeRealtime({
    onSettingsChange: () => syncPublicFromSupabase(),
    onMenuChange: () => syncPublicFromSupabase(),
    onOrdersChange: () => {
      if (isAdminAuthenticated) syncAdminFromSupabase();
    }
  });
}

async function handleLogoUpload(e) {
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
  if (isSupaReady() && isAdminAuthenticated) {
    try {
      let logoUrl;
      try {
        logoUrl = await supa.uploadFileOrDataUrl(file, 'logos');
      } catch (storageErr) {
        // Fallback to data URL if Storage bucket is not yet created
        logoUrl = await new Promise((resolve, reject) => {
          const r = new FileReader();
          r.onload = evt => resolve(evt.target.result);
          r.onerror = () => reject(new Error('Failed to read image file.'));
          r.readAsDataURL(file);
        });
      }
      await supa.updateStoreSettings({ customLogoDataUrl: logoUrl });
      state.customLogoDataUrl = logoUrl;
      renderLogos();
      showToast('Yummix HuB logo updated everywhere!');
    } catch (err) {
      showToast(err.message || 'Could not save logo.', 'error');
    }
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

async function resetLogoToSvg() {
  // API: DELETE /api/admin/logo
  state.customLogoDataUrl = null;
  if (isSupaReady() && isAdminAuthenticated) {
    try {
      await supa.updateStoreSettings({ customLogoDataUrl: null });
    } catch (err) {
      showToast(err.message || 'Could not reset logo.', 'error');
      return;
    }
  } else {
    saveState();
  }
  renderLogos();
  showToast('Reverted to default logo');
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
  if (btnCust) {
    if (view === 'customer') {
      btnCust.classList.add('hidden');
      btnCust.classList.remove('flex');
    } else {
      btnCust.classList.remove('hidden');
      btnCust.classList.add('flex');
    }
  }
  if (btnAdmin) {
    btnAdmin.className = view === 'admin'
      ? 'w-7 h-7 rounded-full inline-flex items-center justify-center text-brand-charcoal bg-brand-yellow border border-brand-yellowDark transition-all shrink-0'
      : 'w-7 h-7 rounded-full inline-flex items-center justify-center text-slate-400 hover:text-brand-red hover:bg-orange-50 border border-transparent hover:border-orange-200 transition-all shrink-0';
  }
  if (view === 'admin') {
    updateSupabaseStatusUI();
    renderAdminAll();
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// --- ADMIN LOGIN & SINGLE-ADMIN SETUP ---
async function openAdminLoginModal() {
  const modal = document.getElementById('adminLoginModal');
  const titleEl = document.getElementById('adminModalTitle');
  const subEl = document.getElementById('adminModalSubtitle');
  const noticeEl = document.getElementById('adminModeNotice');
  const emailField = document.getElementById('adminEmailField');
  const emailInput = document.getElementById('adminLoginEmail');
  const passInput = document.getElementById('adminLoginPassword');
  const confirmField = document.getElementById('adminConfirmPassField');
  const confirmInput = document.getElementById('adminLoginPasswordConfirm');
  const demoHint = document.getElementById('adminDemoHint');
  const submitLabel = document.getElementById('adminLoginSubmitLabel');
  const errEl = document.getElementById('adminLoginError');
  const okEl = document.getElementById('adminLoginSuccess');

  passInput.value = '';
  passInput.type = 'password';
  if (confirmInput) confirmInput.value = '';
  document.getElementById('loginPassEyeIcon').className = 'fa-solid fa-eye text-sm';
  errEl.classList.add('hidden');
  okEl.classList.add('hidden');
  modal.classList.remove('hidden');

  if (!isSupaReady()) {
    adminAuthMode = 'local';
    titleEl.textContent = 'Admin Login';
    subEl.textContent = 'Yummix HuB Owner Access (Local Demo)';
    noticeEl.className = 'rounded-xl px-3 py-2 text-[11px] font-semibold bg-amber-50 border border-amber-200 text-amber-900';
    noticeEl.innerHTML = 'Running in local demo mode. Add your Supabase keys in <strong>supabase-config.js</strong> to enable single-admin Auth.';
    noticeEl.classList.remove('hidden');
    emailField.classList.add('hidden');
    emailInput.required = false;
    confirmField.classList.add('hidden');
    confirmInput.required = false;
    passInput.minLength = 1;
    demoHint.classList.remove('hidden');
    submitLabel.textContent = 'Unlock Dashboard';
    setTimeout(() => passInput.focus(), 80);
    return;
  }

  // Supabase connected — check whether the single admin account already exists
  titleEl.textContent = 'Admin Access';
  subEl.textContent = 'Checking admin account status...';
  noticeEl.classList.add('hidden');
  emailField.classList.remove('hidden');
  emailInput.required = true;
  demoHint.classList.add('hidden');
  passInput.minLength = 6;

  try {
    const adminExists = await supa.hasAdminAccount();
    if (!adminExists) {
      adminAuthMode = 'signup';
      titleEl.textContent = 'Create Admin Account';
      subEl.textContent = 'One-time Yummix HuB owner setup';
      noticeEl.className = 'rounded-xl px-3 py-2 text-[11px] font-semibold bg-emerald-50 border border-emerald-200 text-emerald-800';
      noticeEl.innerHTML = '<i class="fa-solid fa-shield-halved mr-1"></i> No admin exists yet. Only <strong>one</strong> admin account can ever be created.';
      noticeEl.classList.remove('hidden');
      confirmField.classList.remove('hidden');
      confirmInput.required = true;
      submitLabel.textContent = 'Create Single Admin Account';
    } else {
      adminAuthMode = 'signin';
      titleEl.textContent = 'Admin Login';
      subEl.textContent = 'Yummix HuB Owner Access';
      noticeEl.className = 'rounded-xl px-3 py-2 text-[11px] font-semibold bg-slate-50 border border-slate-200 text-slate-600';
      noticeEl.innerHTML = '<i class="fa-solid fa-lock mr-1 text-brand-red"></i> Single-admin lock active. New admin signups are permanently disabled.';
      noticeEl.classList.remove('hidden');
      confirmField.classList.add('hidden');
      confirmInput.required = false;
      submitLabel.textContent = 'Sign In to Dashboard';
    }
    setTimeout(() => emailInput.focus(), 80);
  } catch (err) {
    adminAuthMode = 'signin';
    confirmField.classList.add('hidden');
    confirmInput.required = false;
    subEl.textContent = 'Yummix HuB Owner Access';
    submitLabel.textContent = 'Sign In to Dashboard';
    errEl.textContent = 'Could not reach Supabase. Check supabase-config.js and schema.sql.';
    errEl.classList.remove('hidden');
  }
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

async function handleAdminLogin(e) {
  e.preventDefault();
  const errEl = document.getElementById('adminLoginError');
  const okEl = document.getElementById('adminLoginSuccess');
  const submitBtn = document.getElementById('adminLoginSubmitBtn');
  errEl.classList.add('hidden');
  okEl.classList.add('hidden');

  const enteredPass = document.getElementById('adminLoginPassword').value;

  if (adminAuthMode === 'local') {
    const actualPass = state.adminPassword || 'yummix123';
    if (enteredPass === actualPass) {
      isAdminAuthenticated = true;
      closeAdminLoginModal();
      switchView('admin');
      showToast('Admin Dashboard unlocked!');
    } else {
      errEl.textContent = 'Incorrect password. Try again.';
      errEl.classList.remove('hidden');
    }
    return;
  }

  const email = document.getElementById('adminLoginEmail').value.trim().toLowerCase();
  if (!email) {
    errEl.textContent = 'Please enter your admin email.';
    errEl.classList.remove('hidden');
    return;
  }

  submitBtn.disabled = true;
  try {
    if (adminAuthMode === 'signup') {
      const confirmPass = document.getElementById('adminLoginPasswordConfirm').value;
      if (enteredPass.length < 6) {
        throw new Error('Password must be at least 6 characters.');
      }
      if (enteredPass !== confirmPass) {
        throw new Error('Passwords do not match.');
      }
      const res = await supa.signUpSingleAdmin(email, enteredPass);
      if (res && res.session) {
        isAdminAuthenticated = true;
        await syncAdminFromSupabase();
        closeAdminLoginModal();
        switchView('admin');
        showToast('Single admin account created & unlocked!');
      } else {
        okEl.textContent = 'Admin account created! Please verify your email, then sign in.';
        okEl.classList.remove('hidden');
        adminAuthMode = 'signin';
        document.getElementById('adminConfirmPassField').classList.add('hidden');
        document.getElementById('adminLoginPasswordConfirm').required = false;
        document.getElementById('adminLoginSubmitLabel').textContent = 'Sign In to Dashboard';
      }
    } else {
      await supa.signInAdmin(email, enteredPass);
      isAdminAuthenticated = true;
      await syncAdminFromSupabase();
      closeAdminLoginModal();
      switchView('admin');
      showToast('Admin Dashboard unlocked!');
    }
  } catch (err) {
    errEl.textContent = err.message || 'Authentication failed. Please try again.';
    errEl.classList.remove('hidden');
  } finally {
    submitBtn.disabled = false;
  }
}

async function logoutAdmin() {
  if (isSupaReady()) {
    try { await supa.signOutAdmin(); } catch (e) {}
  }
  isAdminAuthenticated = false;
  switchView('customer');
  showToast('Admin Dashboard locked.');
}

async function handleChangePassword(e) {
  // API: POST /api/admin/password {current, next}
  e.preventDefault();
  const cur = document.getElementById('curAdminPass').value;
  const next = document.getElementById('newAdminPass').value;
  const confirm = document.getElementById('confirmAdminPass').value;
  const msg = document.getElementById('changePassMsg');

  msg.classList.remove('hidden', 'text-brand-red', 'text-emerald-600');
  const minLen = isSupaReady() ? 6 : 4;
  if (next.length < minLen) {
    msg.textContent = `New password must be at least ${minLen} characters.`;
    msg.classList.add('text-brand-red');
    return;
  }
  if (next !== confirm) {
    msg.textContent = 'New password and confirm password do not match.';
    msg.classList.add('text-brand-red');
    return;
  }

  if (isSupaReady() && isAdminAuthenticated) {
    try {
      // Re-verify current password before updating
      await supa.signInAdmin(supa.adminEmail, cur);
      await supa.updateAdminPassword(next);
      e.target.reset();
      msg.textContent = 'Admin password updated in Supabase!';
      msg.classList.add('text-emerald-600');
      showToast('Admin password updated!');
    } catch (err) {
      msg.textContent = err.message || 'Could not update password.';
      msg.classList.add('text-brand-red');
    }
    return;
  }

  const actualPass = state.adminPassword || 'yummix123';
  if (cur !== actualPass) {
    msg.textContent = 'Current password is incorrect.';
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

async function toggleStoreOpen() {
  // API: PATCH /api/admin/settings {storeOpen}
  const next = !state.storeOpen;
  if (isSupaReady() && isAdminAuthenticated) {
    try {
      await supa.updateStoreSettings({ storeOpen: next });
    } catch (err) {
      showToast(err.message || 'Could not update store status.', 'error');
      return;
    }
  }
  state.storeOpen = next;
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

async function applyCoupon() {
  // API: POST /api/coupons/validate {code, subtotal}
  const code = document.getElementById('couponInput').value.trim().toUpperCase();
  if (!code) { showToast('Please enter a promo code.', 'error'); return; }
  const { subtotal } = getCartTotals();

  if (isSupaReady()) {
    try {
      const res = await supa.validateCoupon(code, subtotal);
      if (!res || !res.valid) {
        showToast((res && res.error) || 'Invalid promo code', 'error');
        return;
      }
      state.appliedCoupon = { code: res.code, percent: Number(res.percent), minOrder: Number(res.minOrder || 0) };
      saveState();
      syncCartUI();
      showToast(`Coupon ${res.code} applied (${res.percent}% OFF)!`);
    } catch (err) {
      showToast(err.message || 'Could not validate coupon.', 'error');
    }
    return;
  }

  const found = state.coupons.find(c => c.code === code);
  if (!found) { showToast('Invalid promo code', 'error'); return; }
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

async function confirmSimulatedPayment() {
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
  const custName = document.getElementById('custName').value.trim() || 'Guest';
  const custPhone = document.getElementById('custPhone').value;
  const custEmail = document.getElementById('custEmail').value;
  const custAddress = document.getElementById('custAddress').value;

  let orderId;
  let serverTotal = finalTotal;

  if (isSupaReady()) {
    try {
      const created = await supa.placeOrder({
        customerName: custName,
        phone: custPhone,
        email: custEmail,
        address: custAddress,
        items: Object.entries(state.cart).map(([id, qty]) => ({ id: Number(id), qty })),
        couponCode: state.appliedCoupon ? state.appliedCoupon.code : null
      });
      orderId = created.id;
      serverTotal = Number(created.total);
      if (isAdminAuthenticated) await syncAdminFromSupabase();
    } catch (err) {
      closePaymentModal();
      showToast(err.message || 'Could not place order.', 'error');
      return;
    }
  } else {
    orderId = `YMX-${state.nextOrderNum++}`;
    const orderedItems = Object.entries(state.cart).map(([id, qty]) => {
      const i = state.menuItems.find(x => x.id === Number(id));
      return { name: i ? i.name : 'Item', qty };
    });
    state.orders.unshift({
      id: orderId,
      customerName: custName,
      phone: custPhone,
      email: custEmail,
      address: custAddress,
      items: orderedItems,
      total: finalTotal,
      status: 'Placed',
      cancelReason: '',
      time: 'Just now'
    });
  }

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
  document.getElementById('whatsappPreviewText').textContent = `"Hey ${custName}! Thanks for ordering from Yummix HuB. Order #${orderId} (₹${serverTotal}) is confirmed & being prepared hot!"`;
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

async function renderTrackedOrder(orderId) {
  // API: GET /api/orders/:id?phone=  (poll or websocket)
  const container = document.getElementById('trackedOrderContent');
  let order = null;
  if (isSupaReady()) {
    if (!orderId) {
      container.innerHTML = `<p class="text-center text-xs text-slate-500 py-6">Enter an Order ID to track your order.</p>`;
      return;
    }
    container.innerHTML = `<p class="text-center text-xs text-slate-400 py-6">Checking live status...</p>`;
    try {
      order = await supa.getOrderStatus(orderId);
    } catch (err) {
      container.innerHTML = `<p class="text-center text-xs text-brand-red py-6">Could not fetch order status.</p>`;
      return;
    }
  } else {
    order = state.orders.find(o => o.id.toUpperCase() === (orderId || '').toUpperCase());
  }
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

async function confirmCustomerCancelOrder() {
  // API: POST /api/orders/:id/cancel {reason, phone}
  const targetId = custOrderIdToCancel;
  if (!targetId) {
    closeCustomerCancelOrderModal();
    return;
  }
  const sel = document.getElementById('custCancelReasonSelect').value;
  const otherText = document.getElementById('custCancelOtherInput').value.trim();
  const finalReason = sel === 'Other' ? (otherText || 'Cancelled by customer') : sel;

  if (isSupaReady()) {
    try {
      const res = await supa.cancelOrderByCustomer(targetId, finalReason);
      if (!res || !res.ok) {
        closeCustomerCancelOrderModal();
        showToast((res && res.error) || 'Order can no longer be cancelled.', 'error');
        renderTrackedOrder(targetId);
        return;
      }
      if (isAdminAuthenticated) await syncAdminFromSupabase();
      closeCustomerCancelOrderModal();
      renderTrackedOrder(targetId);
      showToast(`Order ${targetId} cancelled. Refund (if paid) will be processed in 3–5 days.`);
    } catch (err) {
      closeCustomerCancelOrderModal();
      showToast(err.message || 'Could not cancel order.', 'error');
    }
    return;
  }

  const order = state.orders.find(o => o.id === targetId);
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

async function updateOrderStatus(id, status) {
  // API: PATCH /api/admin/orders/:id/status {status}
  const o = state.orders.find(x => x.id === id);
  if (!o || o.status === 'Cancelled' || o.status === 'Delivered') return;
  if (isSupaReady() && isAdminAuthenticated) {
    try {
      await supa.updateOrderStatus(id, status);
    } catch (err) {
      showToast(err.message || 'Could not update order status.', 'error');
      return;
    }
  }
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
async function confirmCancelOrder() {
  // API: POST /api/admin/orders/:id/cancel {reason}
  const o = state.orders.find(x => x.id === orderIdToCancel);
  const reason = document.getElementById('cancelReasonSelect').value;
  if (o && o.status !== 'Delivered') {
    if (isSupaReady() && isAdminAuthenticated) {
      try {
        await supa.cancelOrderByAdmin(o.id, reason);
      } catch (err) {
        showToast(err.message || 'Could not cancel order.', 'error');
        closeCancelOrderModal();
        return;
      }
    }
    o.status = 'Cancelled';
    o.cancelledBy = 'Admin';
    o.cancelReason = reason;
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
async function handleAddMenuItem(e) {
  // API: POST /api/admin/menu (multipart)
  e.preventDefault();
  const name = document.getElementById('newItemName').value.trim();
  let imgUrl = pendingItemImg || document.getElementById('newItemImg').value.trim() || `https://placehold.co/600x400/FFF9F2/C62828?text=${encodeURIComponent(name)}`;
  const itemPayload = {
    name,
    category: document.getElementById('newItemCategory').value,
    price: Number(document.getElementById('newItemPrice').value),
    mrp: Number(document.getElementById('newItemMrp').value) || null,
    desc: document.getElementById('newItemDesc').value.trim(),
    veg: document.getElementById('newItemVeg').value === 'veg',
    inStock: true,
    img: imgUrl
  };
  if (isSupaReady() && isAdminAuthenticated) {
    try {
      if (pendingItemImg) {
        try {
          itemPayload.img = await supa.uploadFileOrDataUrl(pendingItemImg, 'items');
        } catch (storageErr) {
          // Keep data URL fallback if bucket isn't ready
        }
      }
      const created = await supa.createMenuItem(itemPayload);
      state.menuItems.unshift(created);
    } catch (err) {
      showToast(err.message || 'Could not add menu item.', 'error');
      return;
    }
  } else {
    state.menuItems.unshift({ id: Date.now(), ...itemPayload });
  }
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
async function handleCreateCombo(e) {
  // API: POST /api/admin/combos
  e.preventDefault();
  const checked = Array.from(document.querySelectorAll('.combo-item-cb:checked'));
  if (checked.length < 2) { showToast('Pick at least 2 items for a combo!', 'error'); return; }
  const origTotal = checked.reduce((s, cb) => s + Number(cb.dataset.price), 0);
  const desc = checked.map(cb => cb.dataset.name).join(' + ');
  const name = document.getElementById('comboName').value.trim();
  const comboPayload = {
    name,
    category: 'Combos',
    price: Number(document.getElementById('comboPrice').value),
    mrp: origTotal,
    desc,
    veg: true,
    inStock: true,
    img: 'https://images.unsplash.com/photo-1550547660-d9450f859349?auto=format&fit=crop&w=700&q=80'
  };
  if (isSupaReady() && isAdminAuthenticated) {
    try {
      const created = await supa.createMenuItem(comboPayload);
      state.menuItems.unshift(created);
    } catch (err) {
      showToast(err.message || 'Could not create combo.', 'error');
      return;
    }
  } else {
    state.menuItems.unshift({ id: Date.now(), ...comboPayload });
  }
  e.target.reset();
  saveState();
  renderAdminAll();
  renderCustomerMenu();
  closeComboBuilderModal();
  showToast(`Combo "${name}" published to Storefront!`);
}

async function saveItemPrice(id) {
  // API: PATCH /api/admin/menu/:id {price}
  const val = Number(document.getElementById(`editPrice-${id}`).value);
  const item = state.menuItems.find(i => i.id === id);
  if (item && val > 0) {
    if (isSupaReady() && isAdminAuthenticated) {
      try {
        await supa.updateMenuItem(id, { price: val });
      } catch (err) {
        showToast(err.message || 'Could not update price.', 'error');
        return;
      }
    }
    item.price = val;
    saveState();
    syncCartUI();
    showToast('Price updated live!');
  }
}
async function toggleStock(id) {
  // API: PATCH /api/admin/menu/:id {inStock}
  const item = state.menuItems.find(i => i.id === id);
  if (item) {
    const next = !item.inStock;
    if (isSupaReady() && isAdminAuthenticated) {
      try {
        await supa.updateMenuItem(id, { inStock: next });
      } catch (err) {
        showToast(err.message || 'Could not update stock status.', 'error');
        return;
      }
    }
    item.inStock = next;
    if (!item.inStock && state.cart[id]) delete state.cart[id];
    saveState(); renderAdminAll(); syncCartUI();
  }
}
async function deleteItem(id) {
  // API: DELETE /api/admin/menu/:id
  if (isSupaReady() && isAdminAuthenticated) {
    try {
      await supa.deleteMenuItem(id);
    } catch (err) {
      showToast(err.message || 'Could not delete item.', 'error');
      return;
    }
  }
  state.menuItems = state.menuItems.filter(i => i.id !== id);
  delete state.cart[id];
  saveState(); renderAdminAll(); syncCartUI(); showToast('Item deleted');
}

// --- SETTINGS: COUPONS, RADIUS, RETENTION & RESET ---
function renderAdminCoupons() {
  document.getElementById('adminCouponsList').innerHTML = state.coupons.map(c => `
    <div class="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
      <span class="font-extrabold text-brand-red">${escapeHtml(c.code)} <span class="text-slate-500 font-semibold">(${c.percent}% OFF)</span></span>
      <button onclick="deleteCoupon('${escapeHtml(c.code)}')" class="text-slate-400 hover:text-brand-red"><i class="fa-solid fa-trash-can"></i></button>
    </div>
  `).join('');
}
async function handleAddCoupon(e) {
  // API: POST /api/admin/coupons
  e.preventDefault();
  const code = document.getElementById('newCouponCode').value.trim().toUpperCase();
  const percent = Number(document.getElementById('newCouponPercent').value);
  if (isSupaReady() && isAdminAuthenticated) {
    try {
      const created = await supa.createCoupon(code, percent, 0);
      state.coupons.unshift(created);
    } catch (err) {
      showToast(err.message || 'Could not create coupon.', 'error');
      return;
    }
  } else {
    state.coupons.push({ code, percent, minOrder: 0 });
  }
  e.target.reset(); saveState(); renderAdminCoupons(); showToast(`Coupon ${code} created!`);
}
async function deleteCoupon(code) {
  // API: DELETE /api/admin/coupons/:code
  if (isSupaReady() && isAdminAuthenticated) {
    try {
      await supa.deleteCoupon(code);
    } catch (err) {
      showToast(err.message || 'Could not delete coupon.', 'error');
      return;
    }
  }
  state.coupons = state.coupons.filter(c => c.code !== code);
  saveState(); renderAdminCoupons();
}
async function updateDeliveryRadius() {
  // API: PATCH /api/admin/settings {deliveryRadiusKm}
  const val = Number(document.getElementById('radiusInput').value);
  if (val > 0) {
    if (isSupaReady() && isAdminAuthenticated) {
      try {
        await supa.updateStoreSettings({ deliveryRadiusKm: val });
      } catch (err) {
        showToast(err.message || 'Could not update radius.', 'error');
        return;
      }
    }
    state.deliveryRadiusKm = val; saveState(); updateRadiusLabels(); showToast(`Delivery radius set to ${val} km`);
  }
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
async function sendInactiveReminder(idx) {
  // API: POST /api/admin/reminders {customerId}
  const c = state.inactiveCustomers[idx];
  if (!c) return;
  if (isSupaReady() && isAdminAuthenticated && c.id) {
    try {
      await supa.markCustomerReminded(c.id);
    } catch (err) {
      showToast(err.message || 'Could not update reminder status.', 'error');
      return;
    }
  }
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
  readResized(file, 700, async u => {
    const it = state.menuItems.find(x => x.id === id);
    if (!it) return;
    let finalUrl = u;
    if (isSupaReady() && isAdminAuthenticated) {
      try {
        try {
          finalUrl = await supa.uploadFileOrDataUrl(u, 'items');
        } catch (storageErr) {
          // Keep resized data URL fallback if Storage bucket is not ready
        }
        await supa.updateMenuItem(id, { img: finalUrl });
      } catch (err) {
        showToast(err.message || 'Could not update photo.', 'error');
        return;
      }
    }
    it.img = finalUrl; saveState(); renderAdminAll(); renderCustomerMenu(); showToast('Photo updated');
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
async function saveShopDetails(e) {
  // API: PATCH /api/admin/shop
  e.preventDefault();
  const v = id => document.getElementById(id).value.trim();
  const lat = v('shopLat'), lng = v('shopLng');
  if ((lat || lng) && (isNaN(lat) || isNaN(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || !lat || !lng)) return showToast('Enter a valid latitude and longitude.', 'error');
  const nextShop = { address: v('shopAddress'), hours: v('shopHours'), phone: v('shopPhone'), lat, lng };
  if (isSupaReady() && isAdminAuthenticated) {
    try {
      await supa.updateStoreSettings({ shop: nextShop });
    } catch (err) {
      showToast(err.message || 'Could not save shop details.', 'error');
      return;
    }
  }
  state.shop = nextShop;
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

async function initApp() {
  renderLogos();
  renderShopInfo();
  updateRadiusLabels();
  syncStoreStatusUI();
  setSimulatedLocation(state.isInsideZone);
  renderCategoryTabs();
  renderCustomerMenu();
  syncCartUI();
  renderAdminAll();
  updateSupabaseStatusUI();

  if (isSupaReady()) {
    await syncPublicFromSupabase();
    try {
      const session = await supa.getAdminSession();
      if (session) {
        isAdminAuthenticated = true;
        await syncAdminFromSupabase();
      }
    } catch (err) {
      console.warn('Admin session check failed:', err.message || err);
    }
    updateSupabaseStatusUI();
    setupSupabaseRealtime();
  }
}

window.addEventListener('DOMContentLoaded', initApp);
