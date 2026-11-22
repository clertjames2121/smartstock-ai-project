// DEMO DATA ONLY. These numbers are made up to show what the AI Forecasting page will look like.
// No machine learning model is running. In a later phase a Python (scikit-learn) service
// will return real forecasts through the backend API.

// Product snapshot: stock and average daily sales are fixed sample figures (NOT your live stock).
export const demoProducts = [
  { name: 'Bottled Water 500ml', stock: 240, avgDaily: 26, trendPct: 8 },
  { name: 'Instant Noodles', stock: 180, avgDaily: 18, trendPct: 5 },
  { name: 'Canned Sardines 155g', stock: 120, avgDaily: 9, trendPct: 2 },
  { name: 'White Bread', stock: 35, avgDaily: 11, trendPct: 4 },
  { name: 'Fresh Milk 1L', stock: 6, avgDaily: 7, trendPct: 12 },
  { name: 'Eggs (Tray of 30)', stock: 4, avgDaily: 5, trendPct: 9 },
  { name: 'Cooking Oil 1L', stock: 9, avgDaily: 4, trendPct: -3 },
  { name: 'Laundry Soap', stock: 7, avgDaily: 3, trendPct: 0 },
  { name: 'Yogurt Cup', stock: 40, avgDaily: 6, trendPct: 1 },
  { name: 'Shampoo Sachet', stock: 0, avgDaily: 14, trendPct: 15 },
  { name: 'Potato Chips 60g', stock: 95, avgDaily: 8, trendPct: -6 },
  { name: 'Orange Juice 1L', stock: 48, avgDaily: 2, trendPct: -10 },
]

// Weekly revenue: 8 past weeks (sample) and 4 forecast weeks (sample).
export const demoTrend = [
  { week: 'W-8', actual: 58200 }, { week: 'W-7', actual: 61500 }, { week: 'W-6', actual: 59800 },
  { week: 'W-5', actual: 64300 }, { week: 'W-4', actual: 67100 }, { week: 'W-3', actual: 65400 },
  { week: 'W-2', actual: 70200 }, { week: 'W-1', actual: 72800 },
  { week: 'W+1', forecast: 74500 }, { week: 'W+2', forecast: 76200 },
  { week: 'W+3', forecast: 77100 }, { week: 'W+4', forecast: 79000 },
]
