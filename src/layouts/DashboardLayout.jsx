import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import Sidebar from '../components/Sidebar.jsx'
import Header from '../components/Header.jsx'

// Shell shared by every logged-in page: sidebar + header + page content.
export default function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false) // only used on mobile

  return (
    <div className="min-h-screen lg:flex">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header onMenuClick={() => setSidebarOpen(true)} />
        <main className="flex-1 px-4 pb-16 pt-2 sm:px-8 lg:px-12">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
