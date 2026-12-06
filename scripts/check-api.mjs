// Checks that the frontend services can talk to the running backend.
//
//   npm run check-api              read-only: logs in and reads data (plus a few requests that are rejected on purpose)
//   npm run check-api -- --write   also creates a TEMPORARY test product and supplier (then deletes them) and briefly changes
//                                  the business settings and display name (then puts the original values back)
//
// Start the backend first (npm start inside backend/).

const email = process.env.CHECK_EMAIL || 'admin@smartstock.com'
const password = process.env.CHECK_PASSWORD || 'admin123'
const withWrites = process.argv.includes('--write')

// Node has no browser localStorage, so use a tiny stand-in.
const memory = {}
globalThis.localStorage = {
  getItem: (key) => memory[key] ?? null,
  setItem: (key, value) => { memory[key] = String(value) },
  removeItem: (key) => { delete memory[key] },
}

const { getErrorMessage, TOKEN_KEY } = await import('../src/services/api.js')
const auth = await import('../src/services/authService.js')
const products = await import('../src/services/productService.js')
const suppliers = await import('../src/services/supplierService.js')
const inventory = await import('../src/services/inventoryService.js')
const sales = await import('../src/services/salesService.js')
const dashboard = await import('../src/services/dashboardService.js')
const reports = await import('../src/services/reportService.js')
const settings = await import('../src/services/settingsService.js')
const forecast = await import('../src/services/forecastService.js')
const { addDays } = await import('../src/utils/expiry.js')

let passed = 0
let failed = 0

// Runs one check. A check passes when it does not throw (and returns true/undefined).
async function step(name, fn) {
  try {
    const result = await fn()
    if (result === false) throw new Error('unexpected result')
    console.log(`PASS  ${name}${typeof result === 'string' ? ' -> ' + result : ''}`)
    passed++
  } catch (error) {
    // Network/HTTP errors get the friendly text; a failed check of our own shows its own message.
    console.log(`FAIL  ${name} -> ${error.response || error.code ? getErrorMessage(error) : error.message}`)
    failed++
  }
}

