// Generic white rounded card with a title. Used for charts and lists.
export default function Card({ title, action, children, className = '' }) {
  return (
    <section className={`rounded-2xl bg-white p-6 shadow-sm ${className}`}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-[17px] font-semibold tracking-tight">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}
