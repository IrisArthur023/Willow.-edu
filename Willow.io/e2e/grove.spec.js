import { test, expect } from '@playwright/test'

async function auth(page) {
  await page.route('**/auth/me', route => route.fulfill({ status: 401, json: { message: 'Guest' } }))
  await page.route('**/auth/guest', route => route.fulfill({ json: { token: 'test-session', user: { id: 'student-e2e', displayName: 'Ari' } } }))
  await page.route('**/auth/login', route => route.fulfill({ json: { token: 'test-session', user: { id: 'student-e2e', displayName: 'Ari' } } }))
  await page.route('**/api/study/**', route => route.fulfill({ json: { events: [], tasks: [], connected: false, colors: {} } }))
}
async function guestSession(page) {
  await auth(page)
  await page.goto('/')
  await page.getByRole('button', { name: /continue as guest/i }).click()
}

test('sign in screen validates and accepts backend session', async ({ page }) => {
  await auth(page)
  await page.goto('/')
  await expect(page.getByLabel('Email')).toBeVisible()
  await page.getByLabel('Email').fill('ari@example.edu')
  await page.getByLabel('Password').fill('correct-horse-battery')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('heading', { name: /make space/i })).toBeVisible()
})

test('calendar connection happy path uses backend URL', async ({ page }) => {
  await guestSession(page)
  await page.route('**/api/study/calendar/connect', route => route.fulfill({ json: { authorizationUrl: 'https://accounts.google.com/o/oauth2/v2/auth?state=test' } }))
  await page.goto('/calendar')
  await page.getByRole('button', { name: /connect google calendar/i }).click()
  await expect(page.getByText(/read-only/i)).toBeVisible()
  await page.getByRole('button', { name: /continue to google/i }).click()
  await expect(page).toHaveURL(/accounts\.google\.com/)
})

test('cancelled consent returns with a calm message', async ({ page }) => {
  await guestSession(page)
  await page.goto('/calendar?calendar=error')
  await expect(page.getByText(/connection wasn’t completed/i)).toBeVisible()
  await expect(page).not.toHaveURL(/calendar=/)
})

test('callback error is friendly and cleans callback query', async ({ page }) => {
  await guestSession(page)
  await page.goto('/calendar?calendar=error')
  await expect(page.getByText(/planner is ready/i).or(page.getByText(/connection wasn’t completed/i))).toBeVisible()
  await expect(page).not.toHaveURL(/calendar=/)
})

test('disconnect asks before removing calendar connection', async ({ page }) => {
  await guestSession(page)
  await page.route('**/api/study/calendar', route => route.fulfill({ json: { calendar: { connected: true, lastSyncedAt: '2026-11-30T10:00:00Z' } } }))
  page.on('dialog', dialog => dialog.accept())
  await page.goto('/calendar?calendar=connected')
  await page.getByRole('button', { name: /sign out of google calendar/i }).click()
  await expect(page.getByRole('button', { name: /connect google calendar/i })).toBeVisible()
})

test('adds a task from the calendar side pane', async ({ page }) => {
  await guestSession(page)
  await page.route('**/api/study/tasks', route => route.request().method() === 'POST'
    ? route.fulfill({ json: { task: { id: 'task-e2e', title: 'Review biology notes', dueAt: new Date().toISOString(), status: 'not_started' } } })
    : route.fulfill({ json: { tasks: [] } }))
  await page.goto('/calendar')
  await page.getByRole('button', { name: /add event/i }).click()
  await page.getByRole('button', { name: /^task$/i }).click()
  await page.getByLabel(/title/i).fill('Review biology notes')
  await page.getByRole('button', { name: /create task/i }).click()
  await expect(page.getByText('Review biology notes')).toBeVisible()
})
