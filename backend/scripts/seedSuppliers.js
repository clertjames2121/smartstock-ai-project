// Adds 4 sample suppliers so the Suppliers page has something to show in a demo.
// Safe to run again: a supplier whose name already exists (any letter case) is skipped.
// Run once:  node scripts/seedSuppliers.js     (from inside the backend folder)
import { pool } from '../src/db.js'

// Made-up contact details. Notes are saved in the suppliers.notes column.
const samples = [
  { name: 'Davao Fresh Foods Trading', contact_person: 'Maria Santos', phone: '0917-000-0101', email: 'orders@davaofresh.example.com', address: 'Km 7, Lanang, Davao City', notes: 'Delivers every Monday and Thursday.' },
  { name: 'Mindanao Beverage Distributors', contact_person: 'Jose Reyes', phone: '0917-000-0102', email: 'sales@mindanaobev.example.com', address: 'Matina, Davao City', notes: 'Minimum order of 10 cases.' },
  { name: 'Digos Dairy Supply', contact_person: 'Ana Dela Cruz', phone: '0917-000-0103', email: 'hello@digosdairy.example.com', address: 'Zone 2, Digos City', notes: 'Cold chain delivery. Pay on delivery.' },
  { name: 'HomeCare Essentials PH', contact_person: 'Ramon Lim', phone: '0917-000-0104', email: 'trade@homecare.example.com', address: 'Bajada, Davao City', notes: null },
]

try {
  let added = 0
  for (const s of samples) {
    // Same rule as the API: names are compared without caring about capital letters.
    const [exists] = await pool.query('SELECT id FROM suppliers WHERE LOWER(name) = LOWER(?)', [s.name])
    if (exists.length > 0) continue // already there
    await pool.query('INSERT INTO suppliers SET ?', [s])
    added++
  }
  console.log(`Sample suppliers: ${added} added, ${samples.length - added} already existed.`)
} catch (err) {
  if (err.code === 'ER_BAD_FIELD_ERROR') {
    console.error('The suppliers table has no "notes" column yet. Run backend/migrations/002_add_supplier_notes.sql first.')
  } else {
    console.error('Could not add the sample suppliers:', err.code || err.message)
  }
  process.exitCode = 1
} finally {
  await pool.end()
}
