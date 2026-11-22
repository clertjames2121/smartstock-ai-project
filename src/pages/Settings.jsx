import { useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import { useSettings } from '../context/SettingsContext.jsx'
import { formatPHP } from '../utils/format.js'
import Card from '../components/Card.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'

const inputClass = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100'
const saveButton = 'rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600'

function Toggle({ checked, onChange, label, description }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 py-3">
      <span><span className="block text-sm font-medium">{label}</span><span className="block text-xs text-slate-500">{description}</span></span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span className="relative h-6 w-11 shrink-0 rounded-full bg-slate-300 transition peer-checked:bg-brand-500 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-500 after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition peer-checked:after:translate-x-5" />
    </label>
  )
}

export default function Settings() {
  const { admin } = useAuth()
  const { settings, updateSettings, resetDemoData } = useSettings()
  const [business, setBusiness] = useState({
    businessName: settings.businessName, address: settings.address, phone: settings.phone,
    email: settings.email, receiptFooter: settings.receiptFooter,
  })
  const [adminName, setAdminName] = useState(settings.adminName)
  const [saved, setSaved] = useState('') // which section was just saved
  const [confirmReset, setConfirmReset] = useState(false)

  const flash = (section) => { setSaved(section); setTimeout(() => setSaved(''), 2000) }
  const changeBusiness = (e) => setBusiness({ ...business, [e.target.name]: e.target.value })

  const saveBusiness = (e) => {
    e.preventDefault()
    updateSettings({ ...business, businessName: business.businessName.trim() })
    flash('business')
  }
  const saveProfile = (e) => {
    e.preventDefault()
    updateSettings({ adminName: adminName.trim() })
    flash('profile')
  }

  const field = (label, name, props = {}) => (
    <label className="block text-sm font-medium">
      {label}
      <input name={name} value={business[name]} onChange={changeBusiness} className={inputClass} {...props} />
    </label>
  )
  const savedNote = (section) => saved === section && <span className="text-sm text-brand-600">Saved</span>

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Settings</h1>
        <p className="text-sm text-slate-500">Saved in this browser (LocalStorage)</p>
      </div>

      <Card title="Business information">
        <form onSubmit={saveBusiness} className="space-y-4">
          {field('Business name', 'businessName', { required: true })}
          <div className="grid gap-4 sm:grid-cols-2">
            {field('Phone', 'phone', { type: 'tel' })}
            {field('Email', 'email', { type: 'email' })}
          </div>
          {field('Address', 'address')}
          {field('Receipt footer message', 'receiptFooter')}
          <p className="text-xs text-slate-400">The name, address, phone and footer appear on printed receipts.</p>
          <div className="flex items-center gap-3"><button type="submit" className={saveButton}>Save business info</button>{savedNote('business')}</div>
        </form>
      </Card>

      <Card title="Admin profile">
        <form onSubmit={saveProfile} className="space-y-4">
          <label className="block text-sm font-medium">
            Display name
            <input value={adminName} onChange={(e) => setAdminName(e.target.value)} required className={inputClass} />
          </label>
          <label className="block text-sm font-medium">
            Login email
            <input value={admin.email} disabled className={`${inputClass} bg-slate-50 text-slate-500`} />
          </label>
          <p className="text-xs text-slate-400">The login email and password are fixed for this demo. Real account management comes with the backend.</p>
          <div className="flex items-center gap-3"><button type="submit" className={saveButton}>Save profile</button>{savedNote('profile')}</div>
        </form>
      </Card>

      <Card title="Currency">
        <p className="text-sm">Philippine Peso (PHP, ₱). Example: <b>{formatPHP(1234.5)}</b></p>
        <p className="mt-1 text-xs text-slate-400">All prices use PHP. Other currencies are not supported.</p>
      </Card>

      <Card title="Notification preferences">
        <div className="divide-y divide-slate-100">
          <Toggle checked={settings.lowStockAlerts} onChange={(v) => updateSettings({ lowStockAlerts: v })}
            label="Low-stock alerts" description="Show the low-stock card on the Dashboard" />
          <Toggle checked={settings.expiryAlerts} onChange={(v) => updateSettings({ expiryAlerts: v })}
            label="Expiration alerts" description="Show the expired / expiring soon card on the Dashboard" />
        </div>
        <p className="mt-2 text-xs text-slate-400">These are rule-based alerts, not AI. Changes apply right away.</p>
      </Card>

      <Card title="Demo data">
        <p className="text-sm text-slate-600">Reset products, batches, sales, suppliers and settings back to the original sample data.</p>
        <button onClick={() => setConfirmReset(true)} className="mt-3 rounded-lg border border-red-300 px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50">Reset demo data</button>
      </Card>

      {confirmReset && (
        <ConfirmDialog title="Reset all demo data?" confirmLabel="Reset data"
          message="This removes everything you added and restores the sample data. You will stay logged in."
          onConfirm={resetDemoData} onCancel={() => setConfirmReset(false)} />
      )}
    </div>
  )
}