// A check that is EXPECTED to fail with a given message.
async function expectError(name, fn, textInMessage) {
  try {
    await fn()
    console.log(`FAIL  ${name} -> it should have failed`)
    failed++
  } catch (error) {
    const message = getErrorMessage(error)
    const ok = message.includes(textInMessage)
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} -> "${message}"`)
    ok ? passed++ : failed++
  }
}

console.log(`Checking the backend with ${withWrites ? 'read + write' : 'read-only'} tests...\n`)

await expectError('login with a wrong password', () => auth.login(email, 'wrong-password'), 'Invalid email or password')
await expectError('read products without logging in', () => products.getProducts(), 'Not authenticated')
await step('login', async () => `${(await auth.login(email, password)).name}`)
await step('token was saved', () => Boolean(memory[TOKEN_KEY]))

await step('getProducts (numbers are real numbers)', async () => {
  const list = await products.getProducts()
  if (list.length > 0) {
    const p = list[0]
    if (typeof p.sellingPrice !== 'number' || typeof p.stock !== 'number') throw new Error('prices/stock are not numbers')
  }
  return `${list.length} product(s)`
})
await step('getSuppliers', async () => `${(await suppliers.getSuppliers()).length} supplier(s)`)
await step('getBatches (status codes are mapped)', async () => {
  const list = await inventory.getBatches()
  const allowed = ['expired', 'soon', 'warning', 'safe']
  if (list.some((b) => !allowed.includes(b.status))) throw new Error('unknown status code')
  return `${list.length} batch(es)`
})
await step('getMovements', async () => `${(await inventory.getMovements()).length} movement(s)`)
await step('getSales', async () => `${(await sales.getSales()).length} sale(s)`)
// ---- Dashboard: the response must have the right shape, real numbers and agree with the other endpoints ----
const isNum = (v) => typeof v === 'number' && Number.isFinite(v)
const round2 = (n) => Math.round(n * 100) / 100
let dash // the dashboard answer, shared by the checks below

await step('getDashboard (all fields present, numbers are real numbers)', async () => {
  dash = await dashboard.getDashboard()
  if (![dash.totalProducts, dash.totalStock, dash.today?.count, dash.today?.revenue].every(isNum)) {
    throw new Error('totalProducts, totalStock, today.count or today.revenue is not a number')
  }
  for (const key of ['lowStock', 'expiring', 'salesLast7Days', 'bestSellers', 'recentTransactions']) {
    if (!Array.isArray(dash[key])) throw new Error(`${key} is not a list`)
  }
  return `${dash.totalProducts} product(s), ${dash.totalStock} unit(s)`
})
await step('dashboard sales chart has 7 consecutive days (zero-sales days included)', async () => {
  const days = dash.salesLast7Days
  if (days.length !== 7) throw new Error(`expected 7 days, got ${days.length}`)
  for (const [i, d] of days.entries()) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date) || typeof d.day !== 'string' || !isNum(d.revenue) || d.revenue < 0) {
      throw new Error(`day ${i + 1} is malformed`)
    }
    if (i > 0 && Date.parse(d.date) - Date.parse(days[i - 1].date) !== 86400000) throw new Error('days are not consecutive')
  }
  return `${days[0].date} to ${days[6].date}, ${days.filter((d) => d.revenue === 0).length} day(s) with no sales`
})
await step('dashboard totals agree with the product list', async () => {
  const list = await products.getProducts()
  const stock = list.reduce((sum, p) => sum + p.stock, 0)
  if (dash.totalProducts !== list.length) throw new Error(`totalProducts ${dash.totalProducts} vs ${list.length} products`)
  if (dash.totalStock !== stock) throw new Error(`totalStock ${dash.totalStock} vs ${stock} units in the product list`)
  const low = list.filter((p) => p.stock <= p.reorderLevel).length
  if (dash.lowStock.length !== low) throw new Error(`${dash.lowStock.length} low-stock alerts vs ${low} products at/below reorder level`)
  return `${low} low-stock product(s)`
})
await step('dashboard alert lists follow the rules', async () => {
  for (const p of dash.lowStock) {
    if (!isNum(p.stock) || !isNum(p.reorderLevel) || p.stock > p.reorderLevel) throw new Error(`"${p.name}" is not low on stock`)
  }
  for (const b of dash.expiring) {
    if (!isNum(b.daysLeft) || b.daysLeft > 7 || !(b.quantity > 0)) throw new Error(`batch ${b.id} should not be in the expiring list`)
  }
  const dates = dash.expiring.map((b) => b.expiryDate)
  if (dates.some((d, i) => i > 0 && d < dates[i - 1])) throw new Error('expiring batches are not sorted by date')
  return `${dash.lowStock.length} low-stock, ${dash.expiring.length} expired/expiring`
})
await step('dashboard best sellers are sorted (most sold first, ties A-Z) and limited to 5', async () => {
  const list = dash.bestSellers
  if (list.length > 5) throw new Error(`${list.length} best sellers`)
  list.forEach((p, i) => {
    if (!isNum(p.sold) || p.sold <= 0) throw new Error(`"${p.name}" has no valid sold count`)
    if (i === 0) return
    const prev = list[i - 1]
    if (p.sold > prev.sold) throw new Error('not sorted by units sold')
    if (p.sold === prev.sold && p.name.toLowerCase() < prev.name.toLowerCase()) throw new Error('ties are not sorted A-Z')
  })
  return `${list.length} product(s)`
})
await step('dashboard recent transactions match the sales history (receipt, total, item units)', async () => {
  const recent = dash.recentTransactions
  if (recent.length > 5) throw new Error(`${recent.length} recent transactions`)
  const history = await sales.getSales()
  recent.forEach((t, i) => {
    if (!isNum(t.total) || !Number.isInteger(t.items) || t.items < 1 || typeof t.receiptNo !== 'string' || !t.time) {
      throw new Error(`transaction ${t.id} is malformed`)
    }
    const real = history[i]
    if (!real || real.id !== t.id || real.receipt_no !== t.receiptNo || round2(Number(real.total)) !== t.total) {
      throw new Error(`transaction ${t.id} does not match the sales history`)
    }
  })
  return `${recent.length} transaction(s)`
})
await step("dashboard today's sales and revenue match the sales history", async () => {
  const today = dash.salesLast7Days.at(-1) // the last chart day is "today" according to the database
  const todays = await sales.getSales(today.date, today.date)
  if (todays.length >= 200) return `skipped (more than 200 sales today)`
  const revenue = round2(todays.reduce((sum, s) => sum + Number(s.total), 0))
  if (dash.today.count !== todays.length) throw new Error(`today.count ${dash.today.count} vs ${todays.length} sale(s) in the history`)
  if (round2(dash.today.revenue) !== revenue) throw new Error(`today.revenue ${dash.today.revenue} vs ${revenue} in the history`)
  if (round2(today.revenue) !== revenue) throw new Error(`last chart day ${today.revenue} vs ${revenue} in the history`)
  return `${dash.today.count} sale(s), revenue ${revenue}`
})

// ---- Reports: real numbers, consistent with each other and with the dashboard, products and sales history ----
let salesReport // the all-time sales report, shared by the checks below

await step('getSalesReport (all time): numbers add up', async () => {
  salesReport = await reports.getSalesReport('', '')
  const { summary } = salesReport
  if (!Object.values(summary).every(isNum)) throw new Error('a summary value is not a number')
  if (round2(summary.revenue) !== round2(summary.grossSales - summary.discounts)) throw new Error('revenue is not gross sales minus discounts')
  if (round2(summary.profit) !== round2(summary.revenue - summary.cost)) throw new Error('profit is not revenue minus cost')
  if (summary.transactions > 0 && round2(summary.average) !== round2(summary.revenue / summary.transactions)) throw new Error('average sale is wrong')
  return `${summary.transactions} sale(s), revenue ${summary.revenue}, profit ${summary.profit}`
})
await step('sales report: daily, weekly and monthly series all add up to the revenue', async () => {
  const { summary, series } = salesReport
  for (const mode of ['daily', 'weekly', 'monthly']) {
    const revenue = round2(series[mode].reduce((sum, row) => sum + row.revenue, 0))
    const count = series[mode].reduce((sum, row) => sum + row.transactions, 0)
    if (revenue !== round2(summary.revenue)) throw new Error(`${mode} series revenue ${revenue} vs ${summary.revenue}`)
    if (count !== summary.transactions) throw new Error(`${mode} series has ${count} transaction(s) vs ${summary.transactions}`)
  }
  return `${salesReport.series.daily.length} day(s) with sales`
})
await step('sales report matches the sales history (receipt numbers and totals)', async () => {
  const history = await sales.getSales()
  if (history.length >= 200) return 'skipped (more than 200 sales)'
  const revenue = round2(history.reduce((sum, s) => sum + Number(s.total), 0))
  if (salesReport.summary.transactions !== history.length) throw new Error(`${salesReport.summary.transactions} vs ${history.length} sale(s) in the history`)
  if (round2(salesReport.summary.revenue) !== revenue) throw new Error(`revenue ${salesReport.summary.revenue} vs ${revenue} in the history`)
  salesReport.transactions.forEach((t, i) => {
    if (t.receiptNo !== history[i].receipt_no || round2(t.total) !== round2(Number(history[i].total))) throw new Error(`transaction ${t.receiptNo} does not match the history`)
  })
  return `${history.length} sale(s)`
})
await step("sales report for today matches the dashboard", async () => {
  const today = dash.salesLast7Days.at(-1).date
  const { summary } = await reports.getSalesReport(today, today)
  if (summary.transactions !== dash.today.count) throw new Error(`${summary.transactions} sale(s) vs dashboard ${dash.today.count}`)
  if (round2(summary.revenue) !== round2(dash.today.revenue)) throw new Error(`revenue ${summary.revenue} vs dashboard ${dash.today.revenue}`)
  return `${summary.transactions} sale(s), revenue ${summary.revenue}`
})
await expectError('sales report rejects a backwards date range', () => reports.getSalesReport('2026-12-31', '2026-12-01'), 'must not be after')
await step('getBestSellers matches the dashboard top 5', async () => {
  const best = await reports.getBestSellers('', '', 5)
  if (best.length !== dash.bestSellers.length) throw new Error(`${best.length} vs ${dash.bestSellers.length} best seller(s)`)
  best.forEach((p, i) => {
    if (p.name !== dash.bestSellers[i].name || p.quantity !== dash.bestSellers[i].sold) throw new Error(`#${i + 1} "${p.name}" (${p.quantity}) differs from the dashboard`)
  })
  return `${best.length} product(s)`
})
await step('best sellers units add up to the sales report units', async () => {
  const best = await reports.getBestSellers('', '', 50)
  const units = best.reduce((sum, p) => sum + p.quantity, 0)
  if (units !== salesReport.summary.units) throw new Error(`${units} unit(s) vs ${salesReport.summary.units} in the sales report`)
  return `${units} unit(s)`
})
await step('getInventoryReport matches the product list and the dashboard', async () => {
  const inv = await reports.getInventoryReport()
  const list = await products.getProducts()
  const units = list.reduce((sum, p) => sum + p.stock, 0)
  const costValue = round2(list.reduce((sum, p) => sum + p.stock * p.costPrice, 0))
  if (inv.summary.totalProducts !== list.length) throw new Error(`${inv.summary.totalProducts} vs ${list.length} product(s)`)
  if (inv.summary.units !== units) throw new Error(`${inv.summary.units} vs ${units} unit(s)`)
  if (round2(inv.summary.costValue) !== costValue) throw new Error(`cost value ${inv.summary.costValue} vs ${costValue}`)
  if (inv.lowStock.length !== dash.lowStock.length) throw new Error(`${inv.lowStock.length} vs ${dash.lowStock.length} low-stock product(s) on the dashboard`)
  if (inv.byCategory.reduce((sum, c) => sum + c.units, 0) !== units) throw new Error('category units do not add up')
  const batches = await inventory.getBatches()
  const statusTotal = Object.values(inv.batchStatus).reduce((sum, n) => sum + n, 0)
  if (statusTotal !== batches.length) throw new Error(`${statusTotal} batch(es) by status vs ${batches.length} batch(es) with stock`)
  return `${units} unit(s), cost value ${costValue}`
})

