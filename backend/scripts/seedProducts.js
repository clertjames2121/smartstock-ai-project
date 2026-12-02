// Adds 12 sample products (with sample stock) so the Products page has something to show in a demo.
// Safe to run again: a product whose SKU already exists is skipped, and no stock is added twice.
// Run once:  node scripts/seedProducts.js
import { pool } from '../src/db.js'

// [name, sku, category, cost, price, reorder level, stock, days until expiry]
const samples = [
  ['Bottled Water 500ml', '4800001000011', 'Beverages', 8, 15, 50, 240, 180],
  ['Instant Noodles', '4800001000028', 'Snacks', 10, 16, 40, 180, 120],
  ['Canned Sardines 155g', '4800001000035', 'Canned Goods', 18, 26, 30, 120, 400],
  ['White Bread', '4800001000042', 'Bakery', 38, 52, 20, 35, 3],
  ['Fresh Milk 1L', '4800001000059', 'Dairy', 85, 110, 20, 6, 4],
  ['Eggs (Tray of 30)', '4800001000066', 'Others', 195, 235, 15, 4, 10],
  ['Cooking Oil 1L', '4800001000073', 'Household', 88, 115, 25, 9, 500],
  ['Laundry Soap', '4800001000080', 'Household', 22, 32, 20, 7, 500],
  ['Yogurt Cup', '4800001000097', 'Dairy', 24, 35, 15, 40, 5],
  ['Shampoo Sachet', '4800001000103', 'Toiletries', 3, 6, 100, 0, 700],
  ['Potato Chips 60g', '4800001000110', 'Snacks', 20, 30, 25, 95, 120],
  ['Orange Juice 1L', '4800001000127', 'Beverages', 60, 85, 20, 48, 180],
]

let added = 0
for (const [name, sku, category, cost, price, reorder, stock, days] of samples) {
  const [exists] = await pool.query('SELECT id FROM products WHERE sku = ?', [sku])
  if (exists.length > 0) continue // already there

  const [result] = await pool.query(
    'INSERT INTO products (name, sku, category, cost_price, selling_price, reorder_level) VALUES (?, ?, ?, ?, ?, ?)',
    [name, sku, category, cost, price, reorder]
  )
  added++

  if (stock > 0) {
    const [batch] = await pool.query(
      'INSERT INTO batches (product_id, batch_code, quantity, expiry_date) VALUES (?, ?, ?, DATE_ADD(CURDATE(), INTERVAL ? DAY))',
      [result.insertId, 'B-001', stock, days]
    )
    await pool.query(
      "INSERT INTO stock_movements (product_id, batch_id, type, quantity, note) VALUES (?, ?, 'in', ?, 'Opening balance (sample data)')",
      [result.insertId, batch.insertId, stock]
    )
  }
}

console.log(`Sample products: ${added} added, ${samples.length - added} already existed.`)
await pool.end()