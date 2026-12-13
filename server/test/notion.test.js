import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { decrypt, encrypt, toBlocks } from '../src/notion.js'

const originalKey = process.env.NOTION_ENCRYPTION_KEY

before(() => {
  process.env.NOTION_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'
})

after(() => {
  if (originalKey === undefined) delete process.env.NOTION_ENCRYPTION_KEY
  else process.env.NOTION_ENCRYPTION_KEY = originalKey
})

describe('Notion integration helpers', () => {
  test('encrypts and decrypts a token without storing it in plaintext', () => {
    const token = 'secret_test_token_value'
    const encrypted = encrypt(token)
    assert.notEqual(encrypted, token)
    assert.equal(encrypted.split('.').length, 3)
    assert.equal(decrypt(encrypted), token)
  })

  test('rejects tampered encrypted token payloads', () => {
    const encrypted = encrypt('secret_test_token_value')
    const [iv, tag, ciphertext] = encrypted.split('.')
    const changedCiphertext = `${ciphertext.slice(0, -2)}AA`
    assert.throws(() => decrypt([iv, tag, changedCiphertext].join('.')), /could not be verified/)
  })

  test('converts blank-line-separated paragraphs to blocks capped at 2000 chars and 100 blocks', () => {
    const blocks = toBlocks(`First paragraph\n\n${'x'.repeat(4001)}`)
    assert.equal(blocks.length, 4)
    assert.deepEqual(blocks.map(block => block.paragraph.rich_text[0].text.content.length), [15, 2000, 2000, 1])

    const capped = toBlocks(Array.from({ length: 102 }, () => 'paragraph').join('\n\n'))
    assert.equal(capped.length, 100)
    assert.ok(capped.every(block => block.type === 'paragraph'))

    const unicodeBlocks = toBlocks('😀'.repeat(2001))
    assert.equal(Array.from(unicodeBlocks[0].paragraph.rich_text[0].text.content).length, 2000)
    assert.equal(unicodeBlocks[1].paragraph.rich_text[0].text.content, '😀')
  })
})
