import { Client, collectPaginatedAPI } from '@notionhq/client'
import { getNotionApiVersion } from './notionOAuth.js'

const UUID_32_REGEX = /([0-9a-f]{32}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i

export function normalizeNotionId(raw) {
  if (!raw || typeof raw !== 'string') return null
  const match = raw.trim().match(UUID_32_REGEX)
  if (!match) return null
  const hex = match[1].replace(/-/g, '').toLowerCase()
  if (hex.length !== 32) return null
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export function extractNotionIdFromUri(uriOrId) {
  if (!uriOrId || typeof uriOrId !== 'string') return null
  const trimmed = uriOrId.trim()
  try {
    const parsed = new URL(trimmed)
    const pathMatches = parsed.pathname.match(/[0-9a-f]{32}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi)
    if (pathMatches?.length) {
      return normalizeNotionId(pathMatches[pathMatches.length - 1])
    }
    for (const val of parsed.searchParams.values()) {
      const id = normalizeNotionId(val)
      if (id) return id
    }
  } catch {
    // Not a URL; fall through to raw ID parsing
  }
  return normalizeNotionId(trimmed)
}

export function createNotionClient(accessToken, { fetchFn } = {}) {
  return new Client({
    auth: accessToken,
    notionVersion: getNotionApiVersion(),
    ...(fetchFn ? { fetch: fetchFn } : {}),
  })
}

export function richTextToPlain(richText = []) {
  if (!Array.isArray(richText)) return ''
  return richText.map((item) => item?.plain_text || item?.text?.content || '').join('')
}

function getMeetingNotePayload(block) {
  if (!block) return null
  if (block.type === 'meeting_notes') return block.meeting_notes || null
  if (block.type === 'transcription') return block.transcription || null
  return null
}

function resolveCommentTargetId(block) {
  if (!block) return null
  if (block.parent?.type === 'page_id' && block.parent.page_id) {
    return block.parent.page_id
  }
  return block.id
}

export function formatMeetingNoteBlock(block, pageMeta = null) {
  const payload = getMeetingNotePayload(block) || {}
  const titleFromBlock = richTextToPlain(payload.title)
  const title = titleFromBlock || pageMeta?.title || 'Untitled meeting note'
  const parentPageId = block.parent?.type === 'page_id' ? block.parent.page_id : null
  const commentTargetId = resolveCommentTargetId(block)
  const canonicalIdForUrl = (parentPageId || block.id || '').replace(/-/g, '')

  return {
    id: block.id,
    object: block.object,
    type: block.type,
    parentPageId,
    parentBlockId: block.parent?.type === 'block_id' ? block.parent.block_id : null,
    commentTargetId,
    isFullPage: Boolean(payload.is_full_page),
    title,
    status: payload.status || 'unknown',
    children: {
      summaryBlockId: payload.children?.summary_block_id || null,
      notesBlockId: payload.children?.notes_block_id || null,
      transcriptBlockId: payload.children?.transcript_block_id || null,
    },
    calendarEvent: payload.calendar_event || null,
    recording: payload.recording || null,
    createdTime: block.created_time || null,
    lastEditedTime: block.last_edited_time || null,
    notionUrl: pageMeta?.url || (canonicalIdForUrl ? `https://www.notion.so/${canonicalIdForUrl}` : null),
  }
}

function extractBlockText(block) {
  if (!block || typeof block !== 'object') return ''
  const data = block[block.type]
  if (!data) return ''
  if (Array.isArray(data.rich_text)) return richTextToPlain(data.rich_text)
  if (Array.isArray(data.title)) return richTextToPlain(data.title)
  if (Array.isArray(data.caption)) return richTextToPlain(data.caption)
  if (typeof data.expression === 'string') return data.expression
  return ''
}

async function readBlockTreeLines(notion, rootBlockId, { maxDepth = 2, maxNestedBlocks = 40 } = {}) {
  if (!rootBlockId) return []
  const lines = []
  let nestedCalls = 0

  async function walk(blockId, depth) {
    const blocks = await collectPaginatedAPI(notion.blocks.children.list, {
      block_id: blockId,
      page_size: 100,
    })

    for (const block of blocks) {
      if (block.in_trash) continue
      const text = extractBlockText(block)
      if (text || block.type === 'divider') {
        lines.push({
          id: block.id,
          type: block.type,
          text,
          checked: typeof block[block.type]?.checked === 'boolean' ? block[block.type].checked : null,
          depth,
        })
      }
      if (block.has_children && depth < maxDepth && nestedCalls < maxNestedBlocks) {
        nestedCalls += 1
        await walk(block.id, depth + 1)
      }
    }
  }

  await walk(rootBlockId, 0)
  return lines
}

function extractPageTitle(page) {
  const props = page?.properties || {}
  for (const prop of Object.values(props)) {
    if (prop?.type === 'title' && Array.isArray(prop.title)) {
      const text = richTextToPlain(prop.title)
      if (text) return text
    }
  }
  return ''
}

export async function listMeetingNotes(accessToken, { limit = 50, before = '', fetchFn } = {}) {
  const notion = createNotionClient(accessToken, { fetchFn })
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 50))
  const args = {
    sort: [{ property: 'last_edited_time', direction: 'descending' }],
    limit: safeLimit,
  }

  if (before) {
    args.filter = {
      operator: 'and',
      filters: [
        {
          property: 'last_edited_time',
          filter: {
            operator: 'date_is_before',
            value: {
              type: 'exact',
              value: before,
            },
          },
        },
      ],
    }
  }

  const response = await notion.blocks.meetingNotes.query(args)
  const results = (response.results || []).map((block) => formatMeetingNoteBlock(block))
  const lastEdited = results.length ? results[results.length - 1].lastEditedTime : null

  return {
    results,
    hasMore: Boolean(response.has_more),
    nextBefore: response.has_more ? lastEdited : null,
  }
}

