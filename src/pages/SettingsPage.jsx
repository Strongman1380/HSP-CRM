import { Settings } from 'lucide-react'

export default function SettingsPage() {
  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Settings</h1>
        <p className="text-white/70 mt-1">Configure your business platform.</p>
      </div>

      <div className="space-y-4 max-w-xl">
        <div className="card-dark rounded-xl p-6">
          <h2 className="font-semibold text-white mb-4">Environment Variables Needed</h2>
          <p className="text-sm text-white/75 mb-4">
            Add these to your Vercel project settings under <strong className="text-white/80">Environment Variables</strong>:
          </p>
          <div className="space-y-2 font-mono text-xs">
            {[
              ['VITE_FIREBASE_API_KEY', 'From Firebase console'],
              ['VITE_FIREBASE_AUTH_DOMAIN', 'your-project.firebaseapp.com'],
              ['VITE_FIREBASE_PROJECT_ID', 'your-project-id'],
              ['VITE_FIREBASE_STORAGE_BUCKET', 'your-project.appspot.com'],
              ['VITE_FIREBASE_MESSAGING_SENDER_ID', 'From Firebase console'],
              ['VITE_FIREBASE_APP_ID', 'From Firebase console'],
              ['ANTHROPIC_API_KEY', 'For AI survey builder'],
              ['RESEND_API_KEY', 'For email notifications + invoice sending'],
              ['NOTIFY_EMAIL', 'Your email address'],
              ['STRIPE_SECRET_KEY', 'From Stripe Dashboard → Developers → API keys'],
              ['PAYMENT_SUCCESS_URL', 'URL client sees after paying (e.g. your website)'],
              ['INVOICE_FROM_EMAIL', 'Verified Resend sender (e.g. invoices@yourdomain.com)'],
            ].map(([key, desc]) => (
              <div key={key} className="flex items-start gap-2 p-2 bg-white/4 border border-white/15 rounded-lg">
                <span className="text-amber-400 font-bold shrink-0">{key}</span>
                <span className="text-white/55"># {desc}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="card-dark rounded-xl p-6">
          <h2 className="font-semibold text-white mb-2">Firebase Setup</h2>
          <ol className="text-sm text-white/75 space-y-1 list-decimal list-inside">
            <li>Go to <strong className="text-white/80">console.firebase.google.com</strong></li>
            <li>Create a new project</li>
            <li>Add a Web app → copy the config values</li>
            <li>Enable <strong className="text-white/80">Firestore Database</strong> in Build menu</li>
            <li>Set Firestore rules to allow reads/writes while building</li>
            <li>Add all VITE_FIREBASE_* env vars to Vercel</li>
          </ol>
        </div>
      </div>
    </div>
  )
}
