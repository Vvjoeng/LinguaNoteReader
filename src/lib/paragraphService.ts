import { createId, db, nowIso } from './db'
import { deleteAudioAssetsForParagraph } from './audioService'
import type { Paragraph } from './types'

export async function updateParagraphChineseNote(paragraphId: string, chineseNote: string) {
  await db.paragraphs.update(paragraphId, {
    chineseNote: chineseNote.trim(),
    updatedAt: nowIso(),
  })
}

async function getActiveParagraphs(articleId: string) {
  const rows = await db.paragraphs.where('articleId').equals(articleId).sortBy('orderIndex')
  return rows.filter((paragraph) => !paragraph.deletedAt)
}

async function renumberParagraphs(paragraphs: Paragraph[]) {
  await Promise.all(
    paragraphs.map((paragraph, index) =>
      db.paragraphs.update(paragraph.id, {
        orderIndex: index,
        updatedAt: nowIso(),
      }),
    ),
  )
}

export async function insertParagraph(articleId: string, afterParagraphId: string | null, text: string) {
  const timestamp = nowIso()
  const paragraphs = await getActiveParagraphs(articleId)
  const afterIndex = afterParagraphId ? paragraphs.findIndex((paragraph) => paragraph.id === afterParagraphId) : -1
  const insertIndex = afterIndex >= 0 ? afterIndex + 1 : 0
  const paragraph: Paragraph = {
    id: createId('paragraph'),
    articleId,
    orderIndex: insertIndex,
    text: text.trim(),
    isLocked: true,
    createdAt: timestamp,
    updatedAt: timestamp,
  }

  await db.transaction('rw', db.paragraphs, db.articles, async () => {
    const next = [...paragraphs]
    next.splice(insertIndex, 0, paragraph)
    await db.paragraphs.add(paragraph)
    await renumberParagraphs(next)
    await db.articles.update(articleId, { updatedAt: timestamp })
  })
}

export async function moveParagraph(articleId: string, paragraphId: string, direction: 'up' | 'down') {
  const paragraphs = await getActiveParagraphs(articleId)
  const index = paragraphs.findIndex((paragraph) => paragraph.id === paragraphId)
  const targetIndex = direction === 'up' ? index - 1 : index + 1
  if (index < 0 || targetIndex < 0 || targetIndex >= paragraphs.length) return

  const next = [...paragraphs]
  const [item] = next.splice(index, 1)
  next.splice(targetIndex, 0, item)

  await db.transaction('rw', db.paragraphs, db.articles, async () => {
    await renumberParagraphs(next)
    await db.articles.update(articleId, { updatedAt: nowIso() })
  })
}

export async function editLockedParagraph(paragraphId: string, text: string) {
  const timestamp = nowIso()
  const paragraph = await db.paragraphs.get(paragraphId)
  if (!paragraph || paragraph.deletedAt) return

  await db.transaction('rw', db.paragraphs, db.annotations, db.notes, db.audioAssets, db.articles, async () => {
    const annotations = await db.annotations.where('paragraphId').equals(paragraphId).toArray()
    await Promise.all(
      annotations
        .filter((annotation) => !annotation.deletedAt)
        .map((annotation) => db.annotations.update(annotation.id, { deletedAt: timestamp, updatedAt: timestamp })),
    )

    const notes = await db.notes.where('paragraphId').equals(paragraphId).toArray()
    await Promise.all(
      notes
        .filter((note) => !note.deletedAt)
        .map((note) => db.notes.update(note.id, { originalStatus: 'paragraph-edited', updatedAt: timestamp })),
    )

    const audioAssets = await db.audioAssets.where('paragraphId').equals(paragraphId).toArray()
    await Promise.all(
      audioAssets
        .filter((asset) => !asset.deletedAt)
        .map((asset) => db.audioAssets.update(asset.id, { isPossiblyMismatched: true, updatedAt: timestamp })),
    )

    await db.paragraphs.update(paragraphId, {
      text: text.trim(),
      updatedAt: timestamp,
    })
    await db.articles.update(paragraph.articleId, { updatedAt: timestamp })
  })
}

export async function deleteParagraph(paragraphId: string) {
  const timestamp = nowIso()
  const paragraph = await db.paragraphs.get(paragraphId)
  if (!paragraph || paragraph.deletedAt) return

  await deleteAudioAssetsForParagraph(paragraphId, timestamp)

  await db.transaction('rw', db.paragraphs, db.annotations, db.notes, db.articles, async () => {
    await db.paragraphs.update(paragraphId, { deletedAt: timestamp, updatedAt: timestamp })

    const annotations = await db.annotations.where('paragraphId').equals(paragraphId).toArray()
    await Promise.all(
      annotations
        .filter((annotation) => !annotation.deletedAt)
        .map((annotation) => db.annotations.update(annotation.id, { deletedAt: timestamp, updatedAt: timestamp })),
    )

    const notes = await db.notes.where('paragraphId').equals(paragraphId).toArray()
    await Promise.all(
      notes
        .filter((note) => !note.deletedAt)
        .map((note) => db.notes.update(note.id, { originalStatus: 'paragraph-deleted', updatedAt: timestamp })),
    )

    const remaining = (await getActiveParagraphs(paragraph.articleId)).filter((item) => item.id !== paragraphId)
    await renumberParagraphs(remaining)
    await db.articles.update(paragraph.articleId, { updatedAt: timestamp })
  })
}
