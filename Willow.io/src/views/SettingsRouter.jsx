import React from 'react'
import { useLocation, Redirect } from 'wouter'
import SettingsShell               from './Settings/SettingsShell'
import ProfileSection              from './Settings/ProfileSection'
import WhatsAppNotificationSection from './Settings/WhatsAppNotificationSection'
import VoiceSection                from './Settings/VoiceSection'
import AISection                   from './Settings/AISection'
import BillingSection              from './Settings/BillingSection'
import PrivacySection              from './Settings/PrivacySection'
import SeasonalPhotosSection from '../features/calendar/SeasonalPhotosSection'

export default function SettingsRouter() {
  const [location] = useLocation()

  function renderSection() {
    if (location.startsWith('/settings/time') ||
        location.startsWith('/settings/spending') ||
        location.startsWith('/settings/summary')) {
      return <Redirect to="/settings/profile" replace />
    }
    if (location.startsWith('/settings/notifications') ||
        location.startsWith('/settings/whatsapp')) {
      return <WhatsAppNotificationSection />
    }
    if (location.startsWith('/settings/voice'))    return <VoiceSection />
    if (location.startsWith('/settings/ai'))       return <AISection />
    if (location.startsWith('/settings/billing'))  return <BillingSection />
    if (location.startsWith('/settings/privacy'))  return <PrivacySection />
    if (location.startsWith('/settings/photos')) return <SeasonalPhotosSection />
    // /settings or /settings/profile → Profile
    return <ProfileSection />
  }

  return (
    <SettingsShell>
      {renderSection()}
    </SettingsShell>
  )
}
