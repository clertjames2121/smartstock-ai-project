// Starter products. Used only the first time the app runs;
// after that, products live in LocalStorage.
export const categories = ['Beverages', 'Canned Goods', 'Snacks', 'Dairy', 'Bakery', 'Toiletries', 'Household', 'Others']

const p = (id, name, sku, category, costPrice, sellingPrice, stock, reorderLevel) =>
  ({ id, name, sku, category, costPrice, sellingPrice, stock, reorderLevel })

export const initialProducts = [
  p('p1', 'Bottled Water 500ml', '4800001000011', 'Beverages', 8, 15, 240, 50),
  p('p2', 'Instant Noodles', '4800001000028', 'Snacks', 10, 16, 180, 40),
  p('p3', 'Canned Sardines 155g', '4800001000035', 'Canned Goods', 18, 26, 120, 30),
  p('p4', 'White Bread', '4800001000042', 'Bakery', 38, 52, 35, 20),
  p('p5', 'Fresh Milk 1L', '4800001000059', 'Dairy', 85, 110, 6, 20),
  p('p6', 'Eggs (Tray of 30)', '4800001000066', 'Others', 195, 235, 4, 15),
  p('p7', 'Cooking Oil 1L', '4800001000073', 'Household', 88, 115, 9, 25),
  p('p8', 'Laundry Soap', '4800001000080', 'Household', 22, 32, 7, 20),
  p('p9', 'Yogurt Cup', '4800001000097', 'Dairy', 24, 35, 40, 15),
  p('p10', 'Shampoo Sachet', '4800001000103', 'Toiletries', 3, 6, 0, 100),
  p('p11', 'Potato Chips 60g', '4800001000110', 'Snacks', 20, 30, 95, 25),
  p('p12', 'Orange Juice 1L', '4800001000127', 'Beverages', 60, 85, 48, 20),
]
