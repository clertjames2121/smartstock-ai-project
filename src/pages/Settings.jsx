
import { useState } from 'react'
import { AlertTriangle, Loader2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import { useSettings } from '../context/SettingsContext.jsx'
import { getErrorMessage } from '../services/api.js'
import * as settingsService from '../services/settingsService.js'
import { formatPHP } from '../utils/format.js'
import { businessFormError, passwordFormError, profileFormError } from '../utils/settingsForm.js'
import Card from '../components/Card.jsx'

const inputClass = 'mt-1 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-sage-100 disabled:bg-paper-2 disabled:text-muted'
const saveButton = 'rounded-xl bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-60'

function useSave() {
  const [status, setStatus] = useState({ saving: false, message: '', error: '' })

  const save = async (work, okMessage = 'Saved') => {
    setStatus({ saving: true, message: '', error: '' })
    try {
      await work()
      setStatus({ saving: false, message: okMessage, error: '' })
      return true
    } catch (err) {
      setStatus({ saving: false, message: '', error: getErrorMessage(err) })
      return false
    }
  }

  const fail = (error) => setStatus({ saving: false, message: '', error })

  return [status, save, fail]
}

function SaveNote({ status }) {
  if (status.saving) {
    return (
      <span className="flex items-center gap-1 text-sm text-muted" role="status">
        <Loader2 size={14} className="animate-spin" /> Saving...
      </span>
    )
  }

  if (status.error) {
    return <span className="text-sm text-red-600" role="alert">{status.error}</span>
  }

  if (status.message) {
    return <span className="text-sm text-brand-600" role="status">{status.message}</span>
  }

  return null
}

function Toggle({ checked, onChange, label, description, disabled }) {
  return (
    <label className={`flex items-center justify-between gap-4 py-3 ${disabled ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'}`}>
      <span>
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-muted">{description}</span>
      </span>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span className="relative h-6 w-11 shrink-0 rounded-full bg-slate-300 transition peer-checked:bg-brand-500 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-500 after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition peer-checked:after:translate-x-5" />
    </label>
  )
}

// ---- Business information -------------------------------------------------
function BusinessCard() {
  const { admin } = useAuth()
  const canEdit = admin?.role === 'admin'
  const { settings, updateSettings } = useSettings()

  const [form, setForm] = useState({
    businessName: settings.businessName,
    address: settings.address,
    phone: settings.phone,
    email: settings.email,
    receiptFooter: settings.receiptFooter,
  })

  const [status, save, fail] = useSave()

  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value })

  const submit = async (e) => {
    e.preventDefault()

    if (!canEdit) return

    const problem = businessFormError(form)
    if (problem) return fail(problem)

    await save(async () => {
      const saved = await updateSettings(form)

      setForm({
        businessName: saved.businessName,
        address: saved.address,
        phone: saved.phone,
        email: saved.email,
        receiptFooter: saved.receiptFooter,
      })
    })
  }

  const field = (label, name, props = {}) => (
    <label className="block text-sm font-medium">
      {label}
      <input
        name={name}
        value={form[name]}
        onChange={change}
        disabled={!canEdit}
        className={inputClass}
        {...props}
      />
    </label>
  )

  return (
    <Card title="Business information">
      <form onSubmit={submit} className="space-y-4">
        {field('Business name', 'businessName')}

        <div className="grid gap-4 sm:grid-cols-2">
          {field('Phone', 'phone', { type: 'tel' })}
          {field('Email', 'email', { type: 'email' })}
        </div>

        {field('Address', 'address')}
        {field('Receipt footer message', 'receiptFooter')}

        <p className="text-xs text-muted">
          The name, address, phone and footer appear on printed receipts.
        </p>

        {!canEdit && (
          <p className="text-xs text-muted">
            Only administrators can edit business information.
          </p>
        )}

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={status.saving || !canEdit}
            className={saveButton}
          >
            {status.saving ? 'Saving...' : 'Save business info'}
          </button>
          <SaveNote status={status} />
        </div>
      </form>
    </Card>
  )
}

// ---- User profile ---------------------------------------------------------
function ProfileCard() {
  const { admin, updateProfile } = useAuth()
  const [name, setName] = useState(admin.name)
  const [status, save, fail] = useSave()

  const submit = async (e) => {
    e.preventDefault()

    const problem = profileFormError(name)
    if (problem) return fail(problem)

    const worked = await save(() => updateProfile(name.trim()))

    if (worked) setName(name.trim())
  }

  return (
    <Card title="My profile">
      <form onSubmit={submit} className="space-y-4">
        <label className="block text-sm font-medium">
          Display name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={inputClass}
          />
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            Login email
            <input value={admin.email} disabled className={inputClass} />
          </label>

          <label className="block text-sm font-medium">
            Role
            <input
              value={admin.role === 'admin' ? 'Admin' : 'Staff'}
              disabled
              className={inputClass}
            />
          </label>
        </div>

        <p className="text-xs text-muted">
          Your display name is shown in the header. The login email and role cannot be changed here.
        </p>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={status.saving}
            className={saveButton}
          >
            {status.saving ? 'Saving...' : 'Save profile'}
          </button>
          <SaveNote status={status} />
        </div>
      </form>
    </Card>
  )
}

// ---- Change password ------------------------------------------------------
function PasswordCard() {
  const empty = { current: '', next: '', confirm: '' }
  const [form, setForm] = useState(empty)
  const [status, save, fail] = useSave()

  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value })

  const submit = async (e) => {
    e.preventDefault()

    const problem = passwordFormError(form)
    if (problem) return fail(problem)

    const worked = await save(
      () => settingsService.changePassword(form.current, form.next),
      'Password changed'
    )

    if (worked) setForm(empty)
  }

  const field = (label, name, autoComplete) => (
    <label className="block text-sm font-medium">
      {label}
      <input
        type="password"
        name={name}
        value={form[name]}
        onChange={change}
        autoComplete={autoComplete}
        className={inputClass}
      />
    </label>
  )

  return (
    <Card title="Change password">
      <form onSubmit={submit} className="space-y-4">
        {field('Current password', 'current', 'current-password')}

        <div className="grid gap-4 sm:grid-cols-2">
          {field('New password', 'next', 'new-password')}
          {field('Confirm new password', 'confirm', 'new-password')}
        </div>

        <p className="text-xs text-muted">
          Use at least 8 characters. You stay signed in after changing it.
        </p>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={status.saving}
            className={saveButton}
          >
            {status.saving ? 'Saving...' : 'Change password'}
          </button>
          <SaveNote status={status} />
        </div>
      </form>
    </Card>
  )
}

// ---- Notification preferences --------------------------------------------
function NotificationCard() {
  const { admin } = useAuth()
  const canEdit = admin?.role === 'admin'
  const { settings, updateSettings } = useSettings()
  const [status, save] = useSave()

  const turn = (patch) => save(
    () => updateSettings(patch),
    'Saved. The Dashboard updates right away.'
  )

  return (
    <Card title="Notification preferences">
      <div className="divide-y divide-line">
        <Toggle
          checked={settings.lowStockAlerts}
          disabled={status.saving || !canEdit}
          onChange={(v) => turn({ lowStockAlerts: v })}
          label="Low-stock alerts"
          description="Show the low-stock card on the Dashboard"
        />

        <Toggle
          checked={settings.expiryAlerts}
          disabled={status.saving || !canEdit}
          onChange={(v) => turn({ expiryAlerts: v })}
          label="Expiration alerts"
          description="Show the expired / expiring soon card on the Dashboard"
        />
      </div>

      <div className="mt-2 flex min-h-5 items-center">
        <SaveNote status={status} />
      </div>

      {!canEdit && (
        <p className="mt-2 text-xs text-muted">
          Only administrators can change notification preferences.
        </p>
      )}

      <p className="mt-1 text-xs text-muted">
        These are rule-based alerts, not AI. They are business-wide: they apply to everyone who uses this system.
      </p>
    </Card>
  )
}

// ---- The page -------------------------------------------------------------
export default function Settings() {
  const { loaded, loading, error, reload } = useSettings()

  return (
    <div className="max-w-3xl space-y-7">
      <div className="border-b border-line pb-6">
        <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.11em] text-muted">Store</p>
        <h1>Settings</h1>
        <p className="mt-1 text-sm text-muted">
          Saved in the database, so every device sees the same settings
        </p>
      </div>

      {!loaded && !error && (
        <p
          className="flex items-center justify-center gap-2 rounded-2xl bg-white p-10 text-sm text-muted shadow-sm"
          role="status"
        >
          <Loader2 size={16} className="animate-spin" /> Loading settings...
        </p>
      )}

      {!loaded && error && (
        <div
          className="rounded-2xl bg-white p-10 text-center text-sm text-red-700 shadow-sm"
          role="alert"
        >
          <p className="flex items-center justify-center gap-2 font-medium">
            <AlertTriangle size={16} /> Could not load the settings
          </p>
          <p className="mt-1 text-muted">{error}</p>
          <button
            onClick={reload}
            disabled={loading}
            className="mt-4 rounded-xl bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-60"
          >
            {loading ? 'Trying...' : 'Try again'}
          </button>
        </div>
      )}

      {loaded && (
        <>
          <BusinessCard />
          <ProfileCard />
          <PasswordCard />

          <Card title="Currency">
            <p className="text-sm">
              Philippine Peso (PHP, ₱). Example: <b>{formatPHP(1234.5)}</b>
            </p>
            <p className="mt-1 text-xs text-muted">
              All prices use PHP. Other currencies are not supported.
            </p>
          </Card>

          <NotificationCard />
        </>
      )}
    </div>
  )
}
