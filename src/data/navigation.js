import {
  LayoutDashboard, Package, Boxes, CalendarClock, ShoppingCart,
  Truck, BarChart3, Database, Sparkles, Settings,
} from 'lucide-react'

// One source of truth for the sidebar and the routes.
// `ready: false` means the module is a placeholder until a later phase.
// `roles` = who may open the page. The BACKEND enforces the same rules on the API;
// this only hides menus and pages so people do not see things they cannot use.
const ALL = ['admin', 'staff']
export const navItems = [
  { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard, ready: true, roles: ['admin'] },
  { label: 'Products', path: '/products', icon: Package, ready: true, roles: ['admin'] },
  { label: 'Inventory', path: '/inventory', icon: Boxes, ready: true, roles: ['admin'] },
  { label: 'Expiration', path: '/expiration', icon: CalendarClock, ready: true, roles: ALL },
  { label: 'Point of Sale', path: '/pos', icon: ShoppingCart, ready: true, roles: ALL },
  { label: 'Suppliers', path: '/suppliers', icon: Truck, ready: true, roles: ['admin'] },
  { label: 'Reports', path: '/reports', icon: BarChart3, ready: true, roles: ['admin'] },
  { label: 'Analytics', path: '/analytics', icon: Database, ready: true, roles: ['admin'] },
  { label: 'AI Forecasting', path: '/forecasting', icon: Sparkles, ready: true, roles: ['admin'] },
  { label: 'Settings', path: '/settings', icon: Settings, ready: true, roles: ['admin'] },
]

// The page a person lands on after login (staff work at the counter, so POS).
export const homePathFor = (role) => (role === 'admin' ? '/dashboard' : '/pos')