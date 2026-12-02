import { NavLink } from 'react-router-dom'
import { PackageCheck, X } from 'lucide-react'
import { navItems } from '../data/navigation.js'
import { useAuth } from '../context/AuthContext.jsx'

export default function Sidebar({ open, onClose }) {
  const { admin } = useAuth()
  const visibleItems = navItems.filter((item) => item.roles.includes(admin?.role)) // only what this role may open
  return (
    <>
      {/* Dark overlay behind the drawer on mobile */}
      {open && <div className="fixed inset-0 z-30 bg-black/50 lg:hidden" onClick={onClose} />}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-navy-900 text-slate-300 transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between px-5">
          <div className="flex items-center gap-2 text-white">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-500">
              <PackageCheck size={20} />
            </span>
            <span className="text-lg font-semibold">SmartStock AI</span>
          </div>
          <button onClick={onClose} className="lg:hidden" aria-label="Close menu"><X size={20} /></button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {visibleItems.map(({ label, path, icon: Icon, ready }) => (
            <NavLink
              key={path}
              to={path}
              onClick={onClose}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  isActive ? 'bg-brand-500 text-white' : 'hover:bg-navy-700 hover:text-white'
                }`
              }
            >
              <Icon size={18} />
              <span className="flex-1">{label}</span>
              {!ready && (
                <span className="rounded-full bg-navy-700 px-2 py-0.5 text-[10px] text-slate-400">Soon</span>
              )}
            </NavLink>
          ))}
        </nav>
        <p className="px-5 py-4 text-xs text-slate-500">Frontend demo (mock data)</p>
      </aside>
    </>
  )
}