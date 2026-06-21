import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { db, createId, defaultInterfaceFontFamily, nowIso } from './db'
import { hashText } from './articleService'
import type {
  Annotation,
  Article,
  AudioAsset,
  BackupPayload,
  BackupSummary,
  Note,
  NoteNotebook,
  Paragraph,
  ReadingProgress,
  RestorePreview,
  RestoreResult,
} from './types'

export type LocalBackupExportResult = {
  fileName: string
  json?: string
  fileUri?: string
  summary: BackupSummary
  shared: boolean
}

const localBackupDirectory = 'LinguaNote Reader/Backups'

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

async function nextAvailableBackupFileName(baseFileName: string) {
  const existingRecords = await db.backupRecords.toArray()
  const existingNames = new Set(existingRecords.map((record) => record.fileName))
  const { name, extension } = splitFileName(baseFileName)
  let candidate = baseFileName
  let index = 2

  while (
    existingNames.has(candidate) ||
    (Capacitor.isNativePlatform() && await nativeFileExists(`${localBackupDirectory}/${candidate}`))
  ) {
    candidate = `${name} (${index})${extension}`
    index += 1
  }

  return candidate
}

export async function collectBackupPayload(): Promise<BackupPayload> {
  const [
    articles,
    paragraphs,
    annotations,
    notes,
    notebooks,
    noteNotebooks,
    folders,
    tags,
    settings,
    audioAssets,
    backupRecords,
    exportRecords,
    readingProgress,
  ] = await Promise.all([
    db.articles.toArray(),
    db.paragraphs.toArray(),
    db.annotations.toArray(),
    db.notes.toArray(),
    db.notebooks.toArray(),
    db.noteNotebooks.toArray(),
    db.folders.toArray(),
    db.tags.toArray(),
    db.settings.toArray(),
    db.audioAssets.toArray(),
    db.backupRecords.toArray(),
    db.exportRecords.toArray(),
    db.readingProgress.toArray(),
  ])

  const summary = summarizeBackup({
    articles,
    paragraphs,
    annotations,
    notes,
    notebooks,
    folders,
    tags,
    audioAssets,
    includesSettings: settings.length > 0,
  })

  return {
    app: 'LinguaNote Reader',
    version: 1,
    exportedAt: nowIso(),
    summary,
    data: {
      articles,
      paragraphs,
      annotations,
      notes,
      notebooks,
      noteNotebooks,
      folders,
      tags,
      settings,
      audioAssets,
      backupRecords,
      exportRecords,
      readingProgress,
    },
  }
}

export async function exportLocalBackupJson() {
  const payload = await collectBackupPayload()
  return JSON.stringify(payload, null, 2)
}

export async function exportLocalBackup(): Promise<LocalBackupExportResult> {
  const payload = await collectBackupPayload()
  const json = JSON.stringify(payload, null, 2)
  const fileName = await nextAvailableBackupFileName(`linguanote-backup-${new Date().toISOString().slice(0, 10)}.json`)
  let fileUri: string | undefined
  let shared = false

  if (Capacitor.isNativePlatform()) {
    const path = `${localBackupDirectory}/${fileName}`
    await Filesystem.writeFile({
      path,
      data: json,
      directory: Directory.Documents,
      encoding: Encoding.UTF8,
      recursive: true,
    })
    const uri = await Filesystem.getUri({ path, directory: Directory.Documents })
    fileUri = uri.uri

    try {
      await Share.share({
        title: 'LinguaNote Reader backup',
        text: 'LinguaNote Reader local JSON backup',
        url: fileUri,
        dialogTitle: 'Save or share backup',
      })
      shared = true
    } catch {
      shared = false
    }
  }

  await db.backupRecords.add({
    id: createId('backup'),
    provider: 'local',
    fileName,
    fileUri,
    status: 'success',
    summary: payload.summary,
    createdAt: nowIso(),
  })

  return {
    fileName,
    json: Capacitor.isNativePlatform() ? undefined : json,
    fileUri,
    summary: payload.summary,
    shared,
  }
}

