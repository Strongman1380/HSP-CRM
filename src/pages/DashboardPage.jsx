import { useEffect, useState } from 'react'
import { collection, getDocs, query, orderBy, limit } from 'firebase/firestore'
import { db, isFirebaseConfigured } from '../firebase'
import { ClipboardList, Users, FileText, Mail, TrendingUp } from 'lucide-react'
import { Link } from 'react-router-dom'
import NotConfigured from '../components/NotConfigured'

function StatCard({ label, value, icon: Icon, iconBg, glowClass, to }) {
  return (
    <Link to={to} className="block card-dark rounded-xl p-6 transition-all hover:scale-[1.01]">
      <div className="flex items-center justify-between mb-4">
        <span className="text-sm font-medium text-white/75">{label}</span>
        <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${iconBg} ${glowClass}`}>
          <Icon size={20} className="text-white" />
        </div>
      </div>
      <p className="text-3xl font-bold text-white">{value ?? '—'}</p>
    </Link>
  )
}

export default function DashboardPage() {
  const [stats, setStats] = useState({ surveys: null, responses: null, contacts: null })
  const [recentResponses, setRecentResponses] = useState([])

  useEffect(() => {
    if (!isFirebaseConfigured) return
    async function load() {
      try {
        const [surveysSnap, responsesSnap, contactsSnap] = await Promise.all([
          getDocs(collection(db, 'surveys')),
          getDocs(query(collection(db, 'responses'), orderBy('submittedAt', 'desc'), limit(5))),
          getDocs(collection(db, 'contacts')),
        ])
        setStats({ 
          surveys: surveysSnap.size, 
          responses: responsesSnap.size,
          contacts: contactsSnap.size 
        })
        setRecentResponses(responsesSnap.docs.map(d => ({ id: d.id, ...d.data() })))
      } catch {
        // Firebase not configured yet
      }
    }
    load()
  }, [])

  if (!isFirebaseConfigured) return <NotConfigured feature="The dashboard" />

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-white">Dashboard</h1>
        <p className="text-white/70 mt-1">Welcome back. Here's what's going on.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatCard label="Active Surveys" value={stats.surveys} icon={ClipboardList} iconBg="bg-blue-600" glowClass="glow-teal" to="/surveys" />
        <StatCard label="Total Responses" value={stats.responses} icon={TrendingUp} iconBg="bg-emerald-600" glowClass="glow-emerald" to="/surveys" />
        <StatCard label="CRM Contacts" value={stats.contacts} icon={Users} iconBg="bg-purple-600" glowClass="glow-purple" to="/crm" />
        <StatCard label="Open Invoices" value="—" icon={FileText} iconBg="bg-orange-500" glowClass="glow-orange" to="/invoices" />
      </div>

      <div className="card-dark rounded-xl p-6">
        <h2 className="font-semibold text-white mb-4">Recent Survey Responses</h2>
        {recentResponses.length === 0 ? (
          <p className="text-white/55 text-sm">No responses yet. Share a survey link to get started.</p>
        ) : (
          <div className="divide-y divide-white/15">
            {recentResponses.map(r => (
              <div key={r.id} className="py-3 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-white/90">{r.surveyTitle}</p>
                  <p className="text-xs text-white/60">{r.submittedAt?.toDate?.()?.toLocaleString() ?? r.submittedAt}</p>
                </div>
                <span className="text-xs bg-emerald-500/15 text-emerald-400 border border-emerald-500/25 px-2 py-0.5 rounded-full">Submitted</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