export async function importMeetingNoteByUri(accessToken, uriOrId, { fetchFn } = {}) {
  const targetId = extractNotionIdFromUri(uriOrId)
  if (!targetId) {
    const err = new Error('Enter a valid Notion meeting note URL or 32-character ID.')
    err.status = 400
    throw err
  }

  const notion = createNotionClient(accessToken, { fetchFn })

  // Try block directly first (in case URL points to a meeting_notes block or block fragment)
  try {
    const block = await notion.blocks.retrieve({ block_id: targetId })
    if (block && (block.type === 'meeting_notes' || block.type === 'transcription')) {
      return formatMeetingNoteBlock(block)
    }
  } catch (err) {
    if (err.status && ![400, 404].includes(err.status)) throw err
  }

  // Try page + scan children for a meeting_notes block
  const page = await notion.pages.retrieve({ page_id: targetId })
  const pageMeta = { title: extractPageTitle(page), url: page?.url || null }
  const children = await collectPaginatedAPI(notion.blocks.children.list, {
    block_id: targetId,
    page_size: 100,
  })

  const meetingBlock = children.find((b) => b.type === 'meeting_notes' || b.type === 'transcription')
  if (!meetingBlock) {
    const err = new Error('That Notion page does not contain an AI meeting notes block, or it has not been shared with this integration.')
    err.status = 404
    throw err
  }

  return formatMeetingNoteBlock(meetingBlock, pageMeta)
}

export async function getMeetingNoteDetails(accessToken, blockId, { fetchFn } = {}) {
  const normalizedId = normalizeNotionId(blockId)
  if (!normalizedId) {
    const err = new Error('A valid Notion meeting note block ID is required.')
    err.status = 400
    throw err
  }

  const notion = createNotionClient(accessToken, { fetchFn })
  const block = await notion.blocks.retrieve({ block_id: normalizedId })
  const payload = getMeetingNotePayload(block)
  if (!payload) {
    const err = new Error('The requested Notion block is not a meeting_notes block.')
    err.status = 404
    throw err
  }

  let pageMeta = null
  if (block.parent?.type === 'page_id' && block.parent.page_id) {
    try {
      const page = await notion.pages.retrieve({ page_id: block.parent.page_id })
      pageMeta = { title: extractPageTitle(page), url: page?.url || null }
    } catch {
      pageMeta = null
    }
  }

  const note = formatMeetingNoteBlock(block, pageMeta)

  // Read sequentially to stay comfortably within Notion's 3 req/sec average limit.
  const transcript = note.children.transcriptBlockId
    ? await readBlockTreeLines(notion, note.children.transcriptBlockId)
    : []
  const summary = note.children.summaryBlockId
    ? await readBlockTreeLines(notion, note.children.summaryBlockId, { maxDepth: 1, maxNestedBlocks: 15 })
    : []
  const notes = note.children.notesBlockId
    ? await readBlockTreeLines(notion, note.children.notesBlockId, { maxDepth: 1, maxNestedBlocks: 15 })
    : []

  return {
    note,
    summary,
    notes,
    transcript,
  }
}

