import { useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { LogOut, X } from 'lucide-react'
import { navItems } from '../data/navigation.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useSettings } from '../context/SettingsContext.jsx'

// The sidebar can be dragged wider or narrower on desktop (the width is remembered in this browser).
const MIN_W = 200
const MAX_W = 380
const DEFAULT_W = 252
const clamp = (n) => Math.min(MAX_W, Math.max(MIN_W, n))
const readWidth = () => {
  try { return clamp(Number(localStorage.getItem('sidebarWidth')) || DEFAULT_W) } catch { return DEFAULT_W }
}
const saveWidth = (w) => { try { localStorage.setItem('sidebarWidth', String(w)) } catch { /* private mode: just do not remember it */ } }

// Initials for the round avatar, e.g. "Admin Owner" -> "AO"
const initialsOf = (name = '') =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?'

export default function Sidebar({ open, onClose }) {
  const { admin, logout } = useAuth()
  const { settings } = useSettings()
  const navigate = useNavigate()
  const [width, setWidth] = useState(readWidth)
  const visibleItems = navItems.filter((item) => item.roles.includes(admin?.role)) // only what this role may open
  const roleLabel = admin?.role === 'admin' ? 'Admin' : 'Staff'

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  // Drag the right edge: the width follows the mouse. Double-click resets it. Arrow keys also work.
  const startDrag = (e) => {
    e.preventDefault()
    const onMove = (ev) => setWidth(clamp(ev.clientX))
    const onUp = (ev) => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      document.body.style.userSelect = ''
      document.body.style.cursor = ''
      saveWidth(clamp(ev.clientX))
    }
    document.body.style.userSelect = 'none'
    document.body.style.cursor = 'col-resize'
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }
  const resetWidth = () => { setWidth(DEFAULT_W); saveWidth(DEFAULT_W) }
  const handleKey = (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const next = clamp(width + (e.key === 'ArrowRight' ? 16 : -16))
    setWidth(next)
    saveWidth(next)
  }

  return (
    <>
      {/* Dark overlay behind the drawer on mobile */}
      {open && <div className="fixed inset-0 z-30 bg-black/50 lg:hidden" onClick={onClose} />}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[252px] flex-col lg:w-[var(--sb-w)] bg-navy-900 text-sand transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
        style={{ '--sb-w': `${width}px` }}
      >
        {/* Brand */}
        <div className="flex h-[82px] shrink-0 items-center justify-between border-b border-[#405047] px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-brand-500 text-[13px] font-bold text-white">SS</span>
            <span className="text-[19px] font-semibold tracking-tight text-paper">SmartStock</span>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-sand hover:text-white lg:hidden" aria-label="Close menu"><X size={20} /></button>
        </div>

        {/* Store card (real name and address from Settings) */}
        <div className="mx-4 mb-[22px] mt-5 rounded-[14px] border border-[#4d5d53] bg-navy-800 px-[15px] py-3.5">
          <p className="text-xs font-medium uppercase tracking-wider text-sand">Store</p>
          <p className="mt-0.5 truncate text-[13px] font-semibold text-paper">{settings.businessName}</p>
          {settings.address && <p className="truncate text-xs text-sand">{settings.address}</p>}
        </div>

        {/* Menu */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-3">
          {visibleItems.map(({ label, path, icon: Icon, ready }, index) => (
            <NavLink
              key={path}
              to={path}
              onClick={onClose}
              className={({ isActive }) =>
                `flex h-[46px] items-center gap-2 rounded-xl px-3 text-[13px] font-medium transition-colors ${
                  isActive ? 'bg-paper text-ink' : 'text-sand hover:bg-navy-700 hover:text-paper'
                }`
              }
            >
              <span className="w-6 text-xs tabular-nums text-fog">{String(index + 1).padStart(2, '0')}</span>
              <Icon size={17} />
              <span className="ml-1 flex-1">{label}</span>
              {!ready && (
                <span className="rounded-full bg-navy-700 px-2 py-0.5 text-[10px] text-fog">Soon</span>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Signed-in user + logout */}
        <div className="flex shrink-0 items-center gap-3 border-t border-[#405047] px-5 py-[17px]">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-paper text-xs font-bold text-ink">
            {initialsOf(admin?.name)}
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-[13px] font-semibold text-paper">{admin?.name}</p>
            <p className="text-xs text-sand">{roleLabel}</p>
          </div>
          <button onClick={handleLogout} className="rounded-lg p-2 text-sand hover:bg-navy-700 hover:text-white" aria-label="Log out" title="Log out">
            <LogOut size={18} />
          </button>
        </div>

        {/* Drag handle (desktop only) */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize sidebar"
          title="Drag to resize, double-click to reset"
          tabIndex={0}
          onPointerDown={startDrag}
          onDoubleClick={resetWidth}
          onKeyDown={handleKey}
          className="absolute inset-y-0 -right-1.5 hidden w-3 cursor-col-resize items-center justify-center lg:flex group"
        >
          <span className="h-16 w-1 rounded-full bg-fog/40 transition-colors group-hover:bg-sage-300 group-focus-visible:bg-sage-300" />
        </div>
      </aside>
    </>
  )
}
