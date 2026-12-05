import { useNavigate } from 'react-router-dom'
import { LogOut, Menu } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'

export default function Header({ onMenuClick }) {
  const { admin, logout } = useAuth()
  const displayName = admin.name // the real name from the database (changed in Settings > Admin profile)
  const roleLabel = admin.role === 'admin' ? 'Admin' : 'Staff' // the real role, not always "Admin"
  const navigate = useNavigate()

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  const today = new Date().toLocaleDateString('en-PH', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
  })

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-slate-200 bg-white px-4 sm:px-6">
      <button onClick={onMenuClick} className="rounded-lg p-2 hover:bg-slate-100 lg:hidden" aria-label="Open menu">
        <Menu size={20} />
      </button>
      <p className="hidden text-sm text-slate-500 sm:block">{today}</p>
      <div className="ml-auto flex items-center gap-3">
        <div className="text-right leading-tight">
          <p className="text-sm font-medium">{displayName}</p>
          <p className="text-xs text-slate-500">{roleLabel}</p>
        </div>
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-600">
          {displayName.charAt(0).toUpperCase()}
        </span>
        <button onClick={handleLogout} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Log out" title="Log out">
          <LogOut size={18} />
        </button>
      </div>
    </header>
  )
}
