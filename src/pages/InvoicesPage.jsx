import { useEffect, useState } from 'react'
import {
  collection, getDocs, addDoc, updateDoc, deleteDoc,
  doc, serverTimestamp, query, orderBy, onSnapshot
} from 'firebase/firestore'
import { db, isFirebaseConfigured } from '../firebase'
import NotConfigured from '../components/NotConfigured'
import {
  FileText, Plus, X, Loader2, Check, Trash2, Edit2,
  Send, DollarSign, ChevronRight, Printer
} from 'lucide-react'

// ─── Constants ────────────────────────────────────────────────────────────────
const STATUSES = [
  { value: 'all',     label: 'All' },
  { value: 'draft',   label: 'Draft',   color: 'bg-white/8 text-white/45 border-white/12' },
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
  const subtotal = items.reduce((s, i) => s + (parseFloat(i.qty) || 0) * (parseFloat(i.rate) || 0), 0)
  const tax = subtotal * ((parseFloat(taxPct) || 0) / 100)
  return { subtotal, tax, total: subtotal + tax }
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

  function setField(field, val) { setForm(f => ({ ...f, [field]: val })) }

  function setItem(i, field, val) {
    setForm(f => {
      const items = [...f.items]
      items[i] = { ...items[i], [field]: val }
      return { ...f, items }
    })
  }

  function addItem() {
    setForm(f => ({ ...f, items: [...f.items, { description: '', qty: '1', rate: '' }] }))
  }

  function removeItem(i) {
    setForm(f => ({ ...f, items: f.items.filter((_, idx) => idx !== i) }))
  }

  const { subtotal, tax, total } = calcTotals(form.items, form.taxPct)

  async function save() {
    if (!form.clientName.trim()) { setError('Client name is required.'); return }
    if (form.items.length === 0) { setError('Add at least one line item.'); return }
    setSaving(true)
    setError('')
    try {
      const data = { ...form, subtotal, tax, total }
      if (invoice?.id) {
        await updateDoc(doc(db, 'invoices', invoice.id), { ...data, updatedAt: serverTimestamp() })
      } else {
        await addDoc(collection(db, 'invoices'), { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
      }
      onSaved()
      onClose()
    } catch { setError('Failed to save. Check Firebase connection.') }
    finally { setSaving(false) }
  }

  const inputCls = 'input-dark w-full rounded-lg px-3 py-2 text-sm'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="rounded-2xl shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col border border-amber-500/20"
           style={{ background: 'linear-gradient(135deg,#0e1535 0%,#0a1028 100%)' }}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <h2 className="font-semibold text-white">{invoice ? 'Edit Invoice' : 'New Invoice'}</h2>
          <button onClick={onClose} className="text-white/40 hover:text-white"><X size={20} /></button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {error && <p className="text-sm text-red-400 bg-red-500/10 border border-red-500/25 rounded-lg px-3 py-2">{error}</p>}

          {/* Top row */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-white/55 mb-1">Invoice #</label>
              <input className={inputCls} value={form.invoiceNumber} onChange={e => setField('invoiceNumber', e.target.value)} />
            </div>
            <div>
              <label className="block text-xs text-white/55 mb-1">Status</label>
              <select className={`${inputCls} cursor-pointer`} value={form.status} onChange={e => setField('status', e.target.value)}>
                {STATUSES.filter(s => s.value !== 'all').map(s => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Client */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-white/55 mb-1">Client Name *</label>
              <input className={inputCls} value={form.clientName} onChange={e => setField('clientName', e.target.value)} />
            </div>
            <div>
              <label className="block text-xs text-white/55 mb-1">Client Email</label>
              <input type="email" className={inputCls} value={form.clientEmail} onChange={e => setField('clientEmail', e.target.value)} />
            </div>
          </div>

          {/* Dates */}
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
              <button onClick={addItem} className="text-xs text-amber-400 hover:text-amber-300 flex items-center gap-1">
                <Plus size={12} /> Add item
              </button>
            </div>
            <div className="space-y-2">
              <div className="grid grid-cols-12 gap-2 text-xs text-white/35 px-1">
                <span className="col-span-6">Description</span>
                <span className="col-span-2 text-center">Qty</span>
                <span className="col-span-3 text-right">Rate</span>
                <span className="col-span-1" />
              </div>
              {form.items.map((item, i) => (
                <div key={i} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    className={`${inputCls} col-span-6`}
                    placeholder="Description"
                    value={item.description}
                    onChange={e => setItem(i, 'description', e.target.value)}
                  />
                  <input
                    className={`${inputCls} col-span-2 text-center`}
                    type="number" min="1" placeholder="1"
                    value={item.qty}
                    onChange={e => setItem(i, 'qty', e.target.value)}
                  />
                  <input
                    className={`${inputCls} col-span-3 text-right`}
                    type="number" min="0" step="0.01" placeholder="0.00"
                    value={item.rate}
                    onChange={e => setItem(i, 'rate', e.target.value)}
                  />
                  <button
                    onClick={() => removeItem(i)}
                    className="col-span-1 flex justify-center text-white/25 hover:text-red-400 transition-colors"
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Totals */}
          <div className="border-t border-white/8 pt-3 space-y-1.5 text-sm">
            <div className="flex justify-between text-white/50">
              <span>Subtotal</span><span>{fmt(subtotal)}</span>
            </div>
            <div className="flex items-center justify-between text-white/50">
              <div className="flex items-center gap-2">
                <span>Tax</span>
                <input
                  className="input-dark w-14 rounded px-2 py-0.5 text-xs text-center"
                  type="number" min="0" max="100" step="0.5"
                  value={form.taxPct}
                  onChange={e => setField('taxPct', e.target.value)}
                />
                <span className="text-xs">%</span>
              </div>
              <span>{fmt(tax)}</span>
            </div>
            <div className="flex justify-between font-semibold text-white text-base pt-1 border-t border-white/8">
              <span>Total</span><span className="text-amber-400">{fmt(total)}</span>
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs text-white/55 mb-1">Notes / Terms</label>
            <textarea className={`${inputCls} resize-none`} rows={2} value={form.notes} onChange={e => setField('notes', e.target.value)} placeholder="Payment terms, thank you note, etc." />
          </div>
        </div>

        <div className="px-6 py-4 border-t border-white/10 flex justify-end gap-3">
          <button onClick={onClose} className="px-4 py-2 text-sm text-white/50 hover:text-white transition-colors">Cancel</button>
          <button
            onClick={save}
            disabled={saving}
            className="btn-gold flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium"
          >
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
            {saving ? 'Saving...' : 'Save Invoice'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Invoice Detail Panel ────────────────────────────────────────────────────
function InvoicePanel({ invoice, onClose, onEdit, onDelete, onStatusChange }) {
  return (
    <div className="flex flex-col h-full border-l border-white/8 bg-[#090d1f]">
      <div className="flex items-start justify-between px-5 py-4 border-b border-white/8">
        <div>
          <p className="text-xs text-white/35 mb-1">{invoice.invoiceNumber}</p>
          <h3 className="font-semibold text-white text-lg">{invoice.clientName}</h3>
          {invoice.clientEmail && <p className="text-sm text-white/45 mt-0.5">{invoice.clientEmail}</p>}
          <div className="mt-2"><StatusBadge status={invoice.status} /></div>
        </div>
        <div className="flex items-center gap-1">
          <button onClick={() => onEdit(invoice)} className="p-1.5 rounded-lg hover:bg-white/8 text-white/40 hover:text-amber-400 transition-colors"><Edit2 size={16} /></button>
          <button onClick={() => onDelete(invoice)} className="p-1.5 rounded-lg hover:bg-red-500/10 text-white/40 hover:text-red-400 transition-colors"><Trash2 size={16} /></button>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/8 text-white/40 hover:text-white transition-colors ml-1"><X size={16} /></button>
        </div>
      </div>

      {/* Dates */}
      <div className="px-5 py-3 border-b border-white/8 grid grid-cols-2 gap-3 text-sm">
        {invoice.issueDate && (
          <div><p className="text-white/35 text-xs mb-0.5">Issued</p><p className="text-white/80">{invoice.issueDate}</p></div>
        )}
        {invoice.dueDate && (
          <div><p className="text-white/35 text-xs mb-0.5">Due</p><p className="text-white/80">{invoice.dueDate}</p></div>
        )}
      </div>

      {/* Line items */}
      <div className="px-5 py-3 border-b border-white/8 flex-1 overflow-y-auto">
        <p className="text-xs text-white/35 mb-2">Line Items</p>
        <div className="space-y-1.5">
          {(invoice.items || []).map((item, i) => (
            <div key={i} className="flex justify-between text-sm">
              <span className="text-white/70 flex-1">{item.description}</span>
              <span className="text-white/40 mx-3">{item.qty} × {fmt(item.rate)}</span>
              <span className="text-white/80 font-medium">{fmt((parseFloat(item.qty)||0) * (parseFloat(item.rate)||0))}</span>
            </div>
          ))}
        </div>

        <div className="mt-3 pt-3 border-t border-white/8 space-y-1 text-sm">
          <div className="flex justify-between text-white/45"><span>Subtotal</span><span>{fmt(invoice.subtotal)}</span></div>
          {invoice.taxPct > 0 && (
            <div className="flex justify-between text-white/45"><span>Tax ({invoice.taxPct}%)</span><span>{fmt(invoice.tax)}</span></div>
          )}
          <div className="flex justify-between font-bold text-base text-white pt-1 border-t border-white/8">
            <span>Total</span><span className="text-amber-400">{fmt(invoice.total)}</span>
          </div>
        </div>

        {invoice.notes && (
          <div className="mt-3 pt-3 border-t border-white/8">
            <p className="text-xs text-white/35 mb-1">Notes</p>
            <p className="text-sm text-white/55">{invoice.notes}</p>
          </div>
        )}
      </div>

      {/* Quick status actions */}
      <div className="px-5 py-3 border-t border-white/8">
        <p className="text-xs text-white/35 mb-2">Mark as</p>
        <div className="flex gap-2 flex-wrap">
          {STATUSES.filter(s => s.value !== 'all' && s.value !== invoice.status).map(s => (
            <button
              key={s.value}
              onClick={() => onStatusChange(invoice, s.value)}
              className={`text-xs px-3 py-1 rounded-lg border transition-all ${s.color}`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

// ─── Main Invoices Page ───────────────────────────────────────────────────────
export default function InvoicesPage() {
  const [invoices, setInvoices]         = useState([])
  const [loading, setLoading]           = useState(true)
  const [filter, setFilter]             = useState('all')
  const [selected, setSelected]         = useState(null)
  const [showModal, setShowModal]       = useState(false)
  const [editingInvoice, setEditingInvoice] = useState(null)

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

  function openEdit(inv) { setEditingInvoice(inv); setShowModal(true) }
  function closeModal()   { setShowModal(false); setEditingInvoice(null) }

  const nextNumber = `INV-${String(invoices.length + 1).padStart(3, '0')}`

  const filtered = invoices.filter(inv => filter === 'all' || inv.status === filter)

  const totals = {
    outstanding: invoices.filter(i => i.status === 'sent').reduce((s, i) => s + (i.total || 0), 0),
    paid:        invoices.filter(i => i.status === 'paid').reduce((s, i) => s + (i.total || 0), 0),
    overdue:     invoices.filter(i => i.status === 'overdue').reduce((s, i) => s + (i.total || 0), 0),
  }

  if (!isFirebaseConfigured) return <NotConfigured feature="Invoices" />

  return (
    <div className="flex h-full -m-4 md:-m-8" style={{ height: 'calc(100vh - 0px)' }}>
      {/* Left pane */}
      <div className={`flex flex-col ${selected ? 'hidden md:flex md:w-1/2 lg:w-3/5' : 'flex-1'}`}>
        {/* Header */}
        <div className="flex items-center justify-between px-4 md:px-8 pt-4 md:pt-8 pb-4 border-b border-white/8">
          <div>
            <h1 className="text-2xl font-bold text-white">Invoices</h1>
            <p className="text-white/50 text-sm mt-0.5">{invoices.length} total</p>
          </div>
          <button
            onClick={() => { setEditingInvoice(null); setShowModal(true) }}
            className="btn-gold flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium"
          >
            <Plus size={16} />
            New Invoice
          </button>
        </div>

        {/* Summary cards */}
        <div className="grid grid-cols-3 gap-3 px-4 md:px-8 py-4 border-b border-white/8">
          {[
            { label: 'Outstanding', value: totals.outstanding, color: 'text-blue-400' },
            { label: 'Paid',        value: totals.paid,        color: 'text-emerald-400' },
            { label: 'Overdue',     value: totals.overdue,     color: 'text-red-400' },
          ].map(({ label, value, color }) => (
            <div key={label} className="bg-white/3 border border-white/8 rounded-xl px-3 py-3">
              <p className="text-xs text-white/35 mb-1">{label}</p>
              <p className={`text-base font-bold ${color}`}>{fmt(value)}</p>
            </div>
          ))}
        </div>

        {/* Filter tabs */}
        <div className="flex gap-1.5 px-4 md:px-8 py-3 border-b border-white/8">
          {STATUSES.map(s => (
            <button
              key={s.value}
              onClick={() => setFilter(s.value)}
              className={`text-xs px-3 py-1 rounded-lg border transition-all font-medium ${
                filter === s.value
                  ? 'bg-amber-500/15 border-amber-500/30 text-amber-400'
                  : 'border-white/10 text-white/40 hover:text-white/70'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        {/* Invoice list */}
        <div className="flex-1 overflow-y-auto px-4 md:px-8 py-4">
          {loading ? (
            <div className="flex justify-center py-16"><Loader2 size={28} className="animate-spin text-amber-400" /></div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-20">
              <FileText size={40} className="text-white/15 mx-auto mb-3" />
              <p className="text-white/40 text-sm">
                {invoices.length === 0 ? 'No invoices yet. Create your first one.' : 'No invoices match this filter.'}
              </p>
            </div>
          ) : (
            <div className="space-y-1.5">
              {filtered.map(inv => (
                <button
                  key={inv.id}
                  onClick={() => setSelected(inv)}
                  className={`w-full text-left flex items-center gap-4 px-4 py-3 rounded-xl border transition-all ${
                    selected?.id === inv.id
                      ? 'bg-amber-500/10 border-amber-500/25 glow-gold'
                      : 'card-dark hover:border-white/15'
                  }`}
                >
                  <div className="w-10 h-10 rounded-lg bg-blue-500/15 border border-blue-500/25 flex items-center justify-center shrink-0">
                    <DollarSign size={18} className="text-blue-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-medium text-white text-sm">{inv.clientName}</p>
                      <span className="text-xs text-white/30">{inv.invoiceNumber}</span>
                    </div>
                    <p className="text-xs text-white/40">
                      {inv.dueDate ? `Due ${inv.dueDate}` : inv.issueDate || ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-semibold text-amber-400 text-sm">{fmt(inv.total)}</span>
                    <StatusBadge status={inv.status} />
                    <ChevronRight size={14} className="text-white/20" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right panel */}
      {selected && (
        <div className="flex-1 md:w-1/2 lg:w-2/5 flex flex-col overflow-hidden">
          <InvoicePanel
            invoice={invoices.find(i => i.id === selected.id) || selected}
            onClose={() => setSelected(null)}
            onEdit={openEdit}
            onDelete={deleteInvoice}
            onStatusChange={changeStatus}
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
    </div>
  )
}
