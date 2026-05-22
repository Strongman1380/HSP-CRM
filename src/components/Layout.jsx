import { NavLink, Outlet } from 'react-router-dom'
import {
  LayoutDashboard, ClipboardList, Users, FileText,
  Mail, Settings, Menu, X,
} from 'lucide-react'
import { useState } from 'react'

const navItems = [
  { to: '/',         label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/surveys',  label: 'Surveys',   icon: ClipboardList },
  { to: '/crm',      label: 'CRM',       icon: Users },
  { to: '/invoices', label: 'Invoices',  icon: FileText },
  { to: '/email',    label: 'Email',     icon: Mail },
  { to: '/settings', label: 'Settings',  icon: Settings },
]

// SVG logo mark for Hinrichs Specialty Services & Technology
function HSSLogo({ size = 36 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="36" height="36" rx="8" fill="url(#hss-grad)" />
      <rect width="36" height="36" rx="8" fill="none" stroke="rgba(0,255,65,0.5)" strokeWidth="1" />
      {/* H */}
      <rect x="6"  y="10" width="2.5" height="16" rx="0.5" fill="white" fillOpacity="0.95" />
      <rect x="6"  y="17" width="7"   height="2"  rx="0.5" fill="white" fillOpacity="0.95" />
      <rect x="11" y="10" width="2.5" height="16" rx="0.5" fill="white" fillOpacity="0.95" />
      {/* S (right side, stacked) */}
      <path d="M17.5 11 h7 a1 1 0 0 1 1 1 v3 a1 1 0 0 1-1 1 h-5 a1 1 0 0 0-1 1 v3 a1 1 0 0 0 1 1 h6" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" strokeOpacity="0.95" fill="none"/>
      <defs>
        <linearGradient id="hss-grad" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%"   stopColor="#0a1a0a" />
          <stop offset="100%" stopColor="#050a05" />
        </linearGradient>
      </defs>
    </svg>
  )
}

function SidebarContent({ onNavClick }) {
  return (
    <>
      {/* Logo / Brand */}
      <div className="flex items-center gap-3 px-4 py-5 border-b border-green-500/15">
        <HSSLogo size={36} />
        <div className="leading-tight">
          <p className="text-xs font-bold text-[#00ff41] tracking-widest uppercase">HSST</p>
          <p className="text-[11px] text-[#e0ffe0]/60 leading-snug">Hinrichs Specialty<br />Services &amp; Technology</p>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 py-3 px-2 space-y-0.5">
        {navItems.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={onNavClick}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                isActive
                  ? 'bg-[#00ff41]/10 text-[#00ff41] border border-[#00ff41]/25'
                  : 'text-[#e0ffe0]/60 hover:text-[#e0ffe0] hover:bg-white/5 border border-transparent'
              }`
            }
            style={({ isActive }) =>
              isActive
                ? { textShadow: '0 0 12px rgba(0,255,65,0.6), 0 0 24px rgba(0,255,65,0.3)' }
                : undefined
            }
          >
            <Icon size={17} />
            {label}
            {/* Active dot indicator */}
          </NavLink>
        ))}
      </nav>

      {/* Footer */}
      <div className="px-4 py-3 border-t border-green-500/15">
        <p className="text-[10px] text-[#e0ffe0]/30 tracking-wide">HSST PLATFORM · v2.0</p>
      </div>
    </>
  )
}

export default function Layout() {
  const [mobileOpen, setMobileOpen] = useState(false)

  return (
    <div className="flex h-screen">
      {/* Sidebar — desktop: backdrop-blur + HSST gradient header */}
      <aside className="hidden md:flex flex-col w-56 bg-[#0f1f0f]/80 backdrop-blur-[20px] text-white shrink-0 border-r border-[#00ff41]/15">
        <SidebarContent />
      </aside>

      {/* Mobile top bar */}
      <div className="md:hidden fixed top-0 left-0 right-0 z-30 flex items-center justify-between px-4 py-2.5 bg-[#0f1f0f]/90 backdrop-blur-[20px] border-b border-[#00ff41]/15">
        <div className="flex items-center gap-2.5">
          <HSSLogo size={30} />
          <div>
            <p className="text-[10px] font-bold text-[#00ff41] tracking-widest uppercase leading-none">HSST</p>
            <p className="text-[10px] text-[#e0ffe0]/50 leading-none mt-0.5">Platform</p>
          </div>
        </div>
        <button onClick={() => setMobileOpen(true)} className="p-1.5 text-[#e0ffe0]/60 hover:text-[#e0ffe0]">
          <Menu size={20} />
        </button>
      </div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-40 flex">
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="relative flex flex-col w-60 bg-[#0f1f0f]/90 backdrop-blur-[20px] text-white border-r border-[#00ff41]/15">
            <button
              onClick={() => setMobileOpen(false)}
              className="absolute top-3 right-3 text-[#e0ffe0]/60 hover:text-[#e0ffe0] p-1"
            >
              <X size={18} />
            </button>
            <SidebarContent onNavClick={() => setMobileOpen(false)} />
          </aside>
        </div>
      )}

      {/* Main content */}
      <main className="flex-1 overflow-y-auto md:p-8 p-4 pt-16 md:pt-8">
        <Outlet />
      </main>
    </div>
  )
}
