import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

const API_BASE = 'https://api.notion.com/v1'
const NOTION_VERSION = '2022-06-28'
let requestQueue = Promise.resolve()
let nextRequestAt = 0

function encryptionKey() {
  const encoded = process.env.NOTION_ENCRYPTION_KEY || ''
  if (!/^[\da-f]{64}$/i.test(encoded)) {
    throw new Error('NOTION_ENCRYPTION_KEY must be a 32-byte key encoded as 64 hexadecimal characters.')
  }
  return Buffer.from(encoded, 'hex')
}

export function assertNotionEncryptionKey() {
  encryptionKey()
}

export function encrypt(text) {
  if (typeof text !== 'string' || !text) throw new Error('A non-empty token is required.')
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv)
  const ciphertext = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()])
  return [iv, cipher.getAuthTag(), ciphertext].map(part => part.toString('base64')).join('.')
}

export function decrypt(payload) {
  if (typeof payload !== 'string') throw new Error('The encrypted token is invalid.')
  const [ivText, tagText, ciphertextText, extra] = payload.split('.')
  if (!ivText || !tagText || ciphertextText == null || extra != null) throw new Error('The encrypted token is invalid.')
  try {
    const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(ivText, 'base64'))
    decipher.setAuthTag(Buffer.from(tagText, 'base64'))
    return Buffer.concat([
      decipher.update(Buffer.from(ciphertextText, 'base64')),
      decipher.final(),
    ]).toString('utf8')
  } catch {
    throw new Error('The encrypted token could not be verified.')
  }
}

async function waitForRequestSlot() {
  const run = requestQueue.then(async () => {
    const delay = Math.max(0, nextRequestAt - Date.now())
    if (delay) await new Promise(resolve => setTimeout(resolve, delay))
    nextRequestAt = Date.now() + 350
  })
  requestQueue = run.catch(() => {})
  await run
}

export async function notion(token, path, { method = 'GET', body } = {}) {
  await waitForRequestSlot()
  const response = await fetch(`${API_BASE}${path.startsWith('/') ? path : `/${path}`}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Notion-Version': NOTION_VERSION,
      'Content-Type': 'application/json',
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(data.message || data.error || `Notion request failed (${response.status}).`)
    error.status = response.status
    throw error
  }
  return data
}

export function toBlocks(text) {
  const paragraphs = String(text || '').split(/\n\s*\n/).map(value => value.trim()).filter(Boolean)
  const blocks = []
  for (const paragraph of paragraphs) {
    const characters = Array.from(paragraph)
    for (let offset = 0; offset < characters.length && blocks.length < 100; offset += 2000) {
      const content = characters.slice(offset, offset + 2000).join('')
      blocks.push({
        object: 'block',
        type: 'paragraph',
        paragraph: { rich_text: [{ type: 'text', text: { content } }] },
      })
    }
    if (blocks.length >= 100) break
  }
  return blocks
}
