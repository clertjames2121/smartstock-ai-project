// Sample data for Phase 1 only. Later phases replace this with real
// products and batches from shared state, then from the MySQL backend.

export const summaryStats = {
  totalProducts: 148,
  totalStock: 3265,
  todaySales: 42,
  todayRevenue: 12840.5,
}

export const salesOverview = [
  { day: 'Mon', revenue: 9800 },
  { day: 'Tue', revenue: 11200 },
  { day: 'Wed', revenue: 8700 },
  { day: 'Thu', revenue: 13400 },
  { day: 'Fri', revenue: 15900 },
  { day: 'Sat', revenue: 18200 },
  { day: 'Sun', revenue: 12840 },
]

export const inventorySummary = [
  { category: 'Beverages', units: 820 },
  { category: 'Canned Goods', units: 640 },
  { category: 'Snacks', units: 575 },
  { category: 'Dairy', units: 310 },
  { category: 'Toiletries', units: 450 },
  { category: 'Others', units: 470 },
]

export const bestSellers = [
  { name: 'Bottled Water 500ml', sold: 186 },
  { name: 'Instant Noodles', sold: 154 },
  { name: 'Canned Sardines', sold: 121 },
  { name: 'White Bread', sold: 98 },
  { name: 'Fresh Milk 1L', sold: 77 },
]

export const lowStockProducts = [
  { name: 'Fresh Milk 1L', stock: 6, reorderLevel: 20 },
  { name: 'Eggs (Tray of 30)', stock: 4, reorderLevel: 15 },
  { name: 'Cooking Oil 1L', stock: 9, reorderLevel: 25 },
  { name: 'Laundry Soap', stock: 7, reorderLevel: 20 },
]

export const expiringProducts = [
  { name: 'Yogurt Cup', batch: 'Batch B', daysLeft: 2 },
  { name: 'White Bread', batch: 'Batch A', daysLeft: 3 },
  { name: 'Fresh Milk 1L', batch: 'Batch C', daysLeft: 9 },
]

export const recentTransactions = [
  { id: 'TX-1042', time: '10:42 AM', items: 5, total: 385.0 },
  { id: 'TX-1041', time: '10:15 AM', items: 2, total: 118.5 },
  { id: 'TX-1040', time: '09:58 AM', items: 8, total: 742.0 },
  { id: 'TX-1039', time: '09:31 AM', items: 3, total: 205.25 },
  { id: 'TX-1038', time: '09:05 AM', items: 1, total: 36.0 },
]
