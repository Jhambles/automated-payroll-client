import { useState } from 'react'
import Sidebar from './Sidebar'

export default function Layout({ children }) {
  const [collapsed, setCollapsed] = useState(
    () => localStorage.getItem('sidebarCollapsed') === 'true'
  )

  const handleToggle = () => {
    setCollapsed(prev => {
      localStorage.setItem('sidebarCollapsed', String(!prev))
      return !prev
    })
  }

  const sidebarWidth = collapsed ? 64 : 240

  return (
    <div className="flex min-h-screen bg-gray-50">
      <Sidebar collapsed={collapsed} onToggle={handleToggle} />
      <main
        style={{ marginLeft: sidebarWidth, transition: 'margin-left 0.3s' }}
        className="flex-1 p-8 min-w-0">
        {children}
      </main>
    </div>
  )
}