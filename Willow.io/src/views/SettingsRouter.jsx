import React from 'react'
import { useLocation } from 'wouter'
import SettingsShell        from './Settings/SettingsShell'
import ProfileSection       from './Settings/ProfileSection'
import StudyTrackerSection  from './Settings/StudyTrackerSection'
import DocumentsSection     from './Settings/DocumentsSection'
import ContactSupportSection from './Settings/ContactSupportSection'
import TelegramSection from './Settings/TelegramSection'
import NotionSection from './Settings/NotionSection'

export default function SettingsRouter() {
  const [location] = useLocation()

  function renderSection() {
    if (location.startsWith('/settings/tracker'))   return <StudyTrackerSection />
    if (location.startsWith('/settings/telegram'))  return <TelegramSection />
    if (location.startsWith('/settings/documents')) return <DocumentsSection />
    if (location.startsWith('/settings/notion')) return <NotionSection />
    if (location.startsWith('/settings/support'))   return <ContactSupportSection />
    // /settings or /settings/profile → Profile
    return <ProfileSection />
  }

  return (
    <SettingsShell>
      {renderSection()}
    </SettingsShell>
  )
}
