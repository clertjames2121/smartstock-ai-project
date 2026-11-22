import { Construction } from 'lucide-react'

export default function ComingSoon({ title }) {
  return (
    <div className="mx-auto mt-16 max-w-md rounded-2xl bg-white p-10 text-center shadow-sm">
      <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-orange-100 text-orange-600">
        <Construction size={26} />
      </span>
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="mt-2 text-sm text-slate-500">
        This module is a placeholder and will be built in a later phase.
      </p>
    </div>
  )
}