// ---- Module 10: AI Forecasting (read-only checks: nothing is changed) ----
await step('getForecast stock matches the product list (sellable + expired = total stock)', async () => {
  const f = await forecast.getForecast(30)
  const list = await products.getProducts()
  if (f.products.length !== list.length) throw new Error(`${f.products.length} vs ${list.length} product(s)`)
  for (const p of list) {
    const row = f.products.find((r) => r.productId === p.id)
    if (!row) throw new Error(`${p.name} is missing from the forecast`)
    if (row.stock + row.expiredUnits !== p.stock) throw new Error(`${p.name}: ${row.stock} + ${row.expiredUnits} expired vs ${p.stock} in stock`)
  }
  return `${list.length} product(s)`
})
await step('getForecast units sold match the Sales report for the same days', async () => {
  const f = await forecast.getForecast(30)
  const report = await reports.getSalesReport(addDays(-29), addDays(0))
  if (f.summary.unitsSold !== report.summary.units) throw new Error(`${f.summary.unitsSold} vs ${report.summary.units} unit(s) in the sales report`)
  const bySum = f.products.reduce((sum, p) => sum + p.unitsSold, 0)
  if (bySum !== f.summary.unitsSold) throw new Error(`products add up to ${bySum}, summary says ${f.summary.unitsSold}`)
  return `${f.summary.unitsSold} unit(s), ${f.assumptions.historyDays} day(s) of history`
})
await step('getForecast numbers are sensible (no negatives, risk codes known)', async () => {
  const f = await forecast.getForecast(14)
  for (const p of f.products) {
    for (const n of [p.stock, p.avgDaily, p.forecast7, p.forecast30, p.reorder, p.unitsAtRisk]) {
      if (n < 0 || !Number.isFinite(n)) throw new Error(`${p.name} has an invalid number`)
    }
    if (!['out', 'critical', 'soon', 'ok', 'none'].includes(p.stockoutRisk)) throw new Error(`${p.name}: unknown stockout risk`)
    if (p.stock === 0 && p.stockoutRisk !== 'out') throw new Error(`${p.name} has no stock but is not marked out`)
  }
  return `${f.products.length} product(s) checked`
})
await expectError('getForecast rejects a window outside 7 to 90 days', () => forecast.getForecast(5), 'days must be')
await expectError('explainForecast rejects a window outside 7 to 90 days (no AI call is made)', () => forecast.explainForecast(5), 'days must be')

