import { randomBytes, timingSafeEqual } from 'node:crypto'
import { Router } from 'express'
import { db } from '../db.js'
import { requireAuth } from '../auth.js'
import { isTelegramConfigured, sendTelegramMessage } from '../telegram.js'

const router = Router()
const pendingPairs = new Map()
const PAIRING_TTL_MS = 10 * 60 * 1000

router.use('/pairing', requireAuth)
router.use('/status', requireAuth)
router.use('/test', requireAuth)
router.use('/notify', requireAuth)

router.get('/status', (req, res) => {
  const user = db.findUserById(req.user.id)
  return res.json({ success: true, configured: isTelegramConfigured(), connected: Boolean(user?.telegramChatId) })
})

router.post('/pairing', (req, res) => {
  if (!isTelegramConfigured()) return res.status(503).json({ error: 'NotConfigured', message: 'Telegram bot is not configured on the server.' })
  const user = db.findUserById(req.user.id)
  if (!user) return res.status(404).json({ error: 'NotFound', message: 'Account not found.' })
  for (const [code, pending] of pendingPairs) if (pending.expiresAt <= Date.now()) pendingPairs.delete(code)
  for (const [code, pending] of pendingPairs) if (pending.userId === user.id) pendingPairs.delete(code)
  const code = randomBytes(5).toString('hex')
  pendingPairs.set(code, { userId: user.id, expiresAt: Date.now() + PAIRING_TTL_MS })
  return res.json({ success: true, code, expiresInSeconds: PAIRING_TTL_MS / 1000 })
})

router.post('/test', async (req, res) => {
  const user = db.findUserById(req.user.id)
  if (!user?.telegramChatId) return res.status(409).json({ error: 'NotConnected', message: 'Connect your Telegram account first.' })
  try {
    await sendTelegramMessage(user.telegramChatId, 'Willow Telegram notifications are connected and working.')
    return res.json({ success: true })
  } catch (err) {
    return res.status(502).json({ error: 'DeliveryFailed', message: err.message })
  }
})

router.post('/notify', async (req, res) => {
  const user = db.findUserById(req.user.id)
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : ''
  if (!text || text.length > 4096) return res.status(400).json({ error: 'ValidationError', message: 'A message of 1 to 4096 characters is required.' })
  if (!user?.telegramChatId) return res.status(409).json({ error: 'NotConnected', message: 'Connect your Telegram account first.' })
  try {
    await sendTelegramMessage(user.telegramChatId, text)
    return res.json({ success: true })
  } catch (err) {
    return res.status(502).json({ error: 'DeliveryFailed', message: err.message })
  }
})

router.post('/webhook', async (req, res) => {
  const expected = process.env.TELEGRAM_WEBHOOK_SECRET || ''
  const provided = req.get('X-Telegram-Bot-Api-Secret-Token') || ''
  const expectedBytes = Buffer.from(expected)
  const providedBytes = Buffer.from(provided)
  if (!expected || expectedBytes.length !== providedBytes.length || !timingSafeEqual(expectedBytes, providedBytes)) {
    return res.sendStatus(401)
  }
  const message = req.body?.message
  const chatId = message?.chat?.id
  const text = typeof message?.text === 'string' ? message.text.trim() : ''
  if (!chatId || !text) return res.sendStatus(200)

  try {
    const start = text.match(/^\/start(?:@\w+)?(?:\s+([a-f\d]{10}))?$/i)
    if (start?.[1]) {
      const pending = pendingPairs.get(start[1].toLowerCase())
      pendingPairs.delete(start[1].toLowerCase())
      if (pending && pending.expiresAt > Date.now()) {
        db.setTelegramChatId(pending.userId, chatId)
        await sendTelegramMessage(chatId, 'Your Willow account is now connected. You can receive notifications here.')
      } else {
        await sendTelegramMessage(chatId, 'That connection code is invalid or expired. Generate a new code in Willow settings.')
      }
    } else if (/^\/start(?:@\w+)?$/i.test(text) || /^\/help(?:@\w+)?$/i.test(text)) {
      await sendTelegramMessage(chatId, 'Connect me from Willow Settings → Notifications, then send the one-time code with /start. Use /help for this message.')
    } else {
      const user = db.findUserByTelegramChatId(chatId)
      if (user) await sendTelegramMessage(chatId, 'I can deliver Willow alerts. For account and study requests, open Willow and use its signed-in assistant.')
      else await sendTelegramMessage(chatId, 'Connect your Telegram account from Willow Settings to receive notifications.')
    }
  } catch (err) {
    console.error('Telegram webhook handling failed:', err.message)
  }
  return res.sendStatus(200)
})

export default router
