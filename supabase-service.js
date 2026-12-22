// ============================================================================
// Yummix HuB — Supabase Client & Service Layer
// Graceful fallback: when supabase-config.js still has placeholder values,
// the app continues running in local demo mode without breaking anything.
// ============================================================================
(function () {
  const cfg = window.SUPABASE_CONFIG || {};
  const configured = Boolean(
    window.supabase &&
    typeof window.supabase.createClient === 'function' &&
    cfg.url &&
    cfg.anonKey &&
    !cfg.url.includes('YOUR_SUPABASE_') &&
    !cfg.anonKey.includes('YOUR_SUPABASE_')
  );

  const client = configured ? window.supabase.createClient(cfg.url, cfg.anonKey) : null;
  const bucket = cfg.storageBucket || 'yummix-media';

  function mapMenuItem(row) {
    return {
      id: Number(row.id),
      name: row.name,
      category: row.category,
      price: Number(row.price),
      mrp: row.mrp !== null && row.mrp !== undefined ? Number(row.mrp) : null,
      desc: row.description || '',
      veg: Boolean(row.veg),
      inStock: Boolean(row.in_stock),
      img: row.img || ''
    };
  }

  function formatRelativeTime(iso) {
    if (!iso) return 'Just now';
    const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
    if (diffSec < 60) return 'Just now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)} mins ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} hrs ago`;
    return `${Math.floor(diffSec / 86400)}d ago`;
  }

  function mapOrder(row) {
    return {
      id: row.id,
      customerName: row.customer_name,
      phone: row.phone || '',
      email: row.email || '',
      address: row.address || '',
      items: Array.isArray(row.items) ? row.items : [],
      total: Number(row.total || 0),
      status: row.status,
      cancelledBy: row.cancelled_by || null,
      cancelReason: row.cancel_reason || '',
      time: formatRelativeTime(row.created_at),
      createdAt: row.created_at
    };
  }

  function mapCoupon(row) {
    return {
      code: row.code,
      percent: Number(row.percent),
      minOrder: Number(row.min_order || 0)
    };
  }

  function mapInactiveCustomer(row) {
    return {
      id: Number(row.id),
      name: row.name,
      daysAgo: Number(row.days_ago || 0),
      lastItem: row.last_item || '',
      phone: row.phone || '',
      reminded: Boolean(row.reminded)
    };
  }

  function dataUrlToBlob(dataUrl) {
    const parts = dataUrl.split(',');
    const mimeMatch = parts[0].match(/:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
    const bin = atob(parts[1]);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }

  const db = {
    isConfigured: configured,
    client,
    adminEmail: null,

    // --- AUTH (SINGLE ADMIN) ---
    async hasAdminAccount() {
      if (!client) return null;
      const { data, error } = await client.rpc('has_admin_account');
      if (error) throw error;
      return Boolean(data);
    },

    async getAdminSession() {
      if (!client) return null;
      const { data: sessionData, error: sessionErr } = await client.auth.getSession();
      if (sessionErr || !sessionData.session) return null;
      const { data: isAdmin, error: adminErr } = await client.rpc('is_admin');
      if (adminErr || !isAdmin) return null;
      this.adminEmail = sessionData.session.user.email || null;
      return sessionData.session;
    },

    async signUpSingleAdmin(email, password) {
      if (!client) throw new Error('Supabase is not configured.');
      const exists = await this.hasAdminAccount();
      if (exists) {
        throw new Error('Admin account already exists. Only one admin account is allowed.');
      }
      const { data, error } = await client.auth.signUp({ email, password });
      if (error) throw error;
      if (data.session) {
        const { data: isAdmin } = await client.rpc('is_admin');
        if (isAdmin) {
          this.adminEmail = data.session.user.email || email;
        }
      }
      return data;
    },

    async signInAdmin(email, password) {
      if (!client) throw new Error('Supabase is not configured.');
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw error;
      const { data: isAdmin, error: adminErr } = await client.rpc('is_admin');
      if (adminErr || !isAdmin) {
        await client.auth.signOut();
        throw new Error('This account does not have admin access.');
      }
      this.adminEmail = data.session.user.email || email;
      return data;
    },

    async signOutAdmin() {
      this.adminEmail = null;
      if (!client) return;
      await client.auth.signOut();
    },

    async updateAdminPassword(newPassword) {
      if (!client) throw new Error('Supabase is not configured.');
      const { error } = await client.auth.updateUser({ password: newPassword });
      if (error) throw error;
    },

    // --- PUBLIC STOREFRONT READS ---
    async loadStoreSettings() {
      const { data, error } = await client
        .from('store_settings')
        .select('store_open, delivery_radius_km, logo_url, address, hours, phone, lat, lng')
        .eq('id', 1)
        .single();
      if (error) throw error;
      return {
        storeOpen: Boolean(data.store_open),
        deliveryRadiusKm: Number(data.delivery_radius_km || 1),
        customLogoDataUrl: data.logo_url || null,
        shop: {
          address: data.address || '',
          hours: data.hours || '',
          phone: data.phone || '',
          lat: data.lat || '',
          lng: data.lng || ''
        }
      };
    },

    async loadMenuItems() {
      const { data, error } = await client
        .from('menu_items')
        .select('id, name, category, price, mrp, description, veg, in_stock, img')
        .order('id', { ascending: false });
      if (error) throw error;
      return (data || []).map(mapMenuItem);
    },

    async validateCoupon(code, subtotal) {
      const { data, error } = await client.rpc('validate_coupon', {
        p_code: code,
        p_subtotal: subtotal
      });
      if (error) throw error;
      return data;
    },

    async placeOrder(payload) {
      const { data, error } = await client.rpc('place_order', {
        p_customer_name: payload.customerName,
        p_phone: payload.phone,
        p_email: payload.email,
        p_address: payload.address,
        p_items: payload.items,
        p_coupon_code: payload.couponCode || null
      });
      if (error) throw error;
      return data;
    },

    async getOrderStatus(orderId) {
      const { data, error } = await client.rpc('get_order_status', {
        p_order_id: orderId
      });
      if (error) throw error;
      return data;
    },

    async cancelOrderByCustomer(orderId, reason) {
      const { data, error } = await client.rpc('cancel_order_customer', {
        p_order_id: orderId,
        p_reason: reason
      });
      if (error) throw error;
      return data;
    },

    // --- ADMIN OPERATIONS (RLS protected by public.is_admin()) ---
    async updateStoreSettings(patch) {
      const row = {};
      if ('storeOpen' in patch) row.store_open = patch.storeOpen;
      if ('deliveryRadiusKm' in patch) row.delivery_radius_km = patch.deliveryRadiusKm;
      if ('customLogoDataUrl' in patch) row.logo_url = patch.customLogoDataUrl;
      if (patch.shop) {
        row.address = patch.shop.address || '';
        row.hours = patch.shop.hours || '';
        row.phone = patch.shop.phone || '';
        row.lat = patch.shop.lat || '';
        row.lng = patch.shop.lng || '';
      }
      row.updated_at = new Date().toISOString();
      const { error } = await client.from('store_settings').update(row).eq('id', 1);
      if (error) throw error;
    },

    async fetchAdminOrders(limit = 200) {
      const { data, error } = await client
        .from('orders')
        .select('id, customer_name, phone, email, address, items, total, status, cancelled_by, cancel_reason, created_at')
        .order('created_at', { ascending: false })
        .limit(limit);
      if (error) throw error;
      return (data || []).map(mapOrder);
    },

    async updateOrderStatus(id, status) {
      const { error } = await client
        .from('orders')
        .update({ status })
        .eq('id', id);
      if (error) throw error;
    },

    async cancelOrderByAdmin(id, reason) {
      const { error } = await client
        .from('orders')
        .update({
          status: 'Cancelled',
          cancelled_by: 'Admin',
          cancel_reason: reason
        })
        .eq('id', id);
      if (error) throw error;
    },

    async createMenuItem(item) {
      const { data, error } = await client
        .from('menu_items')
        .insert({
          name: item.name,
          category: item.category,
          price: item.price,
          mrp: item.mrp || null,
          description: item.desc || '',
          veg: Boolean(item.veg),
          in_stock: item.inStock !== false,
          img: item.img || ''
        })
        .select('id, name, category, price, mrp, description, veg, in_stock, img')
        .single();
      if (error) throw error;
      return mapMenuItem(data);
    },

    async updateMenuItem(id, patch) {
      const row = {};
      if ('price' in patch) row.price = patch.price;
      if ('inStock' in patch) row.in_stock = patch.inStock;
      if ('img' in patch) row.img = patch.img;
      const { error } = await client.from('menu_items').update(row).eq('id', id);
      if (error) throw error;
    },

    async deleteMenuItem(id) {
      const { error } = await client.from('menu_items').delete().eq('id', id);
      if (error) throw error;
    },

    async fetchCoupons() {
      const { data, error } = await client
        .from('coupons')
        .select('code, percent, min_order')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []).map(mapCoupon);
    },

    async createCoupon(code, percent, minOrder = 0) {
      const { data, error } = await client
        .from('coupons')
        .insert({ code: String(code).trim().toUpperCase(), percent, min_order: minOrder })
        .select('code, percent, min_order')
        .single();
      if (error) throw error;
      return mapCoupon(data);
    },

    async deleteCoupon(code) {
      const { error } = await client.from('coupons').delete().eq('code', code);
      if (error) throw error;
    },

    async fetchInactiveCustomers(limit = 100) {
      const { data, error } = await client
        .from('inactive_customers')
        .select('id, name, days_ago, last_item, phone, reminded')
        .order('days_ago', { ascending: false })
        .limit(limit);
      if (error) throw error;
      return (data || []).map(mapInactiveCustomer);
    },

    async markCustomerReminded(id) {
      const { error } = await client
        .from('inactive_customers')
        .update({ reminded: true })
        .eq('id', id);
      if (error) throw error;
    },

    // --- STORAGE UPLOAD (returns public URL, or throws if bucket unavailable) ---
    async uploadFileOrDataUrl(fileOrDataUrl, folder = 'items') {
      if (!client) return typeof fileOrDataUrl === 'string' ? fileOrDataUrl : null;
      const isDataUrl = typeof fileOrDataUrl === 'string';
      const blob = isDataUrl ? dataUrlToBlob(fileOrDataUrl) : fileOrDataUrl;
      const ext = isDataUrl
        ? (blob.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg')
        : ((fileOrDataUrl.name || 'upload.jpg').split('.').pop() || 'jpg');
      const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error: uploadErr } = await client.storage
        .from(bucket)
        .upload(path, blob, { contentType: blob.type || 'image/jpeg', upsert: false });
      if (uploadErr) throw uploadErr;
      const { data } = client.storage.from(bucket).getPublicUrl(path);
      return data.publicUrl;
    },

    // --- REALTIME SUBSCRIPTIONS ---
    subscribeRealtime(handlers) {
      if (!client) return null;
      return client
        .channel('yummix-live-sync')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'store_settings' }, () => {
          handlers.onSettingsChange && handlers.onSettingsChange();
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'menu_items' }, () => {
          handlers.onMenuChange && handlers.onMenuChange();
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => {
          handlers.onOrdersChange && handlers.onOrdersChange();
        })
        .subscribe();
    }
  };

  window.yummixDb = db;
})();