// ---- Module 9: Settings (read-only checks: nothing is changed) ----
await step('getSettings (names are camelCase, switches are real booleans)', async () => {
  const s = await settings.getSettings()
  const textOk = ['businessName', 'address', 'phone', 'email', 'receiptFooter'].every((k) => typeof s[k] === 'string')
  const switchOk = typeof s.lowStockAlerts === 'boolean' && typeof s.expiryAlerts === 'boolean'
  if (!textOk || !switchOk || !s.businessName) throw new Error('unexpected settings shape')
  return `"${s.businessName}", low-stock ${s.lowStockAlerts ? 'on' : 'off'}, expiry ${s.expiryAlerts ? 'on' : 'off'}`
})
await expectError('change password with a wrong current password is rejected', () => settings.changePassword('definitely-wrong-password', 'some-new-password'), 'Current password is incorrect')
await step('a wrong current password does NOT sign you out (400, not 401)', () => Boolean(memory[TOKEN_KEY]))
await expectError('change password to a too-short password is rejected', () => settings.changePassword(password, 'abc'), 'at least 8 characters')

if (withWrites) {
  const sku = 'CHECK-' + Date.now()
  let productId
  let supplierId
  let batchId

  await step('createSupplier (with notes)', async () => { supplierId = await suppliers.createSupplier({ name: 'Check Supplier', contactPerson: 'Test', phone: '0900', email: '', address: '', notes: 'Check note' }); return `id ${supplierId}` })
  await step('supplier notes were saved and the id is a real number', async () => {
    const s = (await suppliers.getSuppliers()).find((x) => x.id === supplierId)
    return s && s.notes === 'Check note' && typeof s.id === 'number'
  })
  await expectError('duplicate supplier name is rejected (any letter case)', () => suppliers.createSupplier({ name: 'CHECK supplier', contactPerson: '', phone: '', email: '', address: '', notes: '' }), 'already exists')
  await step('createProduct (with supplier)', async () => {
    productId = await products.createProduct({ name: 'Check Product', sku, category: 'Others', costPrice: 5, sellingPrice: 9, reorderLevel: 3, supplierId })
    return `id ${productId}`
  })
  await step('product appears in getProducts with the right values', async () => {
    const p = (await products.getProducts()).find((x) => x.id === productId)
    return p && p.sellingPrice === 9 && p.supplierId === supplierId && p.stock === 0
  })
  await step('supplier lists its linked product', async () => {
    const s = (await suppliers.getSuppliers()).find((x) => x.id === supplierId)
    return s && s.productCount === 1 && s.products[0].id === productId
  })
  await step('updateProduct (supplier set to None)', async () => {
    await products.updateProduct(productId, { name: 'Check Product 2', sku, category: 'Others', costPrice: 5, sellingPrice: 10, reorderLevel: 3, supplierId: '' })
    const p = (await products.getProducts()).find((x) => x.id === productId)
    return p.name === 'Check Product 2' && p.sellingPrice === 10 && p.supplierId === ''
  })
  await expectError('duplicate SKU is rejected', () => products.createProduct({ name: 'Dup', sku, costPrice: 1, sellingPrice: 2, reorderLevel: 1, supplierId: '' }), 'already exists')
  await step('stockIn creates a batch', async () => {
    await inventory.stockIn({ productId, quantity: 12, expiryDate: '2027-12-31', batchNo: 'CHK-1', note: 'connection check' })
    const batch = (await inventory.getBatches()).find((b) => b.productId === productId)
    batchId = batch?.id
    return batch && batch.quantity === 12 && batch.batchNo === 'CHK-1'
  })
  await step('adjustBatch sets the counted quantity', async () => {
    await inventory.adjustBatch({ batchId, newQuantity: 10, note: 'count' })
    const batch = (await inventory.getBatches()).find((b) => b.id === batchId)
    const p = (await products.getProducts()).find((x) => x.id === productId)
    return batch.quantity === 10 && p.stock === 10
  })
  await step('deleteProduct', async () => { await products.deleteProduct(productId); return !(await products.getProducts()).some((x) => x.id === productId) })
  await step('deleteSupplier', async () => { await suppliers.deleteSupplier(supplierId); return !(await suppliers.getSuppliers()).some((x) => x.id === supplierId) })
  await step('deleting a supplier keeps its products (supplier becomes empty)', async () => {
    const id2 = await suppliers.createSupplier({ name: 'Check Supplier 2', contactPerson: '', phone: '', email: '', address: '', notes: '' })
    const pid = await products.createProduct({ name: 'Check Product 3', sku: sku + '-B', category: 'Others', costPrice: 1, sellingPrice: 2, reorderLevel: 1, supplierId: id2 })
    await suppliers.deleteSupplier(id2)
    const p = (await products.getProducts()).find((x) => x.id === pid)
    await products.deleteProduct(pid)
    return Boolean(p) && p.supplierId === ''
  })

  // ---- Module 9: Settings (changes real settings for a moment, then puts the original values back) ----
  let originalSettings
  await step('updateSettings changes business info and an alert switch (then restores them)', async () => {
    originalSettings = await settings.getSettings()
    try {
      const saved = await settings.updateSettings({ businessName: '  CHECK Store  ', receiptFooter: 'check footer', lowStockAlerts: !originalSettings.lowStockAlerts })
      const again = await settings.getSettings()
      return saved.businessName === 'CHECK Store' // spaces were trimmed by the backend
        && again.businessName === 'CHECK Store'
        && again.receiptFooter === 'check footer'
        && again.lowStockAlerts === !originalSettings.lowStockAlerts
        && again.expiryAlerts === originalSettings.expiryAlerts // the other switch was not touched
    } finally {
      await settings.updateSettings(originalSettings)
    }
  })
  await step('the original settings were restored', async () => JSON.stringify(await settings.getSettings()) === JSON.stringify(originalSettings))
  await expectError('updateSettings rejects a blank business name', () => settings.updateSettings({ businessName: '   ' }), 'Business name is required')
  await step('updateProfile changes the display name (then restores it)', async () => {
    const originalName = (await auth.login(email, password)).name
    try {
      const updated = await settings.updateProfile('CHECK Name')
      const loginName = (await auth.login(email, password)).name // the login answer reads the database
      return updated.name === 'CHECK Name' && updated.email === email && loginName === 'CHECK Name'
    } finally {
      await settings.updateProfile(originalName)
    }
  })
}

auth.logout()
await step('logout removed the token', () => !memory[TOKEN_KEY])

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed === 0 ? 0 : 1)