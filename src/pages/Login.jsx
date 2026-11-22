import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PackageCheck } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'

export default function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  const handleSubmit = (e) => {
    e.preventDefault() // stop the browser from reloading the page
    if (login(email, password)) navigate('/dashboard')
    else setError('Incorrect email or password.')
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-navy-900 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-xl">
        <div className="mb-6 flex flex-col items-center gap-2">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-500 text-white">
            <PackageCheck size={26} />
          </span>
          <h1 className="text-xl font-semibold">SmartStock AI</h1>
          <p className="text-sm text-slate-500">Sign in to manage your store</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block text-sm font-medium">
            Email
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100" />
          </label>
          <label className="block text-sm font-medium">
            Password
            <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100" />
          </label>
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
          <button type="submit" className="w-full rounded-lg bg-brand-500 py-2.5 font-medium text-white hover:bg-brand-600">
            Sign in
          </button>
        </form>

        <p className="mt-5 rounded-lg bg-slate-50 p-3 text-xs text-slate-500">
          Demo login: <b>admin@smartstock.com</b> / <b>admin123</b>
        </p>
      </div>
    </div>
  )
}
