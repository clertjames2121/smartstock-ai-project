import { Menu } from 'lucide-react'

// Slim top bar: the menu button on phones and today's date. The user name and Log out live in the sidebar now.
export default function Header({ onMenuClick }) {
  const today = new Date().toLocaleDateString('en-PH', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
  })

  return (
    <header className="flex h-14 items-center gap-3 px-4 sm:px-8 lg:px-12 lg:pt-6">
      <button onClick={onMenuClick} className="rounded-lg p-2 hover:bg-paper-2 lg:hidden" aria-label="Open menu">
        <Menu size={20} />
      </button>
      <p className="text-xs font-semibold uppercase tracking-[0.11em] text-muted">{today}</p>
    </header>
  )
}
