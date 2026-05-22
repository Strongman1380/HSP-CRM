import { useEffect, useState, useRef } from 'react'
import {
  collection, getDocs, addDoc, updateDoc, deleteDoc,
  doc, serverTimestamp, query, orderBy, onSnapshot
} from 'firebase/firestore'
import { db, isFirebaseConfigured } from '../firebase'
import NotConfigured from '../components/NotConfigured'
import logo from '../assets/logo.png'
import {
  FileText, Plus, X, Loader2, Check, Trash2, Edit2,
  DollarSign, ChevronRight, Printer, Package, Send, CheckCircle, AlertCircle,
  Copy, ExternalLink, Mail
} from 'lucide-react'

// ─── Rate Card Services ────────────────────────────────────────────────────────
const RATE_CARD = [
  {
    group: 'Hourly Labor',
    items: [
      { name: 'Basic Labor — Content updates, edits, minor changes',      rate: 30,   isHourly: true },
      { name: 'Standard Labor — Page additions, forms, plugin config',    rate: 45,   isHourly: true },
      { name: 'Advanced Labor — Custom dev, API, automation, database',   rate: 65,   isHourly: true },
    ],
  },
  {
    group: 'Consultation',
    items: [
      { name: 'Consultation — Strategy, SEO audit, brand, platform review', rate: 40, isHourly: true },
    ],
  },
  {
    group: 'Website Development',
    items: [
      { name: 'Static Site Build (up to 5 pages)',           rate: 800   },
      { name: 'Standard Site with Features (up to 8 pages)', rate: 1500  },
      { name: 'Expanded Business Site (up to 12 pages)',     rate: 2200  },
      { name: 'Program / Nonprofit Site (up to 15 pages)',   rate: 2500  },
    ],
  },
  {
    group: 'SEO & Digital Visibility',
    items: [
      { name: 'SEO Audit & Written Action Plan',          rate: 350 },
      { name: 'Google Business Profile Setup',            rate: 150 },
      { name: 'Local Directory & Citation Cleanup',       rate: 200 },
    ],
  },
  {
    group: 'AI Chatbot Services',
    items: [
      { name: 'Basic Chatbot',                            rate: 100 },
      { name: 'Guided Navigation Bot',                    rate: 250 },
      { name: 'Form-Filling Assistant',                   rate: 350 },
      { name: 'AI-Powered Conversational Bot',            rate: 500 },
    ],
  },
  {
    group: 'Chatbot Add-Ons',
    items: [
      { name: 'Add-On: Multi-language support',           rate: 75  },
      { name: 'Add-On: CRM / email integration',          rate: 100 },
      { name: 'Add-On: Appointment scheduling',           rate: 100 },
      { name: 'Add-On: Live staff handoff / escalation',  rate: 75  },
      { name: 'Add-On: Analytics & conversation tracking',rate: 50  },
    ],
  },
  {
    group: 'Database & Backend',
    items: [
      { name: 'Basic Database (single/simple structure)',  rate: 3000 },
      { name: 'Standard Database (multi-table, roles)',    rate: 4500 },
      { name: 'Advanced / Custom Database',               rate: 7500 },
    ],
  },
]

