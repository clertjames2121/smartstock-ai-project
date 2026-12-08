import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import { homePathFor } from '../data/navigation.js'
import { getErrorMessage } from '../services/api.js'

export default function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault() // stop the browser from reloading the page
    setError('')
    setLoading(true)
    try {
      const session = await login(email, password) // asks the real backend
      navigate(homePathFor(session.role)) // admin -> Dashboard, staff -> Point of Sale
    } catch (err) {
      setError(err.isAppError ? err.message : getErrorMessage(err)) // e.g. "Invalid email or password" or "Cannot reach the server..."
    } finally {
      setLoading(false)
    }
  }

  const field = 'mt-1.5 h-12 w-full rounded-xl border border-line bg-white px-3.5 outline-none focus:border-brand-500 focus:ring-2 focus:ring-sage-100'
  const points = [
    ['Point of sale', 'Fast checkout with printed receipts'],
    ['Stock levels', 'Always counted from batches that are still good'],
    ['Expiry watch', 'See what to sell or pull before it expires'],
  ]
  return (
    <main className="grid min-h-screen bg-white lg:grid-cols-[46%_54%]">
      {/* Left: brand panel */}
      <section className="relative hidden flex-col justify-center bg-sage-100 px-16 py-20 lg:flex">
        <div className="absolute left-8 top-7 flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-brand-500 text-[13px] font-bold text-white">SS</span>
          <span className="text-lg font-semibold">SmartStock</span>
        </div>
        <p className="text-xs font-semibold uppercase tracking-[0.11em] text-muted">Store operations</p>
        <h1 className="mt-3 max-w-md text-5xl leading-[1.06]">One clear view of your entire store.</h1>
        <p className="mt-4 max-w-md text-[15px] text-muted">
          Sales, stock levels, expiration dates and counter operations, kept accurate throughout the day.
        </p>
        <ul className="mt-10 max-w-sm space-y-3">
          {points.map(([title, text]) => (
            <li key={title} className="rounded-2xl bg-white px-5 py-4 shadow-sm">
              <p className="text-sm font-semibold">{title}</p>
              <p className="text-xs text-muted">{text}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* Right: sign-in form */}
      <section className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-[390px]">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-brand-500 text-[13px] font-bold text-white">SS</span>
            <span className="text-lg font-semibold">SmartStock</span>
          </div>
          <p className="text-xs font-semibold uppercase tracking-[0.11em] text-muted">Secure store access</p>
          <h2 className="mt-2 font-serif text-[39px] leading-tight tracking-tight">Sign in to SmartStock</h2>
          <p className="mb-8 mt-2 text-muted">Enter your account details to continue.</p>

          <form onSubmit={handleSubmit} className="space-y-[18px]">
            <label className="block text-xs font-medium uppercase tracking-wider text-muted">
              Email address
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={`${field} text-sm normal-case tracking-normal text-ink`} />
            </label>
            <label className="block text-xs font-medium uppercase tracking-wider text-muted">
              Password
              <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className={`${field} text-sm normal-case tracking-normal text-ink`} />
            </label>
            {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
            <button type="submit" disabled={loading} className="flex h-[50px] w-full items-center justify-between rounded-xl bg-brand-500 px-5 text-[13px] font-semibold text-white hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-60">
              {loading ? 'Signing in...' : 'Sign in'}
              <ArrowRight size={17} />
            </button>
          </form>
        </div>
      </section>
    </main>
  )
}
