import { BrowserRouter, Routes, Route } from 'react-router-dom'
import Layout from './components/Layout'
import DashboardPage from './pages/DashboardPage'
import SurveysPage from './pages/SurveysPage'
import SurveyPublicPage from './pages/SurveyPublicPage'
import CRMPage from './pages/CRMPage'
import InvoicesPage from './pages/InvoicesPage'
import EmailPage from './pages/EmailPage'
import SettingsPage from './pages/SettingsPage'

export default function App() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        {/* Public survey link — no nav chrome */}
        <Route path="/s/:surveyId" element={<SurveyPublicPage />} />

        {/* Admin app — wrapped in sidebar layout */}
        <Route element={<Layout />}>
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
