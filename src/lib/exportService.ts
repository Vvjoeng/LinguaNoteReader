import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { createId, db, getArticleBundle, nowIso } from './db'
import type { Annotation, Article, AudioAsset, Folder, Note, Notebook, NoteNotebook, Paragraph, Tag } from './types'

export type MarkdownExportResult = {
  fileName: string
  markdown?: string
  fileUri?: string
  shared: boolean
}

const localExportDirectory = 'LinguaNote Reader/Exports'

function safeFileName(value: string) {
  return value
    .trim()
    .split('')
    .map((char) => (char.charCodeAt(0) < 32 || '<>:"/\\|?*'.includes(char) ? '_' : char))
    .join('')
    .replace(/\s+/g, '_')
    .slice(0, 80) || 'export'
}

function escapeMarkdown(value: string) {
  return value.replace(/\r\n/g, '\n').trim()
}

function quoteMarkdown(value: string) {
  return escapeMarkdown(value).replace(/"/g, '\\"')
}

function metadataLine(label: string, value?: string | number | boolean) {
  if (value === undefined || value === null || value === '') return undefined
  return `- ${label}: ${value}`
}

function splitFileName(fileName: string) {
  const dotIndex = fileName.lastIndexOf('.')
  if (dotIndex <= 0) return { name: fileName, extension: '' }
  return {
    name: fileName.slice(0, dotIndex),
    extension: fileName.slice(dotIndex),
  }
}

async function nativeFileExists(path: string) {
  try {
    await Filesystem.stat({ path, directory: Directory.Documents })
    return true
  } catch {
    return false
  }
}

async function nextAvailableExportFileName(baseFileName: string) {
  const existingRecords = await db.exportRecords.toArray()
  const existingNames = new Set(existingRecords.map((record) => record.fileName))
  const { name, extension } = splitFileName(baseFileName)
  let candidate = baseFileName
  let index = 2

  while (
    existingNames.has(candidate) ||
    (Capacitor.isNativePlatform() && await nativeFileExists(`${localExportDirectory}/${candidate}`))
  ) {
    candidate = `${name} (${index})${extension}`
    index += 1
  }

  return candidate
}

function annotationLine(annotation: Annotation) {
  const style = annotation.type === 'underline'
    ? `underline ${annotation.underlineStyle || 'single'}`
    : annotation.type
  const color = annotation.colorName ? `, ${annotation.colorName}` : ''
  const comment = annotation.commentText ? ` - ${escapeMarkdown(annotation.commentText)}` : ''
  const review = annotation.needsReview ? ' [needs review]' : ''
  return `- ${style}${color}: "${quoteMarkdown(annotation.selectedText)}"${comment}${review}`
}

function audioLine(asset: AudioAsset) {
  const note = asset.note ? ` - ${escapeMarkdown(asset.note)}` : ''
  const mismatch = asset.isPossiblyMismatched ? ' [possibly mismatched]' : ''
  const needsReimport = asset.needsReimport ? ' [needs re-import; audio file not included in backup]' : ''
  return `- ${asset.originalFileName}${note}${mismatch}${needsReimport}`
}

function noteLines(note: Note, notebooks: Notebook[], tags: Tag[]) {
  const lines = [`- "${quoteMarkdown(note.selectedText)}"`]
  if (note.userNote) lines.push(`  - Note: ${escapeMarkdown(note.userNote)}`)
  if (notebooks.length) lines.push(`  - Notebooks: ${notebooks.map((item) => item.name).join(', ')}`)
  if (tags.length) lines.push(`  - Tags: ${tags.map((item) => item.name).join(', ')}`)
  if (note.isFavorite) lines.push('  - Favorite: yes')
  if (note.originalStatus !== 'available') lines.push(`  - Original status: ${note.originalStatus}`)
  return lines
}

function paragraphContext(paragraph?: Paragraph, selectedText?: string) {
  if (!paragraph) return undefined
  const text = paragraph.text.replace(/\s+/g, ' ').trim()
  if (!selectedText) return text.slice(0, 320)
  const index = text.indexOf(selectedText)
  if (index < 0) return text.slice(0, 320)
  const start = Math.max(0, index - 140)
  const end = Math.min(text.length, index + selectedText.length + 140)
  return `${start > 0 ? '...' : ''}${text.slice(start, end)}${end < text.length ? '...' : ''}`
}

function articleMarkdown(input: {
  article: Article
  paragraphs: Paragraph[]
  annotations: Annotation[]
  notes: Note[]
  noteLinks: NoteNotebook[]
  notebooks: Notebook[]
  tags: Tag[]
  folder?: Folder
  audioAssets: AudioAsset[]
}) {
  const { article, paragraphs, annotations, notes, noteLinks, notebooks, tags, folder, audioAssets } = input
  const articleTags = tags.filter((tag) => article.tagIds.includes(tag.id))
  const notebookById = new Map(notebooks.map((notebook) => [notebook.id, notebook]))
  const tagById = new Map(tags.map((tag) => [tag.id, tag]))
  const lines = [`# ${escapeMarkdown(article.title)}`, '']

  lines.push(
    ...[
      metadataLine('Author', article.author ? escapeMarkdown(article.author) : undefined),
      metadataLine('Source', article.source ? escapeMarkdown(article.source) : undefined),
      metadataLine('Folder', folder?.name),
      metadataLine('Article tags', articleTags.map((tag) => tag.name).join(', ')),
      metadataLine('Created', article.createdAt),
      metadataLine('Updated', article.updatedAt),
      metadataLine('Exported', nowIso()),
    ].filter(Boolean) as string[],
    '',
  )

  const fullAudio = audioAssets.filter((asset) => asset.kind === 'full_article')
  if (fullAudio.length) {
    lines.push('## Full Article Audio', '', ...fullAudio.map(audioLine), '')
  }

  lines.push('## Article Body', '')

  for (const paragraph of paragraphs) {
    lines.push(`### Paragraph ${paragraph.orderIndex + 1}`, '')
    lines.push(escapeMarkdown(paragraph.text), '')
    if (paragraph.chineseNote) {
      lines.push(`> CN: ${escapeMarkdown(paragraph.chineseNote)}`, '')
    }

    const paragraphAudio = audioAssets.filter((asset) => asset.kind === 'paragraph' && asset.paragraphId === paragraph.id)
    if (paragraphAudio.length) {
      lines.push('Audio:', ...paragraphAudio.map(audioLine), '')
    }

    const paragraphAnnotations = annotations.filter((annotation) => annotation.paragraphId === paragraph.id)
    if (paragraphAnnotations.length) {
      lines.push('Annotations:', ...paragraphAnnotations.map(annotationLine), '')
    }

    const paragraphNotes = notes.filter((note) => note.paragraphId === paragraph.id)
    if (paragraphNotes.length) {
      lines.push('Linked notes:')
      for (const note of paragraphNotes) {
        const linkedNotebooks = noteLinks
          .filter((link) => link.noteId === note.id)
          .map((link) => notebookById.get(link.notebookId))
          .filter(Boolean) as Notebook[]
        const noteTags = note.tagIds.map((tagId) => tagById.get(tagId)).filter(Boolean) as Tag[]
        lines.push(...noteLines(note, linkedNotebooks, noteTags))
      }
      lines.push('')
    }
  }

  if (annotations.length) {
    lines.push('## Annotation List', '', ...annotations.map(annotationLine), '')
  }

  if (notes.length) {
    lines.push('## Linked Notes', '')
    for (const note of notes) {
      const paragraph = paragraphs.find((item) => item.id === note.paragraphId)
      const linkedNotebooks = noteLinks
        .filter((link) => link.noteId === note.id)
        .map((link) => notebookById.get(link.notebookId))
        .filter(Boolean) as Notebook[]
      const noteTags = note.tagIds.map((tagId) => tagById.get(tagId)).filter(Boolean) as Tag[]
      lines.push(...noteLines(note, linkedNotebooks, noteTags))
      if (paragraph) lines.push(`  - Paragraph: ${paragraph.orderIndex + 1}`)
    }
    lines.push('')
  }

  return `${lines.join('\n').trim()}\n`
}

function notebookMarkdown(input: {
  title: string
  notes: Note[]
  notebookById: Map<string, Notebook>
  noteLinks: NoteNotebook[]
  articleById: Map<string, Article>
  paragraphById: Map<string, Paragraph>
  tagById: Map<string, Tag>
  audioAssets: AudioAsset[]
}) {
  const { title, notes, notebookById, noteLinks, articleById, paragraphById, tagById, audioAssets } = input
  const lines = [`# ${escapeMarkdown(title)}`, '', `Exported: ${nowIso()}`, '']

  for (const note of notes) {
    lines.push(`## ${escapeMarkdown(note.selectedText)}`, '')
    if (note.userNote) lines.push(escapeMarkdown(note.userNote), '')

    const article = note.articleId ? articleById.get(note.articleId) : undefined
    const paragraph = note.paragraphId ? paragraphById.get(note.paragraphId) : undefined
    const tags = note.tagIds.map((tagId) => tagById.get(tagId)?.name).filter(Boolean)
    const notebooks = noteLinks
      .filter((link) => link.noteId === note.id)
      .map((link) => notebookById.get(link.notebookId)?.name)
      .filter(Boolean)
    const noteAudio = audioAssets.filter((asset) =>
      (note.paragraphId && asset.paragraphId === note.paragraphId) ||
      (note.articleId && asset.articleId === note.articleId && asset.kind === 'full_article'),
    )

    if (note.isFavorite) lines.push('Favorite: yes')
    if (article) lines.push(`Source article: ${escapeMarkdown(article.title)}`)
    if (paragraph) lines.push(`Paragraph: ${paragraph.orderIndex + 1}`)
    const context = paragraphContext(paragraph, note.selectedText)
    if (context) lines.push(`Context: ${escapeMarkdown(context)}`)
    if (notebooks.length) lines.push(`Notebooks: ${notebooks.join(', ')}`)
    if (tags.length) lines.push(`Tags: ${tags.join(', ')}`)
    if (noteAudio.length) {
      lines.push('Audio:', ...noteAudio.map(audioLine))
    }
    if (note.originalStatus !== 'available') lines.push(`Original status: ${note.originalStatus}`)
    lines.push('')
  }

  return `${lines.join('\n').trim()}\n`
}

async function persistMarkdown(input: {
  markdown: string
  fileName: string
  kind: 'article_markdown' | 'notebook_markdown'
}): Promise<MarkdownExportResult> {
  let fileUri: string | undefined
  let shared = false

  if (Capacitor.isNativePlatform()) {
    const path = `${localExportDirectory}/${input.fileName}`
    await Filesystem.writeFile({
      path,
      data: input.markdown,
      directory: Directory.Documents,
      encoding: Encoding.UTF8,
      recursive: true,
    })
    const uri = await Filesystem.getUri({ path, directory: Directory.Documents })
    fileUri = uri.uri
    try {
      await Share.share({
        title: input.fileName,
        text: 'LinguaNote Reader Markdown export',
        url: fileUri,
        dialogTitle: 'Save or share export',
      })
      shared = true
    } catch {
      shared = false
    }
  }

  await db.exportRecords.add({
    id: createId('export'),
    kind: input.kind,
    target: 'local',
    fileName: input.fileName,
    fileUri,
    status: 'success',
    createdAt: nowIso(),
  })

  return {
    fileName: input.fileName,
    markdown: Capacitor.isNativePlatform() ? undefined : input.markdown,
    fileUri,
    shared,
  }
}

export async function exportArticleMarkdown(articleId: string) {
  const bundle = await getArticleBundle(articleId)
  if (!bundle.article) throw new Error('Article not found.')
  const [notes, noteLinks, notebooks, tags, folders] = await Promise.all([
    db.notes.where('articleId').equals(articleId).toArray(),
    db.noteNotebooks.toArray(),
    db.notebooks.toArray(),
    db.tags.toArray(),
    db.folders.toArray(),
  ])
  const markdown = articleMarkdown({
    article: bundle.article,
    paragraphs: bundle.paragraphs,
    annotations: bundle.annotations,
    notes: notes.filter((note) => !note.deletedAt),
    noteLinks,
    notebooks: notebooks.filter((notebook) => !notebook.deletedAt),
    tags: tags.filter((tag) => !tag.deletedAt),
    folder: folders.find((folder) => folder.id === bundle.article?.folderId && !folder.deletedAt),
    audioAssets: bundle.audioAssets,
  })

  return persistMarkdown({
    markdown,
    fileName: await nextAvailableExportFileName(`${safeFileName(bundle.article.title)}.md`),
    kind: 'article_markdown',
  })
}

export async function exportNotesMarkdown(input: { notebookId?: string; noteIds?: string[]; title?: string }) {
  const [notes, notebooks, noteLinks, articles, paragraphs, tags, audioAssets] = await Promise.all([
    db.notes.orderBy('updatedAt').reverse().toArray(),
    db.notebooks.toArray(),
    db.noteNotebooks.toArray(),
    db.articles.toArray(),
    db.paragraphs.toArray(),
    db.tags.toArray(),
    db.audioAssets.toArray(),
  ])
  const activeNotes = notes.filter((note) => !note.deletedAt)
  const noteIdSet = input.noteIds ? new Set(input.noteIds) : undefined
  const filteredNotes = activeNotes
    .filter((note) => noteIdSet ? noteIdSet.has(note.id) : true)
    .filter((note) => input.notebookId ? noteLinks.some((link) => link.noteId === note.id && link.notebookId === input.notebookId) : true)
    .sort((a, b) => Number(b.isFavorite) - Number(a.isFavorite) || b.updatedAt.localeCompare(a.updatedAt))
  const notebookById = new Map(notebooks.filter((notebook) => !notebook.deletedAt).map((notebook) => [notebook.id, notebook]))
  const articleById = new Map(articles.filter((article) => !article.deletedAt).map((article) => [article.id, article]))
  const paragraphById = new Map(paragraphs.filter((paragraph) => !paragraph.deletedAt).map((paragraph) => [paragraph.id, paragraph]))
  const tagById = new Map(tags.filter((tag) => !tag.deletedAt).map((tag) => [tag.id, tag]))
  const title = input.title || (input.notebookId ? notebookById.get(input.notebookId)?.name : 'All Notes') || 'Notes'
  const markdown = notebookMarkdown({
    title,
    notes: filteredNotes,
    notebookById,
    noteLinks,
    articleById,
    paragraphById,
    tagById,
    audioAssets: audioAssets.filter((asset) => !asset.deletedAt),
  })

  return persistMarkdown({
    markdown,
    fileName: await nextAvailableExportFileName(`${safeFileName(title)}.md`),
    kind: 'notebook_markdown',
  })
}
