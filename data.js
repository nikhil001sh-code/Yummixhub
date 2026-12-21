// Yummix HuB: constants, default (mock) data, state load/save
// =====================================================================
// BACKEND HANDOFF: this file is a complete working frontend running on
// mock data in localStorage. Every function that changes data has an
// `// API:` comment with the endpoint that should replace it.
// Full contract: BACKEND_HANDOFF.md
// =====================================================================
const STORAGE_KEY = 'yummix_hub_saas_v2';

// Default logo (cropped from the Instagram profile). Admin can replace it from Settings.
const DEFAULT_REAL_LOGO = 'logo.webp'; // file next to index.html

// Custom Circular Illustrated SVG Logo Emblem (kept as spare)
const DEFAULT_SVG_LOGO = `
  <svg viewBox="0 0 120 120" class="w-full h-full" xmlns="http://www.w3.org/2000/svg">
    <!-- Outer Thick Black Border & Red/Yellow Sunburst -->
    <circle cx="60" cy="60" r="57" fill="#C62828" stroke="#1E1E1E" stroke-width="6"/>
    <!-- Sunburst Rays -->
    <path d="M60 6 L72 60 L48 60 Z M60 114 L72 60 L48 60 Z M6 60 L60 48 L60 72 Z M114 60 L60 48 L60 72 Z M22 22 L66 54 L54 66 Z M98 98 L66 54 L54 66 Z M98 22 L54 54 L66 66 Z M22 98 L54 54 L66 66 Z" fill="#FFC107" opacity="0.28"/>
    <!-- Two Friendly Founder Silhouettes Side-by-Side -->
    <g fill="#1E1E1E">
      <!-- Left Founder -->
      <circle cx="43" cy="44" r="11" fill="#F5CBA7" stroke="#1E1E1E" stroke-width="2.5"/>
      <path d="M32 42 C32 29, 54 29, 54 42 C51 37, 35 37, 32 42 Z" fill="#1E1E1E"/>
      <path d="M27 72 C27 57, 59 57, 59 72 Z" fill="#FFF9F2" stroke="#1E1E1E" stroke-width="2.5"/>
      <!-- Right Founder -->
      <circle cx="77" cy="44" r="11" fill="#F0B98D" stroke="#1E1E1E" stroke-width="2.5"/>
      <path d="M66 41 C67 28, 87 28, 88 41 C84 36, 70 36, 66 41 Z" fill="#1E1E1E"/>
      <path d="M61 72 C61 57, 93 57, 93 72 Z" fill="#FFFFFF" stroke="#1E1E1E" stroke-width="2.5"/>
    </g>
    <!-- Banner Ribbon -->
    <rect x="8" y="68" width="104" height="24" rx="8" fill="#1E1E1E" stroke="#FFC107" stroke-width="2"/>
    <text x="60" y="84" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-weight="800" font-style="italic" font-size="14" fill="#FFC107">Yummix <tspan fill="#EF5350">HuB</tspan></text>
    <!-- Tiny Tagline -->
    <text x="60" y="103" text-anchor="middle" font-family="Inter, sans-serif" font-weight="700" font-size="5.6" fill="#FFFFFF">Har Sip Da Nall Bite Lagaye Yummy</text>
  </svg>
`;

