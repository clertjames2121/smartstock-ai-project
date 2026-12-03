// Checks that the frontend services can talk to the running backend.
//
//   npm run check-api              read-only: only logs in and reads data
//   npm run check-api -- --write   also creates a TEMPORARY test product and supplier, then deletes them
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
    console.log(`FAIL  ${name} -> ${getErrorMessage(error) || error.message}`)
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
await step('getDashboard', async () => `${(await dashboard.getDashboard()).totalProducts} product(s) counted`)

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
}

auth.logout()
await step('logout removed the token', () => !memory[TOKEN_KEY])

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed === 0 ? 0 : 1)