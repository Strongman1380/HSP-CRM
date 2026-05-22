import { useState, useEffect } from 'react'
import {
  Mail, Plus, Send, Users, Eye, Trash2, X, ChevronRight,
  CheckCircle2, Clock, AlertCircle, BarChart2, Loader2, Inbox
} from 'lucide-react'
import { collection, getDocs } from 'firebase/firestore'
import { db, isFirebaseConfigured } from '../firebase'

// ─── Mock campaign data ───────────────────────────────────────────────────────
const MOCK_CAMPAIGNS = [
  {
    id: 'c1',
    subject: 'Q1 Service Update — New Offerings from HSS',
    preview: "We've expanded our service lineup for 2026. Here's what's new...",
    status: 'sent',
    sentAt: 'Mar 10, 2026',
    recipients: 14,
    opens: 9,
    clicks: 3,
  },
  {
    id: 'c2',
    subject: 'Invoice Reminder: March Services',
    preview: 'A friendly reminder that your invoice for March services is due...',
    status: 'sent',
    sentAt: 'Mar 14, 2026',
    recipients: 6,
    opens: 5,
    clicks: 2,
  },
  {
    id: 'c3',
    subject: 'Spring Scheduling — Book Your Sessions',
    preview: "Spring is here and we're taking new appointments. Reserve your slot...",
    status: 'draft',
    sentAt: null,
    recipients: 0,
    opens: 0,
    clicks: 0,
  },
]

// ─── Status badge ─────────────────────────────────────────────────────────────
function StatusBadge({ status }) {
  if (status === 'sent') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 bg-emerald-500/12 border border-emerald-500/25 px-2 py-0.5 rounded-full">
        <CheckCircle2 size={11} /> Sent
      </span>
    )
  }
  if (status === 'draft') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-400 bg-amber-500/12 border border-amber-500/25 px-2 py-0.5 rounded-full">
        <Clock size={11} /> Draft
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-white/50 bg-white/8 border border-white/15 px-2 py-0.5 rounded-full">
      <AlertCircle size={11} /> {status}
    </span>
  )
}

