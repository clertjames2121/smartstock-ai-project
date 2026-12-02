import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './context/AuthContext.jsx'
import { navItems, homePathFor } from './data/navigation.js'
import DashboardLayout from './layouts/DashboardLayout.jsx'
import Login from './pages/Login.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Products from './pages/Products.jsx'
import Inventory from './pages/Inventory.jsx'
import Expiration from './pages/Expiration.jsx'
import POS from './pages/POS.jsx'
import Suppliers from './pages/Suppliers.jsx'
import Reports from './pages/Reports.jsx'
import Forecasting from './pages/Forecasting.jsx'
import Settings from './pages/Settings.jsx'
import ComingSoon from './pages/ComingSoon.jsx'

// Pages behind the login. Not signed in -> send to /login.
// Signed in but the role may not open this page -> send to that role's home page.
function ProtectedRoute({ children }) {
  const { admin } = useAuth()
  const { pathname } = useLocation()
  if (!admin) return <Navigate to="/login" replace />
  const page = navItems.find((item) => item.path === pathname)
  if (page && !page.roles.includes(admin.role)) {
    const home = homePathFor(admin.role)
    // Safety: never redirect to the page we are already on (that would loop forever).
    if (home === pathname) return <p className="p-8 text-slate-600">You do not have access to this page.</p>
    return <Navigate to={home} replace />
  }
  return children
}

// Unknown address -> the home page of whoever is signed in.
function HomeRedirect() {
  const { admin } = useAuth()
  return <Navigate to={admin ? homePathFor(admin.role) : '/login'} replace />
}

export default function App() {
  const { admin } = useAuth()
  return (
    <Routes>
      <Route path="/login" element={admin ? <Navigate to={homePathFor(admin.role)} replace /> : <Login />} />
      <Route element={<ProtectedRoute><DashboardLayout /></ProtectedRoute>}>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/products" element={<Products />} />
        <Route path="/inventory" element={<Inventory />} />
        <Route path="/expiration" element={<Expiration />} />
        <Route path="/pos" element={<POS />} />
        <Route path="/suppliers" element={<Suppliers />} />
        <Route path="/reports" element={<Reports />} />
        <Route path="/forecasting" element={<Forecasting />} />
        <Route path="/settings" element={<Settings />} />
        {/* Every module that is not built yet shows a Coming Soon page */}
        {navItems.filter((item) => !item.ready).map((item) => (
          <Route key={item.path} path={item.path} element={<ComingSoon title={item.label} />} />
        ))}
      </Route>
      <Route path="*" element={<HomeRedirect />} />
    </Routes>
  )
}