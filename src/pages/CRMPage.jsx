import { useEffect, useState, useRef } from 'react'
import {
  collection, getDocs, addDoc, updateDoc, deleteDoc,
  doc, serverTimestamp, query, orderBy, onSnapshot
} from 'firebase/firestore'
import { db, isFirebaseConfigured } from '../firebase'
import NotConfigured from '../components/NotConfigured'
import {
  Users, Plus, Search, X, Phone, Mail, Building2,
  StickyNote, PhoneCall, MessageSquare, Calendar,
  Trash2, Edit2, ChevronRight, Loader2, Check
} from 'lucide-react'

// ─── Constants ───────────────────────────────────────────────────────────────
const STATUSES = [
  { value: 'all',      label: 'All',      color: '' },
  { value: 'lead',     label: 'Lead',     color: 'bg-blue-500/15 text-blue-400 border-blue-500/25' },
  { value: 'client',   label: 'Client',   color: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/25' },
  { value: 'prospect', label: 'Prospect', color: 'bg-amber-500/15 text-amber-400 border-amber-500/25' },
  { value: 'inactive', label: 'Inactive', color: 'bg-white/8 text-white/60 border-white/22' },
]

const NOTE_TYPES = [
  { value: 'note',    label: 'Note',    icon: StickyNote },
  { value: 'call',    label: 'Call',    icon: PhoneCall },
  { value: 'email',   label: 'Email',   icon: MessageSquare },
  { value: 'meeting', label: 'Meeting', icon: Calendar },
]

function statusBadge(status) {
  const s = STATUSES.find(x => x.value === status)
  if (!s || !s.color) return null
  return (
    <span className={`text-xs px-2 py-0.5 rounded-full border font-medium capitalize ${s.color}`}>
      {s.label}
    </span>
  )
}

// ─── Contact Form Modal ───────────────────────────────────────────────────────
function ContactModal({ contact, onClose, onSaved }) {
  const [form, setForm] = useState({
    firstName: contact?.firstName || '',
    lastName:  contact?.lastName  || '',
    email:     contact?.email     || '',
    phone:     contact?.phone     || '',
    company:   contact?.company   || '',
    status:    contact?.status    || 'lead',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError]   = useState('')

  function set(field, val) { setForm(f => ({ ...f, [field]: val })) }

  async function save() {
    if (!form.firstName.trim() || !form.lastName.trim()) {
      setError('First and last name are required.')
      return
    }
    setSaving(true)
    setError('')
    try {
      if (contact?.id) {
        await updateDoc(doc(db, 'contacts', contact.id), {
          ...form, updatedAt: serverTimestamp()
        })
      } else {
        await addDoc(collection(db, 'contacts'), {
          ...form, createdAt: serverTimestamp(), updatedAt: serverTimestamp()
        })
      }
      onSaved()
      onClose()
    } catch { setError('Failed to save. Check Firebase connection.') }
    finally { setSaving(false) }
  }

  const inputCls = 'input-dark w-full rounded-lg px-3 py-2 text-sm'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="rounded-2xl shadow-2xl w-full max-w-lg border border-amber-500/20"
           style={{ background: 'linear-gradient(135deg,#0a140a 0%,#050a05 100%)' }}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/22">
          <h2 className="font-semibold text-white">{contact ? 'Edit Contact' : 'Add Contact'}</h2>
          <button onClick={onClose} className="text-white/60 hover:text-white"><X size={20} /></button>
        </div>

        <div className="px-6 py-5 space-y-3">
          {error && <p className="text-sm text-red-400 bg-red-500/10 border border-red-500/25 rounded-lg px-3 py-2">{error}</p>}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-white/75 mb-1">First Name *</label>
              <input className={inputCls} value={form.firstName} onChange={e => set('firstName', e.target.value)} />
            </div>
            <div>
              <label className="block text-xs text-white/75 mb-1">Last Name *</label>
              <input className={inputCls} value={form.lastName} onChange={e => set('lastName', e.target.value)} />
            </div>
          </div>

          <div>
            <label className="block text-xs text-white/75 mb-1">Email</label>
            <input type="email" className={inputCls} value={form.email} onChange={e => set('email', e.target.value)} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-white/75 mb-1">Phone</label>
              <input className={inputCls} value={form.phone} onChange={e => set('phone', e.target.value)} />
            </div>
            <div>
              <label className="block text-xs text-white/75 mb-1">Company</label>
              <input className={inputCls} value={form.company} onChange={e => set('company', e.target.value)} />
            </div>
          </div>

          <div>
            <label className="block text-xs text-white/75 mb-1">Status</label>
            <select
              className={`${inputCls} cursor-pointer`}
              value={form.status}
              onChange={e => set('status', e.target.value)}
            >
              {STATUSES.filter(s => s.value !== 'all').map(s => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-white/22 flex justify-end gap-3">
          <button onClick={onClose} className="px-4 py-2 text-sm text-white/70 hover:text-white transition-colors">Cancel</button>
          <button
            onClick={save}
            disabled={saving}
            className="btn-green flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium"
          >
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
            {saving ? 'Saving...' : 'Save Contact'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Contact Detail Panel ─────────────────────────────────────────────────────
function ContactPanel({ contact, onClose, onEdit, onDelete }) {
  const [notes, setNotes]         = useState([])
  const [noteText, setNoteText]   = useState('')
  const [noteType, setNoteType]   = useState('note')
  const [addingNote, setAddingNote] = useState(false)
  const [loadingNotes, setLoadingNotes] = useState(true)

  useEffect(() => {
    if (!contact?.id) return
    setLoadingNotes(true)
    const q = query(collection(db, 'contacts', contact.id, 'notes'), orderBy('createdAt', 'desc'))
    const unsub = onSnapshot(q, snap => {
      setNotes(snap.docs.map(d => ({ id: d.id, ...d.data() })))
      setLoadingNotes(false)
    })
    return unsub
  }, [contact?.id])

  async function addNote() {
    if (!noteText.trim()) return
    setAddingNote(true)
    await addDoc(collection(db, 'contacts', contact.id, 'notes'), {
      content: noteText.trim(),
      type: noteType,
      createdAt: serverTimestamp(),
    })
    setNoteText('')
    setAddingNote(false)
  }

  async function deleteNote(noteId) {
    await deleteDoc(doc(db, 'contacts', contact.id, 'notes', noteId))
  }

  const NoteIcon = ({ type }) => {
    const t = NOTE_TYPES.find(n => n.value === type)
    const Icon = t?.icon || StickyNote
    return <Icon size={14} />
  }

  const noteTypeColor = type => ({
    note:    'text-amber-400',
    call:    'text-blue-400',
    email:   'text-purple-400',
    meeting: 'text-emerald-400',
  }[type] || 'text-white/60')

  return (
    <div className="flex flex-col h-full border-l border-white/15 bg-[#0f1f0f]">
      {/* Header */}
      <div className="flex items-start justify-between px-5 py-4 border-b border-white/15">
        <div>
          <h3 className="font-semibold text-white text-lg">
            {contact.firstName} {contact.lastName}
          </h3>
          {contact.company && <p className="text-sm text-white/65 mt-0.5">{contact.company}</p>}
          <div className="mt-2">{statusBadge(contact.status)}</div>
        </div>
        <div className="flex items-center gap-1">
          <button onClick={() => onEdit(contact)} className="p-1.5 rounded-lg hover:bg-white/8 text-white/60 hover:text-amber-400 transition-colors">
            <Edit2 size={16} />
          </button>
          <button onClick={() => onDelete(contact)} className="p-1.5 rounded-lg hover:bg-red-500/10 text-white/60 hover:text-red-400 transition-colors">
            <Trash2 size={16} />
          </button>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/8 text-white/60 hover:text-white transition-colors ml-1">
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Contact info */}
      <div className="px-5 py-3 border-b border-white/15 space-y-2">
        {contact.email && (
          <a href={`mailto:${contact.email}`} className="flex items-center gap-2 text-sm text-white/60 hover:text-amber-400 transition-colors">
            <Mail size={14} className="shrink-0" />
            {contact.email}
          </a>
        )}
        {contact.phone && (
          <a href={`tel:${contact.phone}`} className="flex items-center gap-2 text-sm text-white/60 hover:text-amber-400 transition-colors">
            <Phone size={14} className="shrink-0" />
            {contact.phone}
          </a>
        )}
      </div>

      {/* Add note */}
      <div className="px-5 py-3 border-b border-white/15">
        <div className="flex gap-2 mb-2">
          {NOTE_TYPES.map(t => {
            const Icon = t.icon
            return (
              <button
                key={t.value}
                onClick={() => setNoteType(t.value)}
                className={`flex items-center gap-1 text-xs px-2 py-1 rounded-lg border transition-all ${
                  noteType === t.value
                    ? 'bg-amber-500/15 border-amber-500/30 text-amber-400'
                    : 'border-white/22 text-white/55 hover:text-white/80'
                }`}
              >
                <Icon size={12} />
                {t.label}
              </button>
            )
          })}
        </div>
        <div className="flex gap-2">
          <textarea
            className="input-dark flex-1 rounded-lg px-3 py-2 text-sm resize-none"
            rows={2}
            placeholder="Add a note, call log, or meeting summary..."
            value={noteText}
            onChange={e => setNoteText(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && e.metaKey) addNote() }}
          />
          <button
            onClick={addNote}
            disabled={addingNote || !noteText.trim()}
            className="btn-green px-3 rounded-lg shrink-0 self-stretch"
          >
            {addingNote ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
          </button>
        </div>
      </div>

      {/* Notes list */}
      <div className="flex-1 overflow-y-auto px-5 py-3 space-y-2">
        {loadingNotes ? (
          <div className="flex justify-center py-6"><Loader2 size={20} className="animate-spin text-white/50" /></div>
        ) : notes.length === 0 ? (
          <p className="text-xs text-white/45 text-center py-6">No activity yet</p>
        ) : (
          notes.map(note => (
            <div key={note.id} className="group flex gap-2 p-3 rounded-lg bg-white/3 border border-white/6 hover:border-white/22 transition-all">
              <span className={`mt-0.5 shrink-0 ${noteTypeColor(note.type)}`}><NoteIcon type={note.type} /></span>
              <div className="flex-1 min-w-0">
                <p className="text-sm text-white/80 leading-relaxed">{note.content}</p>
                <p className="text-xs text-white/45 mt-1">
                  {note.createdAt?.toDate?.()?.toLocaleString() ?? ''}
                </p>
              </div>
              <button
                onClick={() => deleteNote(note.id)}
                className="opacity-0 group-hover:opacity-100 text-white/45 hover:text-red-400 transition-all shrink-0"
              >
                <X size={13} />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  )
}

// ─── Main CRM Page ────────────────────────────────────────────────────────────
export default function CRMPage() {
  const [contacts, setContacts]           = useState([])
  const [loading, setLoading]             = useState(true)
  const [search, setSearch]               = useState('')
  const [filter, setFilter]               = useState('all')
  const [selected, setSelected]           = useState(null)
  const [showModal, setShowModal]         = useState(false)
  const [editingContact, setEditingContact] = useState(null)

  function loadContacts() {
    setLoading(true)
    const q = query(collection(db, 'contacts'), orderBy('createdAt', 'desc'))
    return onSnapshot(q, snap => {
      setContacts(snap.docs.map(d => ({ id: d.id, ...d.data() })))
      setLoading(false)
    }, () => setLoading(false))
  }

  useEffect(() => {
    if (!isFirebaseConfigured) { setLoading(false); return }
    const unsub = loadContacts()
    return unsub
  }, [])

  async function deleteContact(contact) {
    if (!confirm(`Delete ${contact.firstName} ${contact.lastName}? This cannot be undone.`)) return
    await deleteDoc(doc(db, 'contacts', contact.id))
    if (selected?.id === contact.id) setSelected(null)
  }

  function openEdit(contact) {
    setEditingContact(contact)
    setShowModal(true)
  }

  function handleModalClose() {
    setShowModal(false)
    setEditingContact(null)
  }

  // When a contact is updated, refresh the selected panel data
  function onSaved() {
    // onSnapshot handles the list — update selected if needed
    setEditingContact(null)
  }

  const filtered = contacts.filter(c => {
    const matchesFilter = filter === 'all' || c.status === filter
    const name = `${c.firstName} ${c.lastName} ${c.company || ''} ${c.email || ''}`.toLowerCase()
    const matchesSearch = name.includes(search.toLowerCase())
    return matchesFilter && matchesSearch
  })

  if (!isFirebaseConfigured) return <NotConfigured feature="CRM" />

  return (
    <div className="flex h-full -m-4 md:-m-8 mt-0 md:mt-0" style={{ height: 'calc(100vh - 0px)' }}>
      {/* Left pane */}
      <div className={`flex flex-col ${selected ? 'hidden md:flex md:w-1/2 lg:w-3/5' : 'flex-1'}`}>
        {/* Header */}
        <div className="flex items-center justify-between px-4 md:px-8 pt-4 md:pt-8 pb-4 border-b border-white/15">
          <div>
            <h1 className="text-2xl font-bold text-white">CRM</h1>
            <p className="text-white/70 text-sm mt-0.5">{contacts.length} contacts</p>
          </div>
          <button
            onClick={() => { setEditingContact(null); setShowModal(true) }}
            className="btn-green flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium"
          >
            <Plus size={16} />
            Add Contact
          </button>
        </div>

        {/* Search + filter */}
        <div className="px-4 md:px-8 py-3 border-b border-white/15 space-y-3">
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/50" />
            <input
              className="input-dark w-full rounded-lg pl-9 pr-3 py-2 text-sm"
              placeholder="Search contacts..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          <div className="flex gap-1.5 flex-wrap">
            {STATUSES.map(s => (
              <button
                key={s.value}
                onClick={() => setFilter(s.value)}
                className={`text-xs px-3 py-1 rounded-lg border transition-all font-medium ${
                  filter === s.value
                    ? 'bg-amber-500/15 border-amber-500/30 text-amber-400'
                    : 'border-white/22 text-white/60 hover:text-white/85'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Contact list */}
        <div className="flex-1 overflow-y-auto px-4 md:px-8 py-4">
          {loading ? (
            <div className="flex justify-center py-16"><Loader2 size={28} className="animate-spin text-amber-400" /></div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-20">
              <Users size={40} className="text-white/15 mx-auto mb-3" />
              <p className="text-white/60 text-sm">
                {contacts.length === 0 ? 'No contacts yet. Add your first one.' : 'No contacts match your search.'}
              </p>
            </div>
          ) : (
            <div className="space-y-1.5">
              {filtered.map(c => (
                <button
                  key={c.id}
                  onClick={() => setSelected(c)}
                  className={`w-full text-left flex items-center gap-4 px-4 py-3 rounded-xl border transition-all ${
                    selected?.id === c.id
                      ? 'bg-amber-500/10 border-amber-500/25 glow-green'
                      : 'card-dark hover:border-white/15'
                  }`}
                >
                  {/* Avatar */}
                  <div className="w-10 h-10 rounded-full bg-amber-500/15 border border-amber-500/25 flex items-center justify-center shrink-0 text-amber-400 font-semibold text-sm">
                    {c.firstName?.[0]}{c.lastName?.[0]}
                  </div>
                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-white text-sm">
                      {c.firstName} {c.lastName}
                    </p>
                    <p className="text-xs text-white/60 truncate">
                      {c.company && <span>{c.company} · </span>}
                      {c.email}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {statusBadge(c.status)}
                    <ChevronRight size={14} className="text-white/40" />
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
          <ContactPanel
            contact={contacts.find(c => c.id === selected.id) || selected}
            onClose={() => setSelected(null)}
            onEdit={openEdit}
            onDelete={deleteContact}
          />
        </div>
      )}

      {/* Modal */}
      {showModal && (
        <ContactModal
          contact={editingContact}
          onClose={handleModalClose}
          onSaved={onSaved}
        />
      )}
    </div>
  )
}