export function parseBackupJson(json: string): BackupPayload {
  let payload: unknown
  try {
    payload = JSON.parse(json)
  } catch {
    throw new Error('The selected file is not valid JSON.')
  }
  if (!isRecord(payload) || payload.app !== 'LinguaNote Reader' || payload.version !== 1) {
    throw new Error('This file is not a LinguaNote Reader v1 backup.')
  }
  if (typeof payload.exportedAt !== 'string' || !isBackupSummary(payload.summary) || !isRecord(payload.data)) {
    throw new Error('This backup is missing required metadata.')
  }

  const collections = [
    'articles', 'paragraphs', 'annotations', 'notes', 'notebooks', 'noteNotebooks',
    'folders', 'tags', 'settings', 'audioAssets', 'backupRecords', 'exportRecords', 'readingProgress',
  ]
  for (const collection of collections) {
    if (!Array.isArray(payload.data[collection])) {
      throw new Error(`This backup is missing the ${collection} collection.`)
    }
  }
  return payload as BackupPayload
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isBackupSummary(value: unknown): value is BackupSummary {
  if (!isRecord(value) || typeof value.includesSettings !== 'boolean') return false
  return ['articles', 'paragraphs', 'annotations', 'notes', 'notebooks', 'folders', 'articleTags', 'noteTags', 'audioAssets']
    .every((key) => typeof value[key] === 'number')
}

export async function previewRestoreFromBackupPayload(payload: BackupPayload): Promise<RestorePreview> {
  const [existingArticles, existingNotebooks, existingFolders, existingTags] = await Promise.all([
    db.articles.toArray(),
    db.notebooks.toArray(),
    db.folders.toArray(),
    db.tags.toArray(),
  ])
  const existingHashes = new Set(existingArticles.map((article) => article.contentHash).filter(Boolean))
  const existingTitles = new Set(existingArticles.map((article) => article.title.trim().toLowerCase()))
  const importedArticleIds = new Set<string>()
  const importedArticleDetails: RestorePreview['details']['importedArticles'] = []
  const skippedArticleDetails: RestorePreview['details']['skippedArticles'] = []
  let skippedArticles = 0
  let renamedArticleCopies = 0

  for (const article of payload.data.articles) {
    const rawText = article.rawText || payload.data.paragraphs
      .filter((paragraph) => paragraph.articleId === article.id)
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map((paragraph) => paragraph.text)
      .join('\n\n')
    const contentHash = article.contentHash || await hashText(rawText)
    if (existingHashes.has(contentHash)) {
      skippedArticles += 1
      skippedArticleDetails.push({ title: article.title, reason: 'duplicate_content' })
      continue
    }
    const titleKey = article.title.trim().toLowerCase()
    const willRename = existingTitles.has(titleKey)
    if (willRename) renamedArticleCopies += 1
    importedArticleIds.add(article.id)
    importedArticleDetails.push({
      title: article.title,
      paragraphs: payload.data.paragraphs.filter((paragraph) => paragraph.articleId === article.id).length,
      notes: payload.data.notes.filter((note) => note.articleId === article.id).length,
      annotations: payload.data.annotations.filter((annotation) => annotation.articleId === article.id).length,
      audioAssets: payload.data.audioAssets.filter((asset) => asset.articleId === article.id).length,
      willRename,
    })
    existingHashes.add(contentHash)
    existingTitles.add(titleKey)
  }

  const importedParagraphIds = new Set(payload.data.paragraphs
    .filter((paragraph) => importedArticleIds.has(paragraph.articleId))
    .map((paragraph) => paragraph.id))
  const importedAnnotationIds = new Set(payload.data.annotations
    .filter((annotation) => importedArticleIds.has(annotation.articleId) && importedParagraphIds.has(annotation.paragraphId))
    .map((annotation) => annotation.id))
  const notes = payload.data.notes.filter((note) =>
    (!note.articleId || importedArticleIds.has(note.articleId)) &&
    (!note.paragraphId || importedParagraphIds.has(note.paragraphId)) &&
    (!note.annotationId || importedAnnotationIds.has(note.annotationId)),
  )
  const importedNoteIds = new Set(notes.map((note) => note.id))
  const audioAssets = payload.data.audioAssets.filter((asset) =>
    importedArticleIds.has(asset.articleId) && (!asset.paragraphId || importedParagraphIds.has(asset.paragraphId)),
  )
  const existingNotebookIds = new Set(existingNotebooks.map((item) => item.id))
  const existingFolderIds = new Set(existingFolders.map((item) => item.id))
  const existingTagIds = new Set(existingTags.map((item) => item.id))
  const notebooks = payload.data.notebooks.filter((item) => !existingNotebookIds.has(item.id))
  const folders = payload.data.folders.filter((item) => !existingFolderIds.has(item.id))
  const tags = payload.data.tags.filter((item) => !existingTagIds.has(item.id))
  const skippedCollections = [
    { label: 'Notebooks', count: payload.data.notebooks.length - notebooks.length, reason: 'already_exists' },
    { label: 'Folders', count: payload.data.folders.length - folders.length, reason: 'already_exists' },
    { label: 'Tags', count: payload.data.tags.length - tags.length, reason: 'already_exists' },
    { label: 'Paragraphs', count: payload.data.paragraphs.length - importedParagraphIds.size, reason: 'missing_parent' },
    { label: 'Notes', count: payload.data.notes.length - notes.length, reason: 'missing_parent' },
    { label: 'Annotations', count: payload.data.annotations.length - importedAnnotationIds.size, reason: 'missing_parent' },
    { label: 'Audio records', count: payload.data.audioAssets.length - audioAssets.length, reason: 'missing_parent' },
    { label: 'Note notebook links', count: payload.data.noteNotebooks.filter((item) => !importedNoteIds.has(item.noteId)).length, reason: 'missing_parent' },
  ] satisfies RestorePreview['details']['skippedCollections']
  const visibleSkippedCollections = skippedCollections.filter((item) => item.count > 0)
  const articleTitleById = new Map(payload.data.articles.map((article) => [article.id, article.title]))
  const audioNeedsReimport = audioAssets.map((asset) => ({
    label: asset.originalFileName || asset.storedFileName || 'Audio record',
    articleTitle: articleTitleById.get(asset.articleId) || 'Unknown article',
  }))
  const logs = [
    `Scanned ${payload.data.articles.length} articles from backup.`,
    `Prepared ${importedArticleIds.size} articles for import.`,
    skippedArticles ? `Skipped ${skippedArticles} duplicate articles by content hash.` : 'No duplicate articles found by content hash.',
    renamedArticleCopies ? `Marked ${renamedArticleCopies} same-title articles for Imported suffix.` : 'No same-title article rename needed.',
    audioAssets.length ? `Flagged ${audioAssets.length} audio records as metadata-only; files need re-import.` : 'No audio records need re-import.',
  ]

  return {
    imported: {
      articles: importedArticleIds.size,
      paragraphs: importedParagraphIds.size,
      annotations: importedAnnotationIds.size,
      notes: notes.length,
      notebooks: notebooks.length,
      folders: folders.length,
      articleTags: tags.filter((item) => item.type === 'article').length,
      noteTags: tags.filter((item) => item.type === 'note').length,
      audioAssets: audioAssets.length,
      includesSettings: payload.data.settings.some((item) => item.id === 'default'),
    },
    skipped: {
      articles: skippedArticles,
      paragraphs: payload.data.paragraphs.length - importedParagraphIds.size,
      annotations: payload.data.annotations.length - importedAnnotationIds.size,
      notes: payload.data.notes.length - notes.length,
      notebooks: payload.data.notebooks.length - notebooks.length,
      folders: payload.data.folders.length - folders.length,
      tags: payload.data.tags.length - tags.length,
      audioAssets: payload.data.audioAssets.length - audioAssets.length,
      noteNotebookLinks: payload.data.noteNotebooks.filter((item) => !importedNoteIds.has(item.noteId)).length,
    },
    renamedArticleCopies,
    willOverwriteSettings: payload.data.settings.some((item) => item.id === 'default'),
    details: {
      importedArticles: importedArticleDetails,
      skippedArticles: skippedArticleDetails,
      skippedCollections: visibleSkippedCollections,
      audioNeedsReimport,
      logs,
    },
  }
}
export async function restoreFromBackupPayload(payload: BackupPayload, options: { applySettings?: boolean } = {}): Promise<RestoreResult> {
  const applySettings = options.applySettings ?? true
  const existingArticles = await db.articles.toArray()
  const existingHashes = new Set(existingArticles.map((article) => article.contentHash).filter(Boolean))
  const existingTitles = new Set(existingArticles.map((article) => article.title.trim().toLowerCase()))

  let skippedArticles = 0
  let importedArticleCopies = 0
  const skippedArticleDetails: RestoreResult['details']['skippedArticles'] = []
  const articleIdMap = new Map<string, string>()
  const paragraphIdMap = new Map<string, string>()
  const annotationIdMap = new Map<string, string>()
  const noteIdMap = new Map<string, string>()
  const sourceParagraphById = new Map(payload.data.paragraphs.map((paragraph) => [paragraph.id, paragraph]))
  const sourceArticleTitleById = new Map(payload.data.articles.map((article) => [article.id, article.title]))

  const articlesToImport: Article[] = []
  const paragraphsToImport: Paragraph[] = []
  const annotationsToImport: Annotation[] = []
  const notesToImport: Note[] = []
  const noteNotebooksToImport: NoteNotebook[] = []
  const audioAssetsToImport: AudioAsset[] = []
  const readingProgressToImport: ReadingProgress[] = []

  for (const article of payload.data.articles) {
    const rawText = article.rawText || payload.data.paragraphs
      .filter((paragraph) => paragraph.articleId === article.id)
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map((paragraph) => paragraph.text)
      .join('\n\n')
    const contentHash = article.contentHash || await hashText(rawText)
    if (existingHashes.has(contentHash)) {
      skippedArticles += 1
      skippedArticleDetails.push({ title: article.title, reason: 'duplicate_content' })
      continue
    }

    const newArticleId = createId('article')
    const titleKey = article.title.trim().toLowerCase()
    const title = existingTitles.has(titleKey) ? `${article.title} (Imported)` : article.title
    if (title !== article.title) importedArticleCopies += 1

    articleIdMap.set(article.id, newArticleId)
    articlesToImport.push({
      ...article,
      id: newArticleId,
      title,
      contentHash,
      createdAt: article.createdAt || nowIso(),
      updatedAt: nowIso(),
    })
    existingHashes.add(contentHash)
    existingTitles.add(title.trim().toLowerCase())
  }

  for (const paragraph of payload.data.paragraphs) {
    const mappedArticleId = articleIdMap.get(paragraph.articleId)
    if (!mappedArticleId) continue
    const newParagraphId = createId('paragraph')
    paragraphIdMap.set(paragraph.id, newParagraphId)
    paragraphsToImport.push({
      ...paragraph,
      id: newParagraphId,
      articleId: mappedArticleId,
      updatedAt: nowIso(),
    })
  }

  for (const annotation of payload.data.annotations) {
    const mappedArticleId = articleIdMap.get(annotation.articleId)
    const mappedParagraphId = paragraphIdMap.get(annotation.paragraphId)
    if (!mappedArticleId || !mappedParagraphId) continue
    const sourceParagraph = sourceParagraphById.get(annotation.paragraphId)
    const selectedAtOffsets = sourceParagraph?.text.slice(annotation.startOffset, annotation.endOffset)
    const needsReview = selectedAtOffsets !== annotation.selectedText
    const newAnnotationId = createId('annotation')
    annotationIdMap.set(annotation.id, newAnnotationId)
    annotationsToImport.push({
      ...annotation,
      id: newAnnotationId,
      articleId: mappedArticleId,
      paragraphId: mappedParagraphId,
      needsReview,
      updatedAt: nowIso(),
    })
  }

  for (const note of payload.data.notes) {
    const mappedArticleId = note.articleId ? articleIdMap.get(note.articleId) : undefined
    const mappedParagraphId = note.paragraphId ? paragraphIdMap.get(note.paragraphId) : undefined
    const mappedAnnotationId = note.annotationId ? annotationIdMap.get(note.annotationId) : undefined
    if (note.articleId && !mappedArticleId) continue
    if (note.paragraphId && !mappedParagraphId) continue
    if (note.annotationId && !mappedAnnotationId) continue
    const newNoteId = createId('note')
    noteIdMap.set(note.id, newNoteId)
    notesToImport.push({
      ...note,
      id: newNoteId,
      articleId: mappedArticleId,
      paragraphId: mappedParagraphId,
      annotationId: mappedAnnotationId,
      updatedAt: nowIso(),
    })
  }

  for (const relation of payload.data.noteNotebooks) {
    const mappedNoteId = noteIdMap.get(relation.noteId)
    if (!mappedNoteId) continue
    noteNotebooksToImport.push({
      ...relation,
      id: createId('note_notebook'),
      noteId: mappedNoteId,
      createdAt: relation.createdAt || nowIso(),
    })
  }

  for (const asset of payload.data.audioAssets) {
    const mappedArticleId = articleIdMap.get(asset.articleId)
    const mappedParagraphId = asset.paragraphId ? paragraphIdMap.get(asset.paragraphId) : undefined
    if (!mappedArticleId) continue
    if (asset.paragraphId && !mappedParagraphId) continue
    audioAssetsToImport.push({
      ...asset,
      id: createId('audio'),
      articleId: mappedArticleId,
      paragraphId: mappedParagraphId,
      isPossiblyMismatched: asset.isPossiblyMismatched ?? true,
      needsReimport: true,
      localUri: '',
      updatedAt: nowIso(),
    })
  }

  for (const progress of payload.data.readingProgress) {
    const mappedArticleId = articleIdMap.get(progress.articleId)
    if (!mappedArticleId) continue
    readingProgressToImport.push({
      ...progress,
      id: createId('progress'),
      articleId: mappedArticleId,
      updatedAt: nowIso(),
    })
  }

  const importedSummary: BackupSummary = {
    articles: articlesToImport.length,
    paragraphs: paragraphsToImport.length,
    annotations: annotationsToImport.length,
    notes: notesToImport.length,
    notebooks: 0,
    folders: 0,
    articleTags: 0,
    noteTags: 0,
    audioAssets: audioAssetsToImport.length,
    includesSettings: applySettings && payload.data.settings.length > 0,
  }

  await db.transaction(
    'rw',
    [
      db.articles,
      db.paragraphs,
      db.annotations,
      db.notes,
      db.noteNotebooks,
      db.notebooks,
      db.folders,
      db.tags,
      db.settings,
      db.audioAssets,
      db.readingProgress,
      db.backupRecords,
    ],
    async () => {
      if (articlesToImport.length) await db.articles.bulkAdd(articlesToImport)
      if (paragraphsToImport.length) await db.paragraphs.bulkAdd(paragraphsToImport)
      if (annotationsToImport.length) await db.annotations.bulkAdd(annotationsToImport)
      if (notesToImport.length) await db.notes.bulkAdd(notesToImport)

      const existingNotebookIds = new Set((await db.notebooks.toArray()).map((item) => item.id))
      const notebooks = payload.data.notebooks.filter((item) => !existingNotebookIds.has(item.id))
      if (notebooks.length) {
        await db.notebooks.bulkAdd(notebooks)
        importedSummary.notebooks = notebooks.length
      }

      const existingFolderIds = new Set((await db.folders.toArray()).map((item) => item.id))
      const folders = payload.data.folders.filter((item) => !existingFolderIds.has(item.id))
      if (folders.length) {
        await db.folders.bulkAdd(folders)
        importedSummary.folders = folders.length
      }

      const existingTagIds = new Set((await db.tags.toArray()).map((item) => item.id))
      const tags = payload.data.tags.filter((item) => !existingTagIds.has(item.id))
      if (tags.length) {
        await db.tags.bulkAdd(tags)
        importedSummary.articleTags = tags.filter((item) => item.type === 'article').length
        importedSummary.noteTags = tags.filter((item) => item.type === 'note').length
      }

      if (noteNotebooksToImport.length) {
        const validNotebookIds = new Set((await db.notebooks.toArray()).map((item) => item.id))
        await db.noteNotebooks.bulkAdd(noteNotebooksToImport.filter((item) => validNotebookIds.has(item.notebookId)))
      }

      if (audioAssetsToImport.length) await db.audioAssets.bulkAdd(audioAssetsToImport)
      if (readingProgressToImport.length) await db.readingProgress.bulkAdd(readingProgressToImport)

      const defaultSettings = payload.data.settings.find((item) => item.id === 'default')
      if (applySettings && defaultSettings) {
        await db.settings.put({
          ...defaultSettings,
          interfaceFontFamily: defaultSettings.interfaceFontFamily || defaultInterfaceFontFamily,
          updatedAt: nowIso(),
        })
      }

      await db.backupRecords.add({
        id: createId('backup'),
        provider: 'local',
        fileName: `restored-${payload.exportedAt}.json`,
        status: 'success',
      summary: importedSummary,
      createdAt: nowIso(),
      })
    },
  )

  const importedArticleDetails = articlesToImport.map((article) => ({
    title: article.title,
    paragraphs: paragraphsToImport.filter((paragraph) => paragraph.articleId === article.id).length,
    notes: notesToImport.filter((note) => note.articleId === article.id).length,
    annotations: annotationsToImport.filter((annotation) => annotation.articleId === article.id).length,
    audioAssets: audioAssetsToImport.filter((asset) => asset.articleId === article.id).length,
    renamedFrom: article.title.endsWith(' (Imported)') ? article.title.replace(/ \(Imported\)$/, '') : undefined,
  }))
  const skippedCollections = [
    { label: 'Paragraphs', count: payload.data.paragraphs.length - paragraphsToImport.length, reason: 'missing_parent' },
    { label: 'Notes', count: payload.data.notes.length - notesToImport.length, reason: 'missing_parent' },
    { label: 'Annotations', count: payload.data.annotations.length - annotationsToImport.length, reason: 'missing_parent' },
    { label: 'Audio records', count: payload.data.audioAssets.length - audioAssetsToImport.length, reason: 'missing_parent' },
    { label: 'Reading progress', count: payload.data.readingProgress.length - readingProgressToImport.length, reason: 'missing_parent' },
  ] satisfies RestoreResult['details']['skippedCollections']
  const visibleSkippedCollections = skippedCollections.filter((item) => item.count > 0)
  const audioNeedsReimport = audioAssetsToImport.map((asset) => ({
    label: asset.originalFileName || asset.storedFileName || 'Audio record',
    articleTitle: sourceArticleTitleById.get(payload.data.audioAssets.find((sourceAsset) => asset.originalFileName === sourceAsset.originalFileName && articleIdMap.get(sourceAsset.articleId) === asset.articleId)?.articleId || '') || 'Unknown article',
  }))
  const logs = [
    `Imported ${articlesToImport.length} articles and ${paragraphsToImport.length} paragraphs.`,
    skippedArticles ? `Skipped ${skippedArticles} duplicate articles by content hash.` : 'No duplicate articles were skipped.',
    importedArticleCopies ? `Renamed ${importedArticleCopies} same-title articles with Imported suffix.` : 'No imported articles needed title renaming.',
    importedSummary.notebooks || importedSummary.folders || importedSummary.articleTags || importedSummary.noteTags
      ? `Merged ${importedSummary.notebooks} notebooks, ${importedSummary.folders} folders, and ${importedSummary.articleTags + importedSummary.noteTags} tags.`
      : 'No new notebooks, folders, or tags were added.',
    importedSummary.audioAssets ? `${importedSummary.audioAssets} audio records restored as metadata-only; re-import files before playback.` : 'No audio records restored.',
    importedSummary.includesSettings ? 'Appearance and language settings were restored.' : 'Settings were left unchanged.',
  ]

  return {
    imported: importedSummary,
    skippedArticles,
    importedArticleCopies,
    details: {
      importedArticles: importedArticleDetails,
      skippedArticles: skippedArticleDetails,
      skippedCollections: visibleSkippedCollections,
      audioNeedsReimport,
      logs,
      failedItems: [],
    },
  }
}

function summarizeBackup(input: {
  articles: unknown[]
  paragraphs: unknown[]
  annotations: unknown[]
  notes: unknown[]
  notebooks: unknown[]
  folders: unknown[]
  tags: Array<{ type: 'article' | 'note' }>
  audioAssets: unknown[]
  includesSettings: boolean
}): BackupSummary {
  return {
    articles: input.articles.length,
    paragraphs: input.paragraphs.length,
    annotations: input.annotations.length,
    notes: input.notes.length,
    notebooks: input.notebooks.length,
    folders: input.folders.length,
    articleTags: input.tags.filter((tag) => tag.type === 'article').length,
    noteTags: input.tags.filter((tag) => tag.type === 'note').length,
    audioAssets: input.audioAssets.length,
    includesSettings: input.includesSettings,
  }
}


