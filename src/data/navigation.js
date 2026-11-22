import {
  LayoutDashboard, Package, Boxes, CalendarClock, ShoppingCart,
  Truck, BarChart3, Sparkles, Settings,
} from 'lucide-react'

// One source of truth for the sidebar and the routes.
// `ready: false` means the module is a placeholder until a later phase.
export const navItems = [
  { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard, ready: true },
  { label: 'Products', path: '/products', icon: Package, ready: true },
  { label: 'Inventory', path: '/inventory', icon: Boxes, ready: true },
  { label: 'Expiration', path: '/expiration', icon: CalendarClock, ready: true },
  { label: 'Point of Sale', path: '/pos', icon: ShoppingCart, ready: true },
  { label: 'Suppliers', path: '/suppliers', icon: Truck, ready: true },
  { label: 'Reports', path: '/reports', icon: BarChart3, ready: true },
  { label: 'AI Forecasting', path: '/forecasting', icon: Sparkles, ready: true },
  { label: 'Settings', path: '/settings', icon: Settings, ready: true },
]
