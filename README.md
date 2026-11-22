# SmartStock AI (Phase 1: Frontend Foundation)

## Run
    npm install
    npm run dev      # open the URL shown (usually http://localhost:5173)
    npm run build    # production build check

Demo login: admin@smartstock.com / admin123 (frontend demo only, not real security)

## Structure
- src/context/AuthContext.jsx: demo login state (saved in LocalStorage)
- src/data/navigation.js: sidebar items and which modules are ready
- src/data/mockData.js: sample dashboard data
- src/layouts/DashboardLayout.jsx: sidebar + header + page area
- src/components/: Sidebar, Header, Card, StatCard
- src/pages/: Login, Dashboard, ComingSoon
- src/App.jsx: routes and login protection
