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

## Settings (Module 9)
- Business information, alert switches, admin display name and password are stored in the database and handled by the backend (`/api/settings`, see `backend/API.md`).
- src/context/SettingsContext.jsx: loads the settings after login. src/services/settingsService.js: the API calls. src/pages/Settings.jsx: the page.
- Existing database? Run `backend/migrations/003_add_settings.sql` once (phpMyAdmin SQL tab) before starting the backend.

## Tests
    npm test                    # frontend helper tests (Reports + Settings), no server needed
    cd backend && npm test      # backend API tests (MySQL must be running)
    npm run check-api           # needs the backend running; add -- --write to also test saving
