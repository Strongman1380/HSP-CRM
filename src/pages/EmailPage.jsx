import { Mail, Plus } from 'lucide-react'

export default function EmailPage() {
  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Email</h1>
          <p className="text-white/50 mt-1">Send individual and marketing emails to clients.</p>
        </div>
        <button
          disabled
          className="flex items-center gap-2 bg-white/8 text-white/30 px-4 py-2 rounded-lg text-sm font-medium cursor-not-allowed border border-white/10"
        >
          <Plus size={16} />
          New Campaign
        </button>
      </div>
      <div className="card-dark rounded-xl p-16 text-center">
        <Mail size={48} className="text-white/15 mx-auto mb-4" />
        <h2 className="font-semibold text-white/45 mb-1">Email Marketing Coming Soon</h2>
        <p className="text-sm text-white/35 max-w-sm mx-auto">
          Send individual emails, create marketing campaigns, and manage your subscriber lists.
          Integrated with your CRM contacts.
        </p>
      </div>
    </div>
  )
}
