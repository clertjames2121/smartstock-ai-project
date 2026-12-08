// Reusable summary card: small label, big number, hint and a soft icon chip. `tone` picks the icon color.
// `dark` makes it the highlighted (forest-green) card.
const tones = {
  green: 'bg-sage-100 text-brand-600',
  blue: 'bg-blue-100 text-blue-600',
  orange: 'bg-orange-100 text-orange-600',
  red: 'bg-red-100 text-red-700',
}

export default function StatCard({ label, value, hint, icon: Icon, tone = 'green', dark = false }) {
  return (
    <div className={`flex min-h-[136px] items-start justify-between gap-3 rounded-2xl p-6 ${dark ? 'bg-ink text-paper' : 'bg-white shadow-sm'}`}>
      <div className="min-w-0">
        <p className={`text-xs font-medium uppercase tracking-wider ${dark ? 'text-sand' : 'text-muted'}`}>{label}</p>
        <p className="mt-3 truncate text-[27px] font-semibold leading-tight tracking-tight">{value}</p>
        {hint && <p className={`mt-1 text-xs ${dark ? 'text-sand' : 'text-muted'}`}>{hint}</p>}
      </div>
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${dark ? 'bg-navy-800 text-sage-100' : tones[tone]}`}>
        <Icon size={20} />
      </span>
    </div>
  )
}