// ─── Compose Modal ────────────────────────────────────────────────────────────
function ComposeModal({ onClose, contacts }) {
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [selected, setSelected] = useState([])
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [tab, setTab] = useState('compose') // 'compose' | 'recipients'

  function toggleContact(id) {
    setSelected(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id])
  }

  function selectAll() {
    setSelected(contacts.map(c => c.id))
  }

  async function handleSend() {
    if (!subject.trim() || !body.trim() || selected.length === 0) return
    setSending(true)
    // Demo: simulate send delay
    await new Promise(r => setTimeout(r, 1800))
    setSending(false)
    setSent(true)
    setTimeout(onClose, 2000)
  }

  if (sent) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
        <div className="rounded-2xl border border-emerald-500/30 bg-[#0a140a] p-12 text-center shadow-2xl">
          <CheckCircle2 size={48} className="text-emerald-400 mx-auto mb-4" />
          <h2 className="font-semibold text-white text-lg mb-1">Campaign Sent!</h2>
          <p className="text-sm text-white/60">Your email was delivered to {selected.length} recipient{selected.length !== 1 ? 's' : ''}.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div
        className="rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col border border-amber-500/20"
        style={{ background: 'linear-gradient(135deg, #0a140a 0%, #050a05 100%)' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/15">
          <div className="flex items-center gap-2">
            <Mail size={18} className="text-amber-400" />
            <h2 className="font-semibold text-white">New Campaign</h2>
          </div>
          <button onClick={onClose} className="text-white/50 hover:text-white transition-colors">
            <X size={20} />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-white/15">
          {[['compose', 'Compose'], ['recipients', `Recipients (${selected.length})`]].map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`px-5 py-2.5 text-sm font-medium transition-colors ${
                tab === key
                  ? 'text-amber-400 border-b-2 border-amber-400'
                  : 'text-white/55 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {tab === 'compose' ? (
            <>
              <div>
                <label className="block text-xs font-medium text-white/60 mb-1.5">Subject Line</label>
                <input
                  className="input-dark w-full rounded-lg px-3 py-2 text-sm"
                  placeholder="e.g. March Newsletter from HSS"
                  value={subject}
                  onChange={e => setSubject(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-white/60 mb-1.5">Message Body</label>
                <textarea
                  className="input-dark w-full rounded-lg px-3 py-2 text-sm resize-none"
                  rows={10}
                  placeholder={"Hi [First Name],\n\nWrite your message here...\n\nBest,\nHinrichs Specialty Services"}
                  value={body}
                  onChange={e => setBody(e.target.value)}
                />
              </div>
              <p className="text-xs text-white/40">
                Note: Email delivery requires an API key (SendGrid / Mailgun). This is a demo preview.
              </p>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between mb-1">
                <p className="text-sm text-white/70">Select recipients from your CRM contacts</p>
                <button onClick={selectAll} className="text-xs text-amber-400 hover:text-amber-300">
                  Select all
                </button>
              </div>
              {contacts.length === 0 ? (
                <div className="text-center py-10 text-white/40 text-sm">
                  No CRM contacts found. Add contacts in the CRM tab first.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {contacts.map(c => (
                    <label
                      key={c.id}
                      className={`flex items-center gap-3 px-4 py-3 rounded-xl border cursor-pointer transition-all ${
                        selected.includes(c.id)
                          ? 'bg-amber-500/10 border-amber-500/30'
                          : 'bg-white/4 border-white/10 hover:bg-white/8'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={selected.includes(c.id)}
                        onChange={() => toggleContact(c.id)}
                        className="accent-amber-400"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-white truncate">{c.name}</p>
                        <p className="text-xs text-white/55 truncate">{c.email || 'No email on file'}</p>
                      </div>
                      {c.company && (
                        <span className="text-xs text-white/40 shrink-0">{c.company}</span>
                      )}
                    </label>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-white/15 flex items-center justify-between gap-3">
          <div className="text-xs text-white/40">
            {selected.length > 0
              ? `${selected.length} recipient${selected.length !== 1 ? 's' : ''} selected`
              : 'No recipients selected'}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm text-white/60 hover:text-white hover:bg-white/8 transition-all"
            >
              Save Draft
            </button>
            <button
              onClick={handleSend}
              disabled={sending || !subject.trim() || !body.trim() || selected.length === 0}
              className="btn-green flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {sending ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
              {sending ? 'Sending...' : 'Send Campaign'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── Campaign Row ─────────────────────────────────────────────────────────────
function CampaignRow({ campaign, onDelete }) {
  return (
    <div className="flex items-center gap-4 px-5 py-4 rounded-xl border border-white/10 bg-white/4 hover:bg-white/6 transition-all group">
      <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/25 flex items-center justify-center shrink-0">
        <Mail size={15} className="text-amber-400" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5">
          <p className="text-sm font-medium text-white truncate">{campaign.subject}</p>
          <StatusBadge status={campaign.status} />
        </div>
        <p className="text-xs text-white/50 truncate">{campaign.preview}</p>
      </div>
      {campaign.status === 'sent' && (
        <div className="flex items-center gap-5 shrink-0 text-xs text-white/50">
          <div className="flex items-center gap-1" title="Recipients">
            <Users size={12} />
            <span>{campaign.recipients}</span>
          </div>
          <div className="flex items-center gap-1" title="Opens">
            <Eye size={12} />
            <span>{campaign.opens}</span>
          </div>
          <div className="flex items-center gap-1" title="Clicks">
            <ChevronRight size={12} />
            <span>{campaign.clicks}</span>
          </div>
          <span className="text-white/35">{campaign.sentAt}</span>
        </div>
      )}
      {campaign.status === 'draft' && (
        <span className="text-xs text-white/35 shrink-0">Draft</span>
      )}
      <button
        onClick={() => onDelete(campaign.id)}
        className="p-1.5 rounded-lg opacity-0 group-hover:opacity-100 hover:bg-red-500/10 text-white/40 hover:text-red-400 transition-all shrink-0"
      >
        <Trash2 size={15} />
      </button>
    </div>
  )
}

// ─── Stats Bar ────────────────────────────────────────────────────────────────
function StatsBar({ campaigns }) {
  const sent = campaigns.filter(c => c.status === 'sent')
  const totalRecipients = sent.reduce((a, c) => a + c.recipients, 0)
  const totalOpens = sent.reduce((a, c) => a + c.opens, 0)
  const openRate = totalRecipients > 0 ? Math.round((totalOpens / totalRecipients) * 100) : 0

  return (
    <div className="grid grid-cols-3 gap-4 mb-6">
      {[
        { label: 'Campaigns Sent', value: sent.length, icon: Send },
        { label: 'Total Recipients', value: totalRecipients, icon: Users },
        { label: 'Avg Open Rate', value: `${openRate}%`, icon: BarChart2 },
      ].map(({ label, value, icon: Icon }) => (
        <div key={label} className="card-dark rounded-xl px-5 py-4 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-amber-500/12 border border-amber-500/22 flex items-center justify-center shrink-0">
            <Icon size={16} className="text-amber-400" />
          </div>
          <div>
            <p className="text-xl font-bold text-white">{value}</p>
            <p className="text-xs text-white/50">{label}</p>
          </div>
        </div>
      ))}
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function EmailPage() {
  const [campaigns, setCampaigns] = useState(MOCK_CAMPAIGNS)
  const [showCompose, setShowCompose] = useState(false)
  const [contacts, setContacts] = useState([])

  useEffect(() => {
    if (!isFirebaseConfigured) return
    getDocs(collection(db, 'contacts'))
      .then(snap => setContacts(snap.docs.map(d => ({ id: d.id, ...d.data() }))))
      .catch(() => {})
  }, [])

  function deleteCampaign(id) {
    if (!confirm('Remove this campaign from the list?')) return
    setCampaigns(c => c.filter(x => x.id !== id))
  }

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Email Marketing</h1>
          <p className="text-white/70 mt-1">Send campaigns and newsletters to your CRM contacts.</p>
        </div>
        <button
          onClick={() => setShowCompose(true)}
          className="btn-green flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium"
        >
          <Plus size={16} />
          New Campaign
        </button>
      </div>

      {/* Stats */}
      <StatsBar campaigns={campaigns} />

      {/* API key notice */}
      <div className="flex items-start gap-3 px-4 py-3 rounded-xl border border-amber-500/20 bg-amber-500/7 mb-5">
        <AlertCircle size={16} className="text-amber-400 mt-0.5 shrink-0" />
        <p className="text-xs text-amber-300/80">
          <span className="font-semibold text-amber-400">Demo mode — </span>
          Email sending requires a SendGrid or Mailgun API key. Add <code className="font-mono bg-white/8 px-1 rounded">SENDGRID_API_KEY</code> to your Vercel environment variables to enable live delivery.
        </p>
      </div>

      {/* Campaign list */}
      <div className="space-y-2">
        <div className="flex items-center justify-between mb-3">
          <p className="text-sm font-medium text-white/60 uppercase tracking-wide text-xs">Campaigns</p>
          <p className="text-xs text-white/40">{campaigns.length} total</p>
        </div>
        {campaigns.length === 0 ? (
          <div className="card-dark rounded-xl p-16 text-center">
            <Inbox size={40} className="text-white/20 mx-auto mb-4" />
            <p className="font-medium text-white/60">No campaigns yet</p>
            <p className="text-sm text-white/40 mt-1 mb-5">Create your first email campaign above.</p>
            <button
              onClick={() => setShowCompose(true)}
              className="btn-green inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium"
            >
              <Plus size={15} />
              New Campaign
            </button>
          </div>
        ) : (
          campaigns.map(c => (
            <CampaignRow key={c.id} campaign={c} onDelete={deleteCampaign} />
          ))
        )}
      </div>

      {showCompose && (
        <ComposeModal
          onClose={() => setShowCompose(false)}
          contacts={contacts}
        />
      )}
    </div>
  )
}
