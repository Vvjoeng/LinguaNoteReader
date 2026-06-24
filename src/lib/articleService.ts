import { db, createId, nowIso } from './db'
import { slugFromTitle, uniqueSlug } from './slug'
import type { Article, ParsedArticle, Paragraph } from './types'

export function parseArticleText(input: string): ParsedArticle {
  const normalized = input.replace(/\r\n/g, '\n').trim()
  const rawLines = normalized.split('\n')
  const lines = rawLines.map((line) => line.trim())
  const firstContentIndex = lines.findIndex(Boolean)
  const title = firstContentIndex >= 0 ? lines[firstContentIndex] : 'Untitled Article'
  let author = ''
  let source = ''
  let bodyStartLine = firstContentIndex >= 0 ? firstContentIndex + 1 : 0

  const secondContentIndex = lines.findIndex((line, index) => index > firstContentIndex && Boolean(line))
  const second = secondContentIndex >= 0 ? lines[secondContentIndex] : ''
  if (/^source:/i.test(second)) {
    source = second.replace(/^source:\s*/i, '').trim()
    bodyStartLine = secondContentIndex + 1
  } else if (/^author:/i.test(second)) {
    author = second.replace(/^author:\s*/i, '').trim()
    bodyStartLine = secondContentIndex + 1
  } else if (/^by\s+/i.test(second)) {
    author = second.replace(/^by\s+/i, '').trim()
    bodyStartLine = secondContentIndex + 1
  }

  const bodyText = rawLines.slice(bodyStartLine).join('\n').trim()
  const paragraphBlocks = bodyText
    .split(/\n\s*\n/g)
    .map((block) => block.replace(/\n+/g, ' ').trim())
    .filter(Boolean)

  const paragraphs = (paragraphBlocks.length ? paragraphBlocks : [bodyText || normalized])
    .filter(Boolean)
    .map((text) => ({
      id: createId('draft_p'),
      text,
    }))

  return {
    title,
    author,
    source,
    folderId: 'folder_unfiled',
    tagIds: [],
    rawText: normalized,
    paragraphs,
  }
}

export async function hashText(text: string) {
  const data = new TextEncoder().encode(text)
  const digest = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

export async function saveParsedArticle(draft: ParsedArticle) {
  const timestamp = nowIso()
  const articleId = createId('article')
  const rawText = draft.paragraphs.map((paragraph) => paragraph.text).join('\n\n')
  const existingArticles = await db.articles.toArray()
  const slug = uniqueSlug(slugFromTitle(draft.title.trim() || 'Untitled Article'), existingArticles.map((article) => article.slug).filter(Boolean) as string[])
  const article: Article = {
    id: articleId,
    title: draft.title.trim() || 'Untitled Article',
    slug,
    author: draft.author?.trim(),
    source: draft.source?.trim(),
    folderId: draft.folderId || 'folder_unfiled',
    tagIds: draft.tagIds,
    isFavorite: false,
    isArchived: false,
    rawText,
    contentHash: await hashText(rawText),
    createdAt: timestamp,
    updatedAt: timestamp,
    lastReadAt: timestamp,
    lastReadParagraphIndex: 0,
  }

  const paragraphs: Paragraph[] = draft.paragraphs.map((paragraph, index) => ({
    id: createId('paragraph'),
    articleId,
    orderIndex: index,
    text: paragraph.text.trim(),
    isLocked: true,
    createdAt: timestamp,
    updatedAt: timestamp,
  }))

  await db.transaction('rw', db.articles, db.paragraphs, async () => {
    await db.articles.add(article)
    await db.paragraphs.bulkAdd(paragraphs)
  })

  return articleId
}