export function formatComment(comment) {
  return {
    id: comment.id,
    discussionId: comment.discussion_id,
    parent: comment.parent,
    createdTime: comment.created_time,
    lastEditedTime: comment.last_edited_time,
    createdBy: comment.created_by || null,
    displayName: comment.display_name || { type: 'integration', resolved_name: null },
    text: richTextToPlain(comment.rich_text),
    richText: comment.rich_text || [],
    originalContentDeleted: Boolean(comment.original_content_deleted),
    attachments: comment.attachments || [],
  }
}

export async function listComments(accessToken, { blockId, startCursor = null, pageSize = 50, fetchFn } = {}) {
  const normalizedId = normalizeNotionId(blockId)
  if (!normalizedId) {
    const err = new Error('A valid Notion page or block ID is required to list comments.')
    err.status = 400
    throw err
  }

  const notion = createNotionClient(accessToken, { fetchFn })
  const response = await notion.comments.list({
    block_id: normalizedId,
    ...(startCursor ? { start_cursor: startCursor } : {}),
    page_size: Math.min(100, Math.max(1, Number(pageSize) || 50)),
  })

  return {
    results: (response.results || []).map(formatComment),
    hasMore: Boolean(response.has_more),
    nextCursor: response.next_cursor || null,
  }
}

export async function createComment(accessToken, {
  pageId,
  blockId,
  discussionId,
  body,
  displayNameType = 'user',
  customDisplayName = '',
  fetchFn,
} = {}) {
  const text = typeof body === 'string' ? body.trim() : ''
  if (!text || text.length > 2000) {
    const err = new Error('Comment text must be between 1 and 2,000 characters.')
    err.status = 400
    throw err
  }

  let targetArgs
  if (discussionId) {
    const normalizedDiscussion = normalizeNotionId(discussionId)
    if (!normalizedDiscussion) {
      const err = new Error('A valid discussion_id is required to reply.')
      err.status = 400
      throw err
    }
    targetArgs = { discussion_id: normalizedDiscussion }
  } else if (pageId) {
    const normalizedPage = normalizeNotionId(pageId)
    if (!normalizedPage) {
      const err = new Error('A valid page_id is required.')
      err.status = 400
      throw err
    }
    targetArgs = { parent: { page_id: normalizedPage } }
  } else if (blockId) {
    const normalizedBlock = normalizeNotionId(blockId)
    if (!normalizedBlock) {
      const err = new Error('A valid block_id is required.')
      err.status = 400
      throw err
    }
    targetArgs = { parent: { block_id: normalizedBlock } }
  } else {
    const err = new Error('Provide a discussion_id (for a reply), page_id, or block_id.')
    err.status = 400
    throw err
  }

  let displayName
  if (displayNameType === 'custom') {
    const name = String(customDisplayName || '').trim()
    if (!name || name.length > 80) {
      const err = new Error('Custom comment display name must be 1 to 80 characters.')
      err.status = 400
      throw err
    }
    displayName = { type: 'custom', custom: { name } }
  } else if (displayNameType === 'integration') {
    displayName = { type: 'integration' }
  } else {
    displayName = { type: 'user' }
  }

  const notion = createNotionClient(accessToken, { fetchFn })
  const created = await notion.comments.create({
    ...targetArgs,
    markdown: text,
    markdown_version: 'v2',
    display_name: displayName,
  })

  return formatComment(created)
}