const defaultState = {
  view: 'customer',
  adminTab: 'overview',
  adminPassword: 'yummix123',
  shop: { address: '', hours: '', phone: '', lat: '', lng: '' },
  storeOpen: true,
  isInsideZone: true,
  deliveryRadiusKm: 1,
  selectedCategory: 'All',
  customLogoDataUrl: null,
  appliedCoupon: null,
  lastTrackedOrderId: 'YMX-1041',
  nextOrderNum: 1042,
  coupons: [
    { code: 'YUMMIX10', percent: 10, minOrder: 199 },
    { code: 'BITE15', percent: 15, minOrder: 399 }
  ],
  menuItems: [
    {
      id: 1,
      name: 'Crispy Maharaja Burger',
      category: 'Burgers',
      price: 169,
      mrp: 199,
      desc: 'Double crispy patty, melted cheddar, smoky chipotle sauce & toasted brioche bun.',
      veg: true,
      inStock: true,
      img: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=700&q=80'
    },
    {
      id: 2,
      name: 'Peri Peri Cheese Momos',
      category: 'Momos',
      price: 139,
      mrp: 160,
      desc: 'Steamed & tossed in fiery peri-peri dust with molten cheese dip (8 pcs).',
      veg: true,
      inStock: true,
      img: 'https://images.unsplash.com/photo-1625220194771-7ebdea0b70b9?auto=format&fit=crop&w=700&q=80'
    },
    {
      id: 3,
      name: 'Classic Cold Coffee',
      category: 'Cold Coffee',
      price: 99,
      mrp: 120,
      desc: 'Rich roasted espresso blended thick with chilled milk & dark chocolate drizzle.',
      veg: true,
      inStock: true,
      img: 'https://images.unsplash.com/photo-1461023058943-07fcbe16d735?auto=format&fit=crop&w=700&q=80'
    },
    {
      id: 4,
      name: 'Oreo Thick Shake',
      category: 'Shakes',
      price: 149,
      mrp: 179,
      desc: 'Creamy vanilla ice cream crushed with Oreo cookies & whipped cream.',
      veg: true,
      inStock: true,
      img: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?auto=format&fit=crop&w=700&q=80'
    },
    {
      id: 5,
      name: 'Loaded Cheese Fries',
      category: 'Fries & Sides',
      price: 119,
      mrp: 140,
      desc: 'Golden crinkle fries drenched in jalapeno cheese sauce & fresh oregano.',
      veg: true,
      inStock: true,
      img: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?auto=format&fit=crop&w=700&q=80'
    },
    {
      id: 6,
      name: 'Yummix Signature Combo',
      category: 'Combos',
      price: 299,
      mrp: 360,
      desc: 'Crispy Maharaja Burger + Loaded Cheese Fries + Classic Cold Coffee.',
      veg: true,
      inStock: true,
      img: 'https://images.unsplash.com/photo-1550547660-d9450f859349?auto=format&fit=crop&w=700&q=80'
    }
  ],
  cart: {},
  orders: [
    {
      id: 'YMX-1041',
      customerName: 'Rohan Sharma',
      phone: '+91 98765 43210',
      email: 'rohan@example.com',
      address: 'Model Town Phase 1, Bathinda',
      items: [{ name: 'Yummix Signature Combo', qty: 1 }, { name: 'Oreo Thick Shake', qty: 1 }],
      total: 470,
      status: 'Preparing',
      cancelReason: '',
      time: '8 mins ago'
    },
    {
      id: 'YMX-1040',
      customerName: 'Simran Kaur',
      phone: '+91 99887 66554',
      email: 'simran@example.com',
      address: 'Ajit Road Street No. 4, Bathinda',
      items: [{ name: 'Peri Peri Cheese Momos', qty: 2 }],
      total: 292,
      status: 'Placed',
      cancelReason: '',
      time: '2 mins ago'
    }
  ],
  inactiveCustomers: [
    { name: 'Amanpreet Singh', daysAgo: 7, lastItem: 'Oreo Thick Shake', phone: '+91 98111 22334', reminded: false },
    { name: 'Priya Verma', daysAgo: 30, lastItem: 'Crispy Maharaja Burger', phone: '+91 98222 33445', reminded: false }
  ]
};

let state = loadState();
let isAdminAuthenticated = false;
let orderIdToCancel = null;
let custOrderIdToCancel = null;
const categories = ['All', 'Combos', 'Burgers', 'Shakes', 'Momos', 'Fries & Sides', 'Cold Coffee'];

// Safe HTML escaper to prevent XSS or broken attribute quotes
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function loadState() {
  // API: replace with API calls; see BACKEND_HANDOFF.md
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === 'object' && Array.isArray(parsed.menuItems)) {
        return { ...structuredClone(defaultState), ...parsed };
      }
    }
  } catch (e) {
    console.warn('Corrupted localStorage cleared, falling back to default state.');
  }
  return structuredClone(defaultState);
}

function saveState() {
  // API: remove once the backend is the source of truth
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
}
