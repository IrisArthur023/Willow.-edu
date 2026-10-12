import React from 'react'
import { CreditCard } from 'lucide-react'

export default function BillingSection() {
  return (
    <section className="settings-section-panel">
      <header className="section-panel-header">
        <h2>Plan & billing</h2>
        <p className="section-panel-sub">Manage your subscription and payment details.</p>
      </header>

      <div className="settings-block">
        <div className="plan-card">
          <div className="plan-card-icon">
            <CreditCard size={20} />
          </div>
          <div>
            <div className="plan-card-name">Free plan</div>
            <p className="plan-card-sub">
              You are on the free tier. Unlimited Focus sessions, Research breakdowns, Notes, Study Pods and time tracking are included.
            </p>
          </div>
        </div>
        <p className="field-hint">Paid plans with expanded AI capacity and team features are coming soon.</p>
      </div>
    </section>
  )
}
