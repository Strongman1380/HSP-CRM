import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import {
  collection, getDocs, addDoc, serverTimestamp, query, where
} from 'firebase/firestore'
import { db } from '../firebase'
import { Loader2, CheckCircle2 } from 'lucide-react'

function SurveyField({ question }) {
  const base = 'input-dark w-full rounded-lg px-3 py-2 text-sm'

  switch (question.type) {
    case 'textarea':
      return <textarea name={question.id} id={question.id} className={base} rows={3} required={question.required} />
    case 'radio':
      return (
        <div className="space-y-2">
          {question.options.map(opt => (
            <label key={opt} className="flex items-start gap-3 cursor-pointer p-2 rounded-lg hover:bg-white/5 transition-colors">
              <input type="radio" name={question.id} value={opt} required={question.required} className="mt-0.5 accent-amber-500" />
              <span className="text-sm text-white/70">{opt}</span>
            </label>
          ))}
        </div>
      )
    case 'checkbox':
      return (
        <div className="space-y-2">
          {question.options.map(opt => (
            <label key={opt} className="flex items-start gap-3 cursor-pointer p-2 rounded-lg hover:bg-white/5 transition-colors">
              <input type="checkbox" name={question.id} value={opt} className="mt-0.5 accent-amber-500" />
              <span className="text-sm text-white/70">{opt}</span>
            </label>
          ))}
        </div>
      )
    default:
      return (
        <input
          type={question.type === 'email' ? 'email' : question.type === 'number' ? 'number' : 'text'}
          name={question.id}
          id={question.id}
          className={base}
          required={question.required}
        />
      )
  }
}

export default function SurveyPublicPage() {
  const { surveyId } = useParams()
  const [survey, setSurvey] = useState(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState(false)
  const [errors, setErrors] = useState({})

  useEffect(() => {
    async function load() {
      try {
        const snap = await getDocs(query(collection(db, 'surveys'), where('id', '==', surveyId)))
        if (snap.empty) {
          setNotFound(true)
        } else {
          setSurvey({ docId: snap.docs[0].id, ...snap.docs[0].data() })
        }
      } catch {
        setNotFound(true)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [surveyId])

  async function handleSubmit(e) {
    e.preventDefault()
    const form = e.target
    const formData = new FormData(form)
    const data = {}
    const newErrors = {}

    survey.questions.forEach(q => {
      if (q.type === 'checkbox') {
        data[q.id] = formData.getAll(q.id)
        if (q.required && data[q.id].length === 0) newErrors[q.id] = 'Required'
      } else {
        data[q.id] = formData.get(q.id) || ''
        if (q.required && !data[q.id].trim()) newErrors[q.id] = 'Required'
      }
    })

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors)
      return
    }
    setErrors({})
    setSubmitting(true)

    try {
      await addDoc(collection(db, 'responses'), {
        surveyId: survey.id || survey.docId,
        surveyTitle: survey.title,
        submittedAt: serverTimestamp(),
        data,
      })

      fetch('/api/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          surveyId: survey.id || survey.docId,
          surveyTitle: survey.title,
          submittedAt: new Date().toISOString(),
          response: data,
        }),
      }).catch(() => {})

      setDone(true)
    } catch (err) {
      alert('Submission failed. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0a0f0a]">
        <Loader2 size={32} className="animate-spin text-amber-400" />
      </div>
    )
  }

  if (notFound || !survey) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0a0f0a]">
        <div className="text-center">
          <p className="text-4xl font-bold text-white/15 mb-2">404</p>
          <p className="text-white/65">This survey wasn't found or is no longer active.</p>
        </div>
      </div>
    )
  }

  if (done) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0a0f0a] p-4">
        <div className="card-dark rounded-2xl p-10 max-w-md w-full text-center">
          <div className="w-16 h-16 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto mb-5 glow-green">
            <CheckCircle2 size={36} className="text-emerald-400" />
          </div>
          <h1 className="text-2xl font-bold text-white mb-2">Thank You!</h1>
          <p className="font-semibold text-white/70 mb-1">"{survey.title}" — completed</p>
          <p className="text-sm text-white/60">Your response has been recorded. We appreciate you taking the time to share your feedback.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#0a0f0a] py-10 px-4">
      <div className="max-w-2xl mx-auto">
        <div className="card-dark rounded-2xl overflow-hidden">
          <div className="px-8 py-6 border-b border-amber-500/15"
            style={{ background: 'linear-gradient(135deg, #0a140a 0%, #050a05 100%)' }}>
            <h1 className="text-2xl font-bold text-white">{survey.title}</h1>
            {survey.description && (
              <p className="text-amber-400/60 mt-2 text-sm">{survey.description}</p>
            )}
          </div>

          <form onSubmit={handleSubmit} className="px-8 py-6 space-y-6">
            {survey.questions.map((q, i) => (
              <div key={q.id}>
                <label htmlFor={q.id} className="block text-sm font-medium text-white/80 mb-2">
                  {i + 1}. {q.label}
                  {q.required && <span className="text-red-400 ml-1">*</span>}
                </label>
                <SurveyField question={q} />
                {errors[q.id] && (
                  <p className="text-xs text-red-400 mt-1">{errors[q.id]}</p>
                )}
              </div>
            ))}

            <button
              type="submit"
              disabled={submitting}
              className="btn-green w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold"
            >
              {submitting ? <Loader2 size={18} className="animate-spin" /> : null}
              {submitting ? 'Submitting...' : 'Submit Response'}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
