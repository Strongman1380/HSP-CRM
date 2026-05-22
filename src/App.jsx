import { useState, useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { onAuthStateChanged, signOut } from 'firebase/auth'
import { auth } from './firebase'
import Layout from './components/Layout'
import DashboardPage from './pages/DashboardPage'
import SurveysPage from './pages/SurveysPage'
import SurveyPublicPage from './pages/SurveyPublicPage'
import CRMPage from './pages/CRMPage'
import InvoicesPage from './pages/InvoicesPage'
import EmailPage from './pages/EmailPage'
import SettingsPage from './pages/SettingsPage'
import LoginPage from './pages/LoginPage'

const ALLOWED_EMAIL = 'bhinrichs1380@gmail.com'

export default function App() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      // Check if user is logged in AND has the allowed email
      if (user && user.email === ALLOWED_EMAIL) {
        setUser(user)
      } else {
        if (user) {
          // If logged in with wrong email, sign them out
          signOut(auth)
          alert('Access Denied: Your email is not authorized to access this platform.')
        }
        setUser(null)
      }
      setLoading(false)
    })
    return () => unsubscribe()
  }, [])

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0a0f0a] flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-amber-500/20 border-t-amber-500 rounded-full animate-spin"></div>
      </div>
    )
  }

  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        {/* Public survey link — no nav chrome */}
        <Route path="/s/:surveyId" element={<SurveyPublicPage />} />

        {/* Login Page */}
        <Route path="/login" element={!user ? <LoginPage /> : <Navigate to="/" replace />} />

        {/* Protected Admin app — wrapped in sidebar layout */}
        <Route element={user ? <Layout user={user} /> : <Navigate to="/login" replace />}>
          <Route index element={<DashboardPage />} />
          <Route path="/surveys" element={<SurveysPage />} />
          <Route path="/crm" element={<CRMPage />} />
          <Route path="/invoices" element={<InvoicesPage />} />
          <Route path="/email" element={<EmailPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
