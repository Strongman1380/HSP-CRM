import { useEffect, useState } from 'react'
import {
  collection, getDocs, addDoc, updateDoc, deleteDoc,
  doc, serverTimestamp, query, orderBy
} from 'firebase/firestore'
import { db, isFirebaseConfigured } from '../firebase'
import NotConfigured from '../components/NotConfigured'
import {
  Plus, Wand2, Link2, ToggleLeft, ToggleRight, Trash2,
  Copy, Check, Loader2, ChevronDown, ChevronUp, X, ClipboardList
} from 'lucide-react'

// ─── AI Survey Builder Modal ───────────────────────────────────────────────
function AIBuilderModal({ onClose, onSaved }) {
  const [description, setDescription] = useState('')
  const [loading, setLoading] = useState(false)
  const [preview, setPreview] = useState(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function generate() {
    if (!description.trim()) return
    setLoading(true)
    setError('')
    setPreview(null)
    try {
      const res = await fetch('/api/ai-survey', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description }),
      })
      const data = await res.json()
      if (data.error) throw new Error(data.error)
      setPreview(data.survey)
    } catch (e) {
      setError(e.message || 'Generation failed. Check that ANTHROPIC_API_KEY is set in Vercel.')
    } finally {
      setLoading(false)
    }
  }

  async function save() {
    if (!preview) return
    setSaving(true)
    try {
      const id = preview.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        + '-' + Date.now()
      await addDoc(collection(db, 'surveys'), {
        ...preview,
        id,
        active: true,
        createdAt: serverTimestamp(),
      })
      onSaved()
      onClose()
    } catch (e) {
      setError('Failed to save. Check Firebase connection.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col border border-amber-500/20 glow-green"
        style={{ background: 'linear-gradient(135deg, #0a140a 0%, #050a05 100%)' }}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/22">
          <div className="flex items-center gap-2">
            <Wand2 size={20} className="text-amber-400" />
            <h2 className="font-semibold text-white">AI Survey Builder</h2>
          </div>
          <button onClick={onClose} className="text-white/60 hover:text-white transition-colors">
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          <div>
            <label className="block text-sm font-medium text-white/70 mb-2">
              Describe the survey you need
            </label>
            <textarea
              className="input-dark w-full rounded-lg px-3 py-2 text-sm resize-none"
              rows={4}
              placeholder="Example: I need a survey for parents interested in signing their kids up for a youth powerlifting program. Ask about experience, scheduling, payment, and any concerns."
              value={description}
              onChange={e => setDescription(e.target.value)}
            />
          </div>

          {error && (
            <p className="text-sm text-red-400 bg-red-500/10 border border-red-500/25 rounded-lg px-3 py-2">{error}</p>
          )}

          {preview && (
            <div className="border border-white/22 rounded-xl p-4 bg-white/4 space-y-3">
              <div>
                <h3 className="font-semibold text-white">{preview.title}</h3>
                <p className="text-sm text-white/75">{preview.description}</p>
              </div>
              <p className="text-xs font-medium text-amber-400/70 uppercase tracking-wide">
                {preview.questions.length} Questions
              </p>
              <div className="space-y-2">
                {preview.questions.map((q, i) => (
                  <div key={q.id} className="rounded-lg border border-white/15 px-3 py-2 bg-white/4">
                    <p className="text-sm font-medium text-white/90">
                      {i + 1}. {q.label}
                      {q.required && <span className="text-red-400 ml-1">*</span>}
                    </p>
                    <p className="text-xs text-white/60 capitalize mt-0.5">{q.type}</p>
                    {q.options && (
                      <ul className="mt-1 space-y-0.5">
                        {q.options.map(opt => (
                          <li key={opt} className="text-xs text-white/70">· {opt}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-white/22 flex items-center justify-between gap-3">
          <button
            onClick={generate}
            disabled={loading || !description.trim()}
            className="btn-green flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium"
          >
            {loading ? <Loader2 size={16} className="animate-spin" /> : <Wand2 size={16} />}
            {loading ? 'Generating...' : preview ? 'Regenerate' : 'Generate Survey'}
          </button>

          {preview && (
            <button
              onClick={save}
              disabled={saving}
              className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white px-4 py-2 rounded-lg text-sm font-medium transition-all glow-green"
            >
              {saving ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
              {saving ? 'Saving...' : 'Save Survey'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

// ─── Survey Card ────────────────────────────────────────────────────────────
function SurveyCard({ survey, docId, onToggle, onDelete }) {
  const [copied, setCopied] = useState(false)
  const [expanded, setExpanded] = useState(false)

  const shareUrl = `${window.location.origin}/s/${survey.id || docId}`

  async function copyLink() {
    await navigator.clipboard.writeText(shareUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="card-dark rounded-xl p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-white truncate">{survey.title}</h3>
          <p className="text-sm text-white/75 mt-0.5 line-clamp-2">{survey.description}</p>
          <p className="text-xs text-white/55 mt-1">{survey.questions?.length ?? 0} questions</p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => onToggle(docId, !survey.active)}
            className="p-1.5 rounded-lg hover:bg-white/8 transition-colors"
            title={survey.active ? 'Deactivate' : 'Activate'}
          >
            {survey.active
              ? <ToggleRight size={22} className="text-emerald-400" />
              : <ToggleLeft size={22} className="text-white/50" />}
          </button>
          <button
            onClick={() => onDelete(docId, survey.title)}
            className="p-1.5 rounded-lg hover:bg-red-500/10 text-white/50 hover:text-red-400 transition-colors"
          >
            <Trash2 size={17} />
          </button>
        </div>
      </div>

      {/* Share link row */}
      <div className="mt-4 flex items-center gap-2">
        <div className="flex-1 flex items-center gap-2 bg-white/5 border border-white/22 rounded-lg px-3 py-1.5 min-w-0">
          <Link2 size={14} className="text-white/55 shrink-0" />
          <span className="text-xs text-white/65 truncate font-mono">{shareUrl}</span>
        </div>
        <button
          onClick={copyLink}
          className="btn-green flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg shrink-0"
        >
          {copied ? <Check size={13} /> : <Copy size={13} />}
          {copied ? 'Copied!' : 'Copy Link'}
        </button>
      </div>

      {/* Expand questions */}
      <button
        onClick={() => setExpanded(e => !e)}
        className="mt-3 flex items-center gap-1 text-xs text-white/55 hover:text-white/80 transition-colors"
      >
        {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        {expanded ? 'Hide questions' : 'Preview questions'}
      </button>

      {expanded && survey.questions && (
        <ol className="mt-3 space-y-1 list-decimal list-inside">
          {survey.questions.map(q => (
            <li key={q.id} className="text-xs text-white/75">{q.label}</li>
          ))}
        </ol>
      )}
    </div>
  )
}

// ─── Main Page ───────────────────────────────────────────────────────────────
export default function SurveysPage() {
  const [surveys, setSurveys] = useState([])
  const [loading, setLoading] = useState(false)
  const [showBuilder, setShowBuilder] = useState(false)

  async function loadSurveys() {
    setLoading(true)
    try {
      const snap = await getDocs(query(collection(db, 'surveys'), orderBy('createdAt', 'desc')))
      setSurveys(snap.docs.map(d => ({ docId: d.id, ...d.data() })))
    } catch {
      // Firestore unavailable
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { if (isFirebaseConfigured) { loadSurveys() } }, [])

  async function toggleSurvey(docId, active) {
    await updateDoc(doc(db, 'surveys', docId), { active })
    setSurveys(s => s.map(x => x.docId === docId ? { ...x, active } : x))
  }

  async function deleteSurvey(docId, title) {
    if (!confirm(`Delete "${title}"? This cannot be undone.`)) return
    await deleteDoc(doc(db, 'surveys', docId))
    setSurveys(s => s.filter(x => x.docId !== docId))
  }

  if (!isFirebaseConfigured) return <NotConfigured feature="Surveys" />

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Surveys</h1>
          <p className="text-white/70 mt-1">Create, share, and track your surveys.</p>
        </div>
        <button
          onClick={() => setShowBuilder(true)}
          className="btn-green flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium"
        >
          <Wand2 size={16} />
          Create with AI
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 size={28} className="animate-spin text-amber-400" />
        </div>
      ) : surveys.length === 0 ? (
        <div className="text-center py-20 card-dark rounded-xl">
          <ClipboardList size={40} className="text-white/40 mx-auto mb-4" />
          <p className="font-medium text-white/70">No surveys yet</p>
          <p className="text-sm text-white/55 mt-1 mb-6">Use the AI builder to create your first survey in seconds.</p>
          <button
            onClick={() => setShowBuilder(true)}
            className="btn-green inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium"
          >
            <Wand2 size={16} />
            Create with AI
          </button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {surveys.map(s => (
            <SurveyCard
              key={s.docId}
              survey={s}
              docId={s.docId}
              onToggle={toggleSurvey}
              onDelete={deleteSurvey}
            />
          ))}
        </div>
      )}

      {showBuilder && (
        <AIBuilderModal
          onClose={() => setShowBuilder(false)}
          onSaved={loadSurveys}
        />
      )}
    </div>
  )
}