// ─── Constants ────────────────────────────────────────────────────────────────
const STATUSES = [
  { value: 'all',     label: 'All' },
  { value: 'draft',   label: 'Draft',   color: 'bg-white/8 text-white/65 border-white/25' },
  { value: 'sent',    label: 'Sent',    color: 'bg-blue-500/15 text-blue-400 border-blue-500/25' },
  { value: 'paid',    label: 'Paid',    color: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/25' },
  { value: 'overdue', label: 'Overdue', color: 'bg-red-500/15 text-red-400 border-red-500/25' },
]

function StatusBadge({ status }) {
  const s = STATUSES.find(x => x.value === status)
  if (!s?.color) return null
  return <span className={`text-xs px-2 py-0.5 rounded-full border font-medium capitalize ${s.color}`}>{s.label}</span>
}

function fmt(n) {
  return Number(n || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' })
}

function calcTotals(items, taxPct) {
  const subtotal = items.reduce((s, i) => {
    const qty = i.isHourly
      ? (parseFloat(i.hours) || 0) + (parseFloat(i.minutes) || 0) / 60
      : (parseFloat(i.qty) || 0)
    return s + qty * (parseFloat(i.rate) || 0)
  }, 0)
  const tax = subtotal * ((parseFloat(taxPct) || 0) / 100)
  return { subtotal, tax, total: subtotal + tax }
}

// ─── Print Invoice ─────────────────────────────────────────────────────────────
function printInvoice(invoice, logoUrl) {
  const { subtotal, tax, total } = calcTotals(invoice.items || [], invoice.taxPct || 0)
  const statusColor = {
    draft: '#94a3b8', sent: '#60a5fa', paid: '#34d399', overdue: '#f87171'
  }[invoice.status] || '#94a3b8'

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Invoice ${invoice.invoiceNumber}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'Helvetica Neue', Arial, sans-serif; color: #1e293b; background: #fff; padding: 48px; font-size: 14px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 48px; }
    .logo { max-height: 70px; max-width: 200px; object-fit: contain; }
    .company-info { text-align: right; }
    .company-name { font-size: 18px; font-weight: 700; color: #0f172a; }
    .company-sub { font-size: 12px; color: #64748b; margin-top: 4px; line-height: 1.6; }
    .invoice-title { display: flex; justify-content: space-between; align-items: center; margin-bottom: 32px; padding-bottom: 16px; border-bottom: 2px solid #f1f5f9; }
    .invoice-label { font-size: 28px; font-weight: 800; color: #0f172a; letter-spacing: -0.5px; }
    .invoice-number { font-size: 14px; color: #64748b; margin-top: 4px; }
    .status-badge { display: inline-block; padding: 4px 12px; border-radius: 20px; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; background: ${statusColor}22; color: ${statusColor}; border: 1px solid ${statusColor}44; }
    .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 32px; margin-bottom: 36px; }
    .meta-block label { font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.8px; color: #94a3b8; display: block; margin-bottom: 6px; }
    .meta-block .val { font-size: 15px; font-weight: 600; color: #0f172a; }
    .meta-block .sub { font-size: 13px; color: #64748b; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 24px; }
    thead { background: #f8fafc; }
    thead th { text-align: left; padding: 10px 14px; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.8px; color: #64748b; border-bottom: 1px solid #e2e8f0; }
    thead th.right { text-align: right; }
    tbody td { padding: 12px 14px; border-bottom: 1px solid #f1f5f9; font-size: 14px; color: #334155; vertical-align: top; }
    tbody td.right { text-align: right; }
    tbody td.amount { font-weight: 600; color: #0f172a; text-align: right; }
    tbody tr:last-child td { border-bottom: none; }
    .totals { margin-left: auto; width: 280px; }
    .totals-row { display: flex; justify-content: space-between; padding: 6px 0; font-size: 14px; color: #64748b; }
    .totals-row.total { border-top: 2px solid #0f172a; margin-top: 8px; padding-top: 12px; font-size: 18px; font-weight: 800; color: #0f172a; }
    .totals-row.total .amt { color: #d97706; }
    .notes { margin-top: 36px; padding-top: 24px; border-top: 1px solid #f1f5f9; }
    .notes label { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.8px; color: #94a3b8; display: block; margin-bottom: 8px; }
    .notes p { font-size: 13px; color: #64748b; line-height: 1.7; }
    .footer { margin-top: 48px; padding-top: 20px; border-top: 1px solid #f1f5f9; text-align: center; font-size: 12px; color: #94a3b8; }
    @media print {
      body { padding: 32px; }
      @page { margin: 0.5in; }
    }
  </style>
</head>
<body>
  <div class="header">
    <img src="${logoUrl}" class="logo" alt="Logo" />
    <div class="company-info">
      <div class="company-name">Hinrichs Specialty Services</div>
      <div class="company-sub">
        bhinrichs1380@gmail.com<br>
        (402) 759-2210<br>
        hinrichsspecialtyservices.com
      </div>
    </div>
  </div>

  <div class="invoice-title">
    <div>
      <div class="invoice-label">INVOICE</div>
      <div class="invoice-number">${invoice.invoiceNumber}</div>
    </div>
    <div class="status-badge">${invoice.status?.toUpperCase() || 'DRAFT'}</div>
  </div>

  <div class="meta-grid">
    <div class="meta-block">
      <label>Bill To</label>
      <div class="val">${invoice.clientName}</div>
      ${invoice.clientEmail ? `<div class="sub">${invoice.clientEmail}</div>` : ''}
    </div>
    <div class="meta-grid" style="grid-template-columns:1fr 1fr; gap:16px;">
      <div class="meta-block">
        <label>Issue Date</label>
        <div class="val">${invoice.issueDate || '—'}</div>
      </div>
      <div class="meta-block">
        <label>Due Date</label>
        <div class="val">${invoice.dueDate || '—'}</div>
      </div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th style="width:50%">Description</th>
        <th class="right" style="width:15%">Qty</th>
        <th class="right" style="width:17%">Rate</th>
        <th class="right" style="width:18%">Amount</th>
      </tr>
    </thead>
    <tbody>
      ${(invoice.items || []).map(item => {
        let qtyDisplay, rateDisplay, amount
        if (item.isHourly) {
          const h = parseFloat(item.hours) || 0
          const m = parseFloat(item.minutes) || 0
          const parts = []
          if (h) parts.push(`${h}h`)
          if (m) parts.push(`${m}m`)
          if (!parts.length) parts.push('0h')
          qtyDisplay = parts.join(' ')
          rateDisplay = `${fmt(item.rate)}/hr`
          amount = (h + m / 60) * (parseFloat(item.rate) || 0)
        } else {
          qtyDisplay = item.qty || 1
          rateDisplay = fmt(item.rate)
          amount = (parseFloat(item.qty) || 0) * (parseFloat(item.rate) || 0)
        }
        return `
        <tr>
          <td>${item.description || ''}</td>
          <td class="right">${qtyDisplay}</td>
          <td class="right">${rateDisplay}</td>
          <td class="amount">${fmt(amount)}</td>
        </tr>
      `}).join('')}
    </tbody>
  </table>

  <div class="totals">
    <div class="totals-row"><span>Subtotal</span><span>${fmt(subtotal)}</span></div>
    ${parseFloat(invoice.taxPct) > 0 ? `<div class="totals-row"><span>Tax (${invoice.taxPct}%)</span><span>${fmt(tax)}</span></div>` : ''}
    <div class="totals-row total"><span>Total Due</span><span class="amt">${fmt(total)}</span></div>
  </div>

  ${invoice.notes ? `
    <div class="notes">
      <label>Notes / Terms</label>
      <p>${invoice.notes}</p>
    </div>
  ` : ''}

  <div class="footer">
    Thank you for your business — Hinrichs Specialty Services
  </div>

  <script>window.onload = () => { window.print(); }<\/script>
</body>
</html>`

  const w = window.open('', '_blank')
  w.document.write(html)
  w.document.close()
}

// ─── Service Catalog Modal ─────────────────────────────────────────────────────
function ServiceCatalogModal({ onClose, onSelectService }) {
  const [services, setServices]   = useState([])
  const [loading, setLoading]     = useState(true)
  const [showForm, setShowForm]   = useState(false)
  const [editSvc, setEditSvc]     = useState(null)
  const [form, setForm]           = useState({ name: '', description: '', rate: '', category: '' })
  const [saving, setSaving]       = useState(false)

  useEffect(() => { loadServices() }, [])

  async function loadServices() {
    setLoading(true)
    try {
      const snap = await getDocs(query(collection(db, 'services'), orderBy('name')))
      setServices(snap.docs.map(d => ({ id: d.id, ...d.data() })))
    } catch { setServices([]) }
    finally { setLoading(false) }
  }

  function openNew() { setForm({ name: '', description: '', rate: '', category: '' }); setEditSvc(null); setShowForm(true) }
  function openEdit(svc) { setForm({ name: svc.name, description: svc.description || '', rate: svc.rate, category: svc.category || '' }); setEditSvc(svc); setShowForm(true) }

  async function save() {
    if (!form.name.trim() || !form.rate) return
    setSaving(true)
    try {
      const data = { name: form.name.trim(), description: form.description.trim(), rate: parseFloat(form.rate), category: form.category.trim() }
      if (editSvc) {
        await updateDoc(doc(db, 'services', editSvc.id), data)
      } else {
        await addDoc(collection(db, 'services'), { ...data, createdAt: serverTimestamp() })
      }
      await loadServices()
      setShowForm(false)
    } finally { setSaving(false) }
  }

  async function remove(svc) {
    if (!confirm(`Delete "${svc.name}"?`)) return
    await deleteDoc(doc(db, 'services', svc.id))
    setServices(s => s.filter(x => x.id !== svc.id))
  }

  const inputCls = 'input-dark w-full rounded-lg px-3 py-2 text-sm'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="rounded-2xl shadow-2xl w-full max-w-xl max-h-[88vh] flex flex-col border border-amber-500/20"
           style={{ background: 'linear-gradient(135deg,#0a140a 0%,#050a05 100%)' }}>

        <div className="flex items-center justify-between px-6 py-4 border-b border-white/22">
          <div className="flex items-center gap-2">
            <Package size={18} className="text-amber-400" />
            <h2 className="font-semibold text-white">Service Catalog</h2>
          </div>
          <div className="flex items-center gap-2">
            {!showForm && (
              <button onClick={openNew} className="btn-green flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium">
                <Plus size={13} /> Add Service
              </button>
            )}
            <button onClick={onClose} className="text-white/60 hover:text-white"><X size={20} /></button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {showForm ? (
            <div className="space-y-3">
              <h3 className="text-sm font-medium text-white mb-4">{editSvc ? 'Edit Service' : 'New Service'}</h3>
              <div>
                <label className="block text-xs text-white/75 mb-1">Service Name *</label>
                <input className={inputCls} value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Website Development" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-white/75 mb-1">Rate (USD) *</label>
                  <input type="number" className={inputCls} value={form.rate} onChange={e => setForm(f => ({ ...f, rate: e.target.value }))} placeholder="0.00" min="0" step="0.01" />
                </div>
                <div>
                  <label className="block text-xs text-white/75 mb-1">Category</label>
                  <input className={inputCls} value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))} placeholder="e.g. Web, IT, Consulting" />
                </div>
              </div>
              <div>
                <label className="block text-xs text-white/75 mb-1">Description</label>
                <textarea className={`${inputCls} resize-none`} rows={2} value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="Brief description of this service" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button onClick={() => setShowForm(false)} className="px-4 py-2 text-sm text-white/70 hover:text-white">Cancel</button>
                <button onClick={save} disabled={saving || !form.name.trim() || !form.rate} className="btn-green flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-40">
                  {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                  {saving ? 'Saving...' : 'Save'}
                </button>
              </div>
            </div>
          ) : loading ? (
            <div className="flex justify-center py-12"><Loader2 size={24} className="animate-spin text-amber-400" /></div>
          ) : services.length === 0 ? (
            <div className="text-center py-12">
              <Package size={36} className="text-white/40 mx-auto mb-3" />
              <p className="text-white/60 text-sm">No services yet. Add your first one.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {services.map(svc => (
                <div key={svc.id} className="flex items-center gap-3 px-4 py-3 rounded-xl border border-white/15 bg-white/3 hover:border-white/15 group">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-medium text-white text-sm">{svc.name}</p>
                      {svc.category && <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400/70 border border-amber-500/20">{svc.category}</span>}
                    </div>
                    {svc.description && <p className="text-xs text-white/60 mt-0.5 truncate">{svc.description}</p>}
                  </div>
                  <span className="font-semibold text-amber-400 text-sm shrink-0">{fmt(svc.rate)}</span>
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    {onSelectService && (
                      <button onClick={() => { onSelectService(svc); onClose() }} className="p-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 text-xs font-medium px-2" title="Add to invoice">
                        + Add
                      </button>
                    )}
                    <button onClick={() => openEdit(svc)} className="p-1.5 rounded-lg hover:bg-white/8 text-white/60 hover:text-amber-400 transition-colors"><Edit2 size={14} /></button>
                    <button onClick={() => remove(svc)} className="p-1.5 rounded-lg hover:bg-red-500/10 text-white/60 hover:text-red-400 transition-colors"><Trash2 size={14} /></button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}


// ─── Client Search Input ───────────────────────────────────────────────────────
function ClientSearch({ value, onSelect }) {
  const [query, setQuery]       = useState(value || '')
  const [contacts, setContacts] = useState([])
  const [open, setOpen]         = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    // Load contacts immediately
    getDocs(collection(db, 'contacts'))
      .then(snap => setContacts(snap.docs.map(d => ({ id: d.id, ...d.data() }))))
      .catch(() => {})
  }, [])

  useEffect(() => {
    function handler(e) { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  useEffect(() => { setQuery(value || '') }, [value])

  const visible = query.trim()
    ? contacts.filter(c =>
        `${c.firstName} ${c.lastName}`.toLowerCase().includes(query.toLowerCase()) ||
        (c.email || '').toLowerCase().includes(query.toLowerCase()) ||
        (c.company || '').toLowerCase().includes(query.toLowerCase())
      ).slice(0, 8)
    : contacts.slice(0, 8)

  function handleChange(e) {
    setQuery(e.target.value)
    onSelect({ name: e.target.value, email: '' })
    setOpen(true)
  }

  function pick(contact) {
    const name = `${contact.firstName} ${contact.lastName}`
    setQuery(name)
    onSelect({ name, email: contact.email || '' })
    setOpen(false)
  }

  return (
    <div className="relative" ref={ref}>
      <input
        className="input-dark w-full rounded-lg px-3 py-2 text-sm"
        placeholder="Select or type client name..."
        value={query}
        onChange={handleChange}
        onFocus={() => setOpen(true)}
      />
      {open && visible.length > 0 && (
        <div className="absolute left-0 top-full mt-1 z-30 w-full rounded-xl border border-white/15 shadow-2xl overflow-hidden" style={{ background: '#0a140a' }}>
          {visible.map(c => (
            <button key={c.id} onClick={() => pick(c)}
              className="w-full text-left px-4 py-2.5 hover:bg-white/5 flex items-center gap-3 border-b border-white/5 last:border-0">
              <div className="w-7 h-7 rounded-full bg-amber-500/15 border border-amber-500/25 flex items-center justify-center text-xs font-semibold text-amber-400 shrink-0">
                {c.firstName?.[0]}{c.lastName?.[0]}
              </div>
              <div className="min-w-0">
                <p className="text-sm text-white">{c.firstName} {c.lastName}</p>
                {c.email && <p className="text-xs text-white/50 truncate">{c.email}</p>}
                {c.company && <p className="text-xs text-white/35 truncate">{c.company}</p>}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── Invoice Form Modal ────────────────────────────────────────────────────────
function InvoiceModal({ invoice, nextNumber, onClose, onSaved }) {
  const [form, setForm] = useState({
    invoiceNumber: invoice?.invoiceNumber || nextNumber,
    clientName:    invoice?.clientName    || '',
    clientEmail:   invoice?.clientEmail   || '',
    issueDate:     invoice?.issueDate     || new Date().toISOString().slice(0, 10),
    dueDate:       invoice?.dueDate       || '',
    status:        invoice?.status        || 'draft',
    taxPct:        invoice?.taxPct        || '0',
    notes:         invoice?.notes         || '',
    items: invoice?.items || [{ description: '', qty: '1', rate: '' }],
  })
  const [saving, setSaving] = useState(false)
  const [error, setError]   = useState('')

  // ── Services panel state ──
  const [services, setServices]     = useState([])
  const [svcLoading, setSvcLoading] = useState(true)
  const [editingSvc, setEditingSvc] = useState(null)
  const [svcForm, setSvcForm]       = useState({ name: '', description: '', rate: '', category: '' })
  const [svcSaving, setSvcSaving]   = useState(false)

  useEffect(() => { loadSvcs() }, [])

  async function loadSvcs() {
    setSvcLoading(true)
    try {
      const snap = await getDocs(query(collection(db, 'services'), orderBy('name')))
      setServices(snap.docs.map(d => ({ id: d.id, ...d.data() })))
    } catch {}
    finally { setSvcLoading(false) }
  }

  function openNewSvc()  { setSvcForm({ name: '', description: '', rate: '', category: '' }); setEditingSvc('new') }
  function openEditSvc(svc) { setSvcForm({ name: svc.name, description: svc.description || '', rate: String(svc.rate), category: svc.category || '' }); setEditingSvc(svc) }

  async function saveSvc() {
    if (!svcForm.name.trim() || !svcForm.rate) return
    setSvcSaving(true)
    try {
      const data = { name: svcForm.name.trim(), description: svcForm.description.trim(), rate: parseFloat(svcForm.rate), category: svcForm.category.trim() }
      if (editingSvc === 'new') {
        await addDoc(collection(db, 'services'), { ...data, createdAt: serverTimestamp() })
      } else {
        await updateDoc(doc(db, 'services', editingSvc.id), data)
      }
      await loadSvcs()
      setEditingSvc(null)
    } finally { setSvcSaving(false) }
  }

  async function deleteSvc(svc) {
    if (!confirm(`Delete "${svc.name}"?`)) return
    await deleteDoc(doc(db, 'services', svc.id))
    setServices(s => s.filter(x => x.id !== svc.id))
  }

  // ── Invoice helpers ──
  function setField(field, val) { setForm(f => ({ ...f, [field]: val })) }
  function setItem(i, field, val) {
    setForm(f => { const items = [...f.items]; items[i] = { ...items[i], [field]: val }; return { ...f, items } })
  }
  function removeItem(i) { setForm(f => ({ ...f, items: f.items.filter((_, idx) => idx !== i) })) }
  function addBlankItem() { setForm(f => ({ ...f, items: [...f.items, { description: '', qty: '1', rate: '' }] })) }
  function addSvcToInvoice(svc) {
    setForm(f => ({ ...f, items: [...f.items, { description: svc.name, qty: '1', rate: String(svc.rate) }] }))
  }

  const { subtotal, tax, total } = calcTotals(form.items, form.taxPct)

  async function save() {
    if (!form.clientName.trim()) { setError('Client name is required.'); return }
    setSaving(true); setError('')
    try {
      const data = { ...form, subtotal, tax, total }
      if (invoice?.id) {
        await updateDoc(doc(db, 'invoices', invoice.id), { ...data, updatedAt: serverTimestamp() })
      } else {
        await addDoc(collection(db, 'invoices'), { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
      }
      onSaved(); onClose()
    } catch { setError('Failed to save. Check Firebase connection.') }
    finally { setSaving(false) }
  }

  const inputCls = 'input-dark w-full rounded-lg px-3 py-2 text-sm'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="rounded-2xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col border border-amber-500/20"
           style={{ background: 'linear-gradient(135deg,#0a140a 0%,#050a05 100%)' }}>

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 shrink-0">
          <h2 className="font-semibold text-white">{invoice ? 'Edit Invoice' : 'New Invoice'}</h2>
          <button onClick={onClose} className="text-white/40 hover:text-white"><X size={20} /></button>
        </div>

        {/* Two-column body */}
        <div className="flex flex-1 min-h-0">

          {/* ── Left: Invoice form ── */}
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
            {error && <p className="text-sm text-red-400 bg-red-500/10 border border-red-500/25 rounded-lg px-3 py-2">{error}</p>}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-white/55 mb-1">Invoice #</label>
                <input className={inputCls} value={form.invoiceNumber} onChange={e => setField('invoiceNumber', e.target.value)} />
              </div>
              <div>
                <label className="block text-xs text-white/55 mb-1">Status</label>
                <select className={`${inputCls} cursor-pointer`} value={form.status} onChange={e => setField('status', e.target.value)}>
                  {STATUSES.filter(s => s.value !== 'all').map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-white/55 mb-1">Client Name *</label>
                <ClientSearch
                  value={form.clientName}
                  onSelect={({ name, email }) => setForm(f => ({ ...f, clientName: name, clientEmail: email || f.clientEmail }))}
                />
              </div>
              <div>
                <label className="block text-xs text-white/55 mb-1">Client Email</label>
                <input type="email" className={inputCls} value={form.clientEmail} onChange={e => setField('clientEmail', e.target.value)} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-white/55 mb-1">Issue Date</label>
                <input type="date" className={inputCls} value={form.issueDate} onChange={e => setField('issueDate', e.target.value)} />
              </div>
              <div>
                <label className="block text-xs text-white/55 mb-1">Due Date</label>
                <input type="date" className={inputCls} value={form.dueDate} onChange={e => setField('dueDate', e.target.value)} />
              </div>
            </div>

            {/* Line items */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs text-white/55">Line Items</label>
                <button onClick={addBlankItem} className="text-xs text-white/40 hover:text-white/70 flex items-center gap-1">
                  <Plus size={12} /> Blank row
                </button>
              </div>

              {/* Quick-add from rate card */}
              <div className="mb-3">
                <select
                  className="input-dark w-full rounded-lg px-3 py-2 text-sm cursor-pointer"
                  value=""
                  onChange={e => {
                    const val = e.target.value
                    if (!val) return
                    if (val === '__custom__') {
                      addBlankItem()
                    } else {
                      const [gIdx, iIdx] = val.split('-').map(Number)
                      const svc = RATE_CARD[gIdx].items[iIdx]
                      setForm(f => ({
                        ...f,
                        items: [...f.items, {
                          description: svc.name,
                          qty: '1',
                          rate: String(svc.rate),
                          isHourly: svc.isHourly || false,
                          hours: svc.isHourly ? '1' : undefined,
                          minutes: svc.isHourly ? '0' : undefined,
                        }],
                      }))
                    }
                    e.target.value = ''
                  }}
                >
                  <option value="">＋ Quick-add from Rate Card…</option>
                  {RATE_CARD.map((group, gIdx) => (
                    <optgroup key={gIdx} label={group.group}>
                      {group.items.map((item, iIdx) => (
                        <option key={iIdx} value={`${gIdx}-${iIdx}`}>
                          {item.name} — {item.isHourly ? `$${item.rate}/hr` : `$${item.rate.toLocaleString()}`}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                  <optgroup label="─────────────">
                    <option value="__custom__">Custom item (blank row)</option>
                  </optgroup>
                </select>
              </div>
              {form.items.length === 0 ? (
                <p className="text-xs text-white/25 py-4 text-center border border-dashed border-white/10 rounded-lg">
                  Click a service → to add it, or add a blank row
                </p>
              ) : (
                <div className="space-y-2">
                  <div className="grid grid-cols-12 gap-2 text-xs text-white/35 px-1">
                    <span className="col-span-5">Description</span>
                    <span className="col-span-2 text-center">Qty / Time</span>
                    <span className="col-span-2 text-right">Rate</span>
                    <span className="col-span-2 text-right">Amount</span>
                    <span className="col-span-1" />
                  </div>
                  {form.items.map((item, i) => {
                    const lineAmt = item.isHourly
                      ? ((parseFloat(item.hours) || 0) + (parseFloat(item.minutes) || 0) / 60) * (parseFloat(item.rate) || 0)
                      : (parseFloat(item.qty) || 0) * (parseFloat(item.rate) || 0)
                    return (
                    <div key={i} className="grid grid-cols-12 gap-2 items-center">
                      <input className={`${inputCls} col-span-5`} placeholder="Description" value={item.description} onChange={e => setItem(i, 'description', e.target.value)} />
                      {item.isHourly ? (
                        <div className="col-span-2 flex gap-1 items-center">
                          <div className="flex-1 relative">
                            <input
                              className="input-dark w-full rounded-lg px-1 py-2 text-xs text-center"
                              type="number" min="0" placeholder="0"
                              value={item.hours ?? ''}
                              onChange={e => setItem(i, 'hours', e.target.value)}
                              title="Hours"
                            />
                            <span className="absolute right-1 top-1/2 -translate-y-1/2 text-white/30 text-[10px] pointer-events-none">h</span>
                          </div>
                          <div className="flex-1 relative">
                            <input
                              className="input-dark w-full rounded-lg px-1 py-2 text-xs text-center"
                              type="number" min="0" max="59" placeholder="0"
                              value={item.minutes ?? ''}
                              onChange={e => setItem(i, 'minutes', e.target.value)}
                              title="Minutes"
                            />
                            <span className="absolute right-1 top-1/2 -translate-y-1/2 text-white/30 text-[10px] pointer-events-none">m</span>
                          </div>
                        </div>
                      ) : (
                        <input className={`${inputCls} col-span-2 text-center`} type="number" min="1" value={item.qty} onChange={e => setItem(i, 'qty', e.target.value)} />
                      )}
                      <input className={`${inputCls} col-span-2 text-right`} type="number" min="0" step="0.01" placeholder="0.00" value={item.rate} onChange={e => setItem(i, 'rate', e.target.value)} />
                      <div className="col-span-2 text-right text-sm font-semibold text-amber-400 pr-1">{fmt(lineAmt)}</div>
                      <button onClick={() => removeItem(i)} className="col-span-1 flex justify-center text-white/25 hover:text-red-400"><X size={14} /></button>
                    </div>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Totals */}
            <div className="border-t border-white/8 pt-3 space-y-1.5 text-sm">
              <div className="flex justify-between text-white/50"><span>Subtotal</span><span>{fmt(subtotal)}</span></div>
              <div className="flex items-center justify-between text-white/50">
                <div className="flex items-center gap-2">
                  <span>Tax</span>
                  <input className="input-dark w-14 rounded px-2 py-0.5 text-xs text-center" type="number" min="0" max="100" step="0.5" value={form.taxPct} onChange={e => setField('taxPct', e.target.value)} />
                  <span className="text-xs">%</span>
                </div>
                <span>{fmt(tax)}</span>
              </div>
              <div className="flex justify-between font-semibold text-white text-base pt-1 border-t border-white/8">
                <span>Total</span><span className="text-amber-400">{fmt(total)}</span>
              </div>
            </div>

            <div>
              <label className="block text-xs text-white/55 mb-1">Notes / Terms</label>
              <textarea className={`${inputCls} resize-none`} rows={2} value={form.notes} onChange={e => setField('notes', e.target.value)} placeholder="Payment terms, thank you note, etc." />
            </div>
          </div>

          {/* ── Right: My Services ── */}
          <div className="w-72 shrink-0 flex flex-col bg-white/2 border-l border-white/8">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/8 shrink-0">
              <div className="flex items-center gap-2">
                <Package size={14} className="text-amber-400" />
                <span className="text-xs font-semibold text-white">My Services</span>
              </div>
              {editingSvc === null && (
                <button onClick={openNewSvc} className="text-xs text-amber-400 hover:text-amber-300 flex items-center gap-1">
                  <Plus size={12} /> New
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2">
              {/* Add/Edit form */}
              {editingSvc !== null && (
                <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3 space-y-2 mb-1">
                  <p className="text-xs font-semibold text-amber-400">{editingSvc === 'new' ? 'New Service' : 'Edit Service'}</p>
                  <input className={inputCls} placeholder="Service name *" value={svcForm.name} onChange={e => setSvcForm(f => ({ ...f, name: e.target.value }))} />
                  <div className="grid grid-cols-2 gap-2">
                    <input className={inputCls} type="number" placeholder="Rate $" min="0" step="0.01" value={svcForm.rate} onChange={e => setSvcForm(f => ({ ...f, rate: e.target.value }))} />
                    <input className={inputCls} placeholder="Category" value={svcForm.category} onChange={e => setSvcForm(f => ({ ...f, category: e.target.value }))} />
                  </div>
                  <input className={inputCls} placeholder="Description (optional)" value={svcForm.description} onChange={e => setSvcForm(f => ({ ...f, description: e.target.value }))} />
                  <div className="flex gap-2 pt-1">
                    <button onClick={() => setEditingSvc(null)} className="text-xs text-white/40 hover:text-white px-2 py-1">Cancel</button>
                    <button onClick={saveSvc} disabled={svcSaving || !svcForm.name.trim() || !svcForm.rate}
                      className="flex-1 btn-green flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium disabled:opacity-40">
                      {svcSaving ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
                      Save
                    </button>
                  </div>
                </div>
              )}

              {svcLoading ? (
                <div className="flex justify-center py-8"><Loader2 size={20} className="animate-spin text-amber-400" /></div>
              ) : services.length === 0 && editingSvc === null ? (
                <p className="text-xs text-white/30 text-center py-6">No services yet. Add one above.</p>
              ) : (
                services.map(svc => (
                  <div key={svc.id} className="group rounded-lg border border-white/8 bg-white/3 hover:border-amber-500/30 transition-all">
                    <div className="flex items-center gap-2 px-3 pt-2.5 pb-1">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-white truncate">{svc.name}</p>
                        {svc.category && <p className="text-xs text-white/35">{svc.category}</p>}
                        {svc.description && <p className="text-xs text-white/30 truncate">{svc.description}</p>}
                      </div>
                      <span className="text-xs font-semibold text-amber-400 shrink-0">{fmt(svc.rate)}</span>
                    </div>
                    <div className="flex items-center gap-1 px-2 pb-2">
                      <button onClick={() => addSvcToInvoice(svc)}
                        className="flex-1 text-xs bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 rounded-md py-1 font-medium transition-colors">
                        + Add to Invoice
                      </button>
                      <button onClick={() => openEditSvc(svc)} className="p-1.5 text-white/30 hover:text-amber-400 transition-colors"><Edit2 size={13} /></button>
                      <button onClick={() => deleteSvc(svc)} className="p-1.5 text-white/30 hover:text-red-400 transition-colors"><Trash2 size={13} /></button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-white/10 flex justify-end gap-3 shrink-0">
          <button onClick={onClose} className="px-4 py-2 text-sm text-white/50 hover:text-white transition-colors">Cancel</button>
          <button onClick={save} disabled={saving} className="btn-green flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium">
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
            {saving ? 'Saving...' : 'Save Invoice'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Email Preview Modal ─────────────────────────────────────────────────────
function EmailPreviewModal({ preview, onClose, onMarkSent, showToast }) {
  const [copied, setCopied] = useState(false)
  const iframeRef = useRef(null)

  async function copyHtml() {
    try {
      await navigator.clipboard.writeText(preview.html)
      setCopied(true)
      showToast('HTML copied to clipboard', 'success')
      setTimeout(() => setCopied(false), 2000)
    } catch {
      showToast('Failed to copy — try selecting manually', 'error')
    }
  }

  function openMailto() {
    const subject = encodeURIComponent(`Invoice ${preview.invoiceNumber}`)
    const body = encodeURIComponent(`Hi,\n\nPlease find your invoice below. You can pay online here:\n${preview.sessionUrl}\n\nThank you,\nHinrichs Specialty Services`)
    window.open(`mailto:${preview.clientEmail}?subject=${subject}&body=${body}`, '_blank')
  }

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-[#0f1f0f] border border-white/15 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/15">
          <div>
            <h2 className="text-lg font-bold text-white">Invoice Email Ready</h2>
            <p className="text-sm text-white/55 mt-0.5">Copy the HTML below and paste it into your email client</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/8 text-white/60 hover:text-white transition-colors">
            <X size={18} />
          </button>
        </div>

        {/* Preview */}
        <div className="flex-1 overflow-hidden p-4">
          <iframe
            ref={iframeRef}
            srcDoc={preview.html}
            title="Invoice email preview"
            className="w-full h-full rounded-xl border border-white/10 bg-white"
            style={{ minHeight: '400px' }}
            sandbox="allow-same-origin"
          />
        </div>

        {/* Actions */}
        <div className="px-6 py-4 border-t border-white/15 flex flex-wrap gap-3">
          <button
            onClick={copyHtml}
            className="flex items-center gap-2 btn-green px-4 py-2 rounded-lg text-sm font-medium"
          >
            {copied ? <Check size={15} /> : <Copy size={15} />}
            {copied ? 'Copied!' : 'Copy HTML'}
          </button>

          <a
            href={preview.sessionUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 bg-white/5 hover:bg-white/8 border border-white/22 text-white/70 hover:text-white px-4 py-2 rounded-lg text-sm font-medium transition-all"
          >
            <ExternalLink size={15} />
            Payment Link
          </a>

          <button
            onClick={openMailto}
            className="flex items-center gap-2 bg-white/5 hover:bg-white/8 border border-white/22 text-white/70 hover:text-white px-4 py-2 rounded-lg text-sm font-medium transition-all"
          >
            <Mail size={15} />
            Open in Mail App
          </button>

          <button
            onClick={onMarkSent}
            className="flex items-center gap-2 bg-white/5 hover:bg-white/8 border border-white/22 text-white/70 hover:text-white px-4 py-2 rounded-lg text-sm font-medium transition-all ml-auto"
          >
            <CheckCircle size={15} />
            Mark as Sent
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Invoice Detail Panel ────────────────────────────────────────────────────
function InvoicePanel({ invoice, onClose, onEdit, onDelete, onStatusChange, onSend, sending }) {
  return (
    <div className="flex flex-col h-full border-l border-white/15 bg-[#0f1f0f]">
      <div className="flex items-start justify-between px-5 py-4 border-b border-white/15">
        <div>
          <p className="text-xs text-white/55 mb-1">{invoice.invoiceNumber}</p>
          <h3 className="font-semibold text-white text-lg">{invoice.clientName}</h3>
          {invoice.clientEmail && <p className="text-sm text-white/65 mt-0.5">{invoice.clientEmail}</p>}
          <div className="mt-2"><StatusBadge status={invoice.status} /></div>
        </div>
        <div className="flex items-center gap-1">
          <button onClick={() => printInvoice(invoice, logo)} className="p-1.5 rounded-lg hover:bg-white/8 text-white/60 hover:text-white transition-colors" title="Print Invoice"><Printer size={16} /></button>
          <button onClick={() => onEdit(invoice)} className="p-1.5 rounded-lg hover:bg-white/8 text-white/60 hover:text-amber-400 transition-colors"><Edit2 size={16} /></button>
          <button onClick={() => onDelete(invoice)} className="p-1.5 rounded-lg hover:bg-red-500/10 text-white/60 hover:text-red-400 transition-colors"><Trash2 size={16} /></button>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/8 text-white/60 hover:text-white transition-colors ml-1"><X size={16} /></button>
        </div>
      </div>

      <div className="px-5 py-3 border-b border-white/15 grid grid-cols-2 gap-3 text-sm">
        {invoice.issueDate && <div><p className="text-white/55 text-xs mb-0.5">Issued</p><p className="text-white/80">{invoice.issueDate}</p></div>}
        {invoice.dueDate   && <div><p className="text-white/55 text-xs mb-0.5">Due</p><p className="text-white/80">{invoice.dueDate}</p></div>}
      </div>

      <div className="px-5 py-3 border-b border-white/15 flex-1 overflow-y-auto">
        <p className="text-xs text-white/55 mb-2">Line Items</p>
        <div className="space-y-1.5">
          {(invoice.items || []).map((item, i) => (
            <div key={i} className="flex justify-between text-sm">
              <span className="text-white/70 flex-1">{item.description}</span>
              <span className="text-white/60 mx-3">{item.qty} × {fmt(item.rate)}</span>
              <span className="text-white/80 font-medium">{fmt((parseFloat(item.qty)||0)*(parseFloat(item.rate)||0))}</span>
            </div>
          ))}
        </div>
        <div className="mt-3 pt-3 border-t border-white/15 space-y-1 text-sm">
          <div className="flex justify-between text-white/65"><span>Subtotal</span><span>{fmt(invoice.subtotal)}</span></div>
          {invoice.taxPct > 0 && <div className="flex justify-between text-white/65"><span>Tax ({invoice.taxPct}%)</span><span>{fmt(invoice.tax)}</span></div>}
          <div className="flex justify-between font-bold text-base text-white pt-1 border-t border-white/15">
            <span>Total</span><span className="text-amber-400">{fmt(invoice.total)}</span>
          </div>
        </div>
        {invoice.notes && (
          <div className="mt-3 pt-3 border-t border-white/15">
            <p className="text-xs text-white/55 mb-1">Notes</p>
            <p className="text-sm text-white/75">{invoice.notes}</p>
          </div>
        )}
      </div>

      <div className="px-5 py-3 border-t border-white/15 space-y-3">
        <div>
          <p className="text-xs text-white/55 mb-2">Mark as</p>
          <div className="flex gap-2 flex-wrap">
            {STATUSES.filter(s => s.value !== 'all' && s.value !== invoice.status).map(s => (
              <button key={s.value} onClick={() => onStatusChange(invoice, s.value)}
                className={`text-xs px-3 py-1 rounded-lg border transition-all ${s.color}`}>
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Send Invoice via Email */}
        <button
          onClick={() => onSend(invoice)}
          disabled={sending || !invoice.clientEmail}
          title={!invoice.clientEmail ? 'Add a client email to enable sending' : ''}
          className="w-full flex items-center justify-center gap-2 btn-green px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {sending ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
          {sending ? 'Generating...' : 'Generate Invoice Email'}
        </button>

        {!invoice.clientEmail && (
          <p className="text-xs text-white/40 text-center -mt-1">Add a client email to enable sending</p>
        )}

        <button
          onClick={() => printInvoice(invoice, logo)}
          className="w-full flex items-center justify-center gap-2 bg-white/5 hover:bg-white/8 border border-white/22 text-white/70 hover:text-white px-4 py-2 rounded-lg text-sm font-medium transition-all"
        >
          <Printer size={15} />
          Print / Save PDF
        </button>
      </div>
    </div>
  )
}

// ─── Main Invoices Page ───────────────────────────────────────────────────────
export default function InvoicesPage() {
  const [invoices, setInvoices]             = useState([])
  const [loading, setLoading]               = useState(true)
  const [filter, setFilter]                 = useState('all')
  const [selected, setSelected]             = useState(null)
  const [showModal, setShowModal]           = useState(false)
  const [editingInvoice, setEditingInvoice] = useState(null)
  const [showCatalog, setShowCatalog]       = useState(false)
  const [sendingId, setSendingId]           = useState(null)
  const [toast, setToast]                   = useState(null)
  const [emailPreview, setEmailPreview]     = useState(null) // { html, sessionUrl, clientEmail, invoiceNumber }

  useEffect(() => {
    if (!isFirebaseConfigured) { setLoading(false); return }
    const q = query(collection(db, 'invoices'), orderBy('createdAt', 'desc'))
    const unsub = onSnapshot(q, snap => {
      setInvoices(snap.docs.map(d => ({ id: d.id, ...d.data() })))
      setLoading(false)
    }, () => setLoading(false))
    return unsub
  }, [])

  async function deleteInvoice(inv) {
    if (!confirm(`Delete invoice ${inv.invoiceNumber}? This cannot be undone.`)) return
    await deleteDoc(doc(db, 'invoices', inv.id))
    if (selected?.id === inv.id) setSelected(null)
  }

  async function changeStatus(inv, status) {
    await updateDoc(doc(db, 'invoices', inv.id), { status, updatedAt: serverTimestamp() })
  }

  async function sendInvoice(inv) {
    setSendingId(inv.id)
    try {
      const res = await fetch('/api/send-invoice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ invoice: inv }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to generate invoice email')

      setEmailPreview({
        html: data.emailHtml,
        sessionUrl: data.sessionUrl,
        clientEmail: inv.clientEmail,
        invoiceNumber: inv.invoiceNumber,
        invoiceId: inv.id,
      })
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      setSendingId(null)
    }
  }

  function showToast(message, type = 'success') {
    setToast({ message, type })
    setTimeout(() => setToast(null), 5000)
  }

  function openEdit(inv) { setEditingInvoice(inv); setShowModal(true) }
  function closeModal()   { setShowModal(false); setEditingInvoice(null) }

  const nextNumber = `INV-${String(invoices.length + 1).padStart(3, '0')}`
  const filtered   = invoices.filter(inv => filter === 'all' || inv.status === filter)

  const totals = {
    outstanding: invoices.filter(i => i.status === 'sent').reduce((s, i) => s + (i.total || 0), 0),
    paid:        invoices.filter(i => i.status === 'paid').reduce((s, i) => s + (i.total || 0), 0),
    overdue:     invoices.filter(i => i.status === 'overdue').reduce((s, i) => s + (i.total || 0), 0),
  }

  if (!isFirebaseConfigured) return <NotConfigured feature="Invoices" />

  return (
    <div className="flex h-full -m-4 md:-m-8" style={{ height: 'calc(100vh - 0px)' }}>
      {/* Toast notification */}
      {toast && (
        <div className={`fixed top-5 right-5 z-[100] flex items-center gap-3 px-4 py-3 rounded-xl shadow-2xl border text-sm font-medium transition-all
          ${toast.type === 'success'
            ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
            : 'bg-red-500/15 border-red-500/30 text-red-300'
          }`}>
          {toast.type === 'success'
            ? <CheckCircle size={16} className="shrink-0" />
            : <AlertCircle size={16} className="shrink-0" />
          }
          {toast.message}
          <button onClick={() => setToast(null)} className="ml-1 opacity-60 hover:opacity-100"><X size={14} /></button>
        </div>
      )}
      {/* Left pane */}
      <div className={`flex flex-col ${selected ? 'hidden md:flex md:w-1/2 lg:w-3/5' : 'flex-1'}`}>
        <div className="flex items-center justify-between px-4 md:px-8 pt-4 md:pt-8 pb-4 border-b border-white/15">
          <div>
            <h1 className="text-2xl font-bold text-white">Invoices</h1>
            <p className="text-white/70 text-sm mt-0.5">{invoices.length} total</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowCatalog(true)}
              className="flex items-center gap-2 bg-white/5 hover:bg-white/8 border border-white/25 text-white/60 hover:text-white px-3 py-2 rounded-lg text-sm font-medium transition-all"
            >
              <Package size={15} /> Service Catalog
            </button>
            <button
              onClick={() => { setEditingInvoice(null); setShowModal(true) }}
              className="btn-green flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium"
            >
              <Plus size={16} /> New Invoice
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 px-4 md:px-8 py-4 border-b border-white/15">
          {[
            { label: 'Outstanding', value: totals.outstanding, color: 'text-blue-400' },
            { label: 'Paid',        value: totals.paid,        color: 'text-emerald-400' },
            { label: 'Overdue',     value: totals.overdue,     color: 'text-red-400' },
          ].map(({ label, value, color }) => (
            <div key={label} className="bg-white/3 border border-white/15 rounded-xl px-3 py-3">
              <p className="text-xs text-white/55 mb-1">{label}</p>
              <p className={`text-base font-bold ${color}`}>{fmt(value)}</p>
            </div>
          ))}
        </div>

        <div className="flex gap-1.5 px-4 md:px-8 py-3 border-b border-white/15">
          {STATUSES.map(s => (
            <button key={s.value} onClick={() => setFilter(s.value)}
              className={`text-xs px-3 py-1 rounded-lg border transition-all font-medium ${
                filter === s.value
                  ? 'bg-amber-500/15 border-amber-500/30 text-amber-400'
                  : 'border-white/22 text-white/60 hover:text-white/85'
              }`}>
              {s.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto px-4 md:px-8 py-4">
          {loading ? (
            <div className="flex justify-center py-16"><Loader2 size={28} className="animate-spin text-amber-400" /></div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-20">
              <FileText size={40} className="text-white/15 mx-auto mb-3" />
              <p className="text-white/60 text-sm">
                {invoices.length === 0 ? 'No invoices yet. Create your first one.' : 'No invoices match this filter.'}
              </p>
            </div>
          ) : (
            <div className="space-y-1.5">
              {filtered.map(inv => (
                <button key={inv.id} onClick={() => setSelected(inv)}
                  className={`w-full text-left flex items-center gap-4 px-4 py-3 rounded-xl border transition-all ${
                    selected?.id === inv.id ? 'bg-amber-500/10 border-amber-500/25 glow-green' : 'card-dark hover:border-white/15'
                  }`}>
                  <div className="w-10 h-10 rounded-lg bg-blue-500/15 border border-blue-500/25 flex items-center justify-center shrink-0">
                    <DollarSign size={18} className="text-blue-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-medium text-white text-sm">{inv.clientName}</p>
                      <span className="text-xs text-white/50">{inv.invoiceNumber}</span>
                    </div>
                    <p className="text-xs text-white/60">{inv.dueDate ? `Due ${inv.dueDate}` : inv.issueDate || ''}</p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-semibold text-amber-400 text-sm">{fmt(inv.total)}</span>
                    <StatusBadge status={inv.status} />
                    <ChevronRight size={14} className="text-white/40" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {selected && (
        <div className="flex-1 md:w-1/2 lg:w-2/5 flex flex-col overflow-hidden">
          <InvoicePanel
            invoice={invoices.find(i => i.id === selected.id) || selected}
            onClose={() => setSelected(null)}
            onEdit={openEdit}
            onDelete={deleteInvoice}
            onStatusChange={changeStatus}
            onSend={sendInvoice}
            sending={sendingId === selected.id}
          />
        </div>
      )}

      {showModal && (
        <InvoiceModal
          invoice={editingInvoice}
          nextNumber={nextNumber}
          onClose={closeModal}
          onSaved={() => {}}
        />
      )}

      {showCatalog && (
        <ServiceCatalogModal onClose={() => setShowCatalog(false)} />
      )}

      {emailPreview && (
        <EmailPreviewModal
          preview={emailPreview}
          onClose={() => setEmailPreview(null)}
          onMarkSent={async () => {
            await updateDoc(doc(db, 'invoices', emailPreview.invoiceId), { status: 'sent', updatedAt: serverTimestamp() })
            showToast('Invoice marked as sent', 'success')
            setEmailPreview(null)
          }}
          showToast={showToast}
        />
      )}
    </div>
  )
}
