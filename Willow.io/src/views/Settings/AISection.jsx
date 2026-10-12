import React from 'react'
import { Cpu } from 'lucide-react'

export default function AISection() {
  return (
    <section className="settings-section-panel">
      <header className="section-panel-header">
        <h2>AI access</h2>
        <p className="section-panel-sub">
          Willow uses shared AI capacity by default. You can optionally supply your own API key for higher limits.
        </p>
      </header>

      <div className="settings-block">
        <h3>Your own API key <span className="badge-optional">optional</span></h3>
        <p className="section-note">
          When set, Willow sends your study breakdowns through your own Gemini or OpenAI account.
          Your key is stored encrypted, never logged, and is only ever sent to the model provider directly.
        </p>
        <div className="form-group">
          <label htmlFor="ai-key" className="form-label">API key</label>
          <input
            id="ai-key"
            type="password"
            className="form-input"
            placeholder="sk-… or AI…"
            autoComplete="off"
          />
        </div>
        <div className="form-group">
          <label htmlFor="ai-provider" className="form-label">Provider</label>
          <select id="ai-provider" className="form-select">
            <option value="gemini">Google Gemini</option>
            <option value="openai">OpenAI</option>
          </select>
        </div>
        <p className="field-hint">
          <Cpu size={12} style={{ display: 'inline', marginRight: 4 }} />
          Leave blank to use Willow's shared capacity — no key required to get started.
        </p>
      </div>
    </section>
  )
}
