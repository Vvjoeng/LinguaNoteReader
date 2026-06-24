import Dexie, { type Table } from 'dexie'
import type {
  Annotation,
  AppSettings,
  Article,
  AudioAsset,
  BackupRecord,
  ExportRecord,
  Folder,
  Note,
  Notebook,
  NoteNotebook,
  Paragraph,
  ReadingProgress,
  Tag,
  SavedTheme,
} from './types'
import { defaultHighlightColors, defaultUnderlineColors } from './annotationStyles'
import { slugFromTitle, uniqueSlug } from './slug'

export const defaultChineseInterfaceFontFamily = '"PingFang SC", "Noto Sans SC", "Source Han Sans SC", "Microsoft YaHei UI", "Avenir Next", system-ui, sans-serif'
export const defaultEnglishInterfaceFontFamily = '"Iowan Old Style", "Palatino Linotype", Georgia, "Songti SC", "Noto Serif SC", serif'
export const legacyInterfaceFontFamily = 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", "PingFang SC", sans-serif'
export const legacyQuietInterfaceFontFamily = '"Avenir Next", Optima, "SF Pro Text", "PingFang SC", "Microsoft YaHei UI", "Noto Sans SC", sans-serif'
const legacyInterfaceFontFamilies = [
  '"Kaiti SC", "STKaiti", KaiTi, "LXGW WenKai", "Iowan Old Style", "Palatino Linotype", "PingFang SC", "Microsoft YaHei UI", serif',
  legacyInterfaceFontFamily,
  legacyQuietInterfaceFontFamily,
  'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei UI", sans-serif',
  'Inter, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Microsoft YaHei", "PingFang SC", sans-serif',
  '"Noto Sans SC", "Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", system-ui, sans-serif',
  '-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif',
  'Georgia, "Times New Roman", "Noto Serif SC", "Songti SC", SimSun, serif',
  '"Iowan Old Style", "Palatino Linotype", "Songti SC", "Noto Serif SC", serif',
]
export const defaultInterfaceFontFamily = defaultChineseInterfaceFontFamily

export class LinguaNoteDatabase extends Dexie {
  articles!: Table<Article, string>
  paragraphs!: Table<Paragraph, string>
  annotations!: Table<Annotation, string>
  notes!: Table<Note, string>
  notebooks!: Table<Notebook, string>
  noteNotebooks!: Table<NoteNotebook, string>
  folders!: Table<Folder, string>
  tags!: Table<Tag, string>
  settings!: Table<AppSettings, string>
  audioAssets!: Table<AudioAsset, string>
  backupRecords!: Table<BackupRecord, string>
  exportRecords!: Table<ExportRecord, string>
  readingProgress!: Table<ReadingProgress, string>
  savedThemes!: Table<SavedTheme, string>

  constructor() {
    super('linguanote-reader')
    this.version(1).stores({
      articles: 'id, title, folderId, isFavorite, isArchived, lastReadAt, deletedAt, contentHash',
      paragraphs: 'id, articleId, orderIndex, deletedAt',
      annotations: 'id, articleId, paragraphId, type, deletedAt',
      notes: 'id, articleId, paragraphId, annotationId, isFavorite, updatedAt, deletedAt',
      notebooks: 'id, name, isPinned, updatedAt, deletedAt',
      noteNotebooks: 'id, noteId, notebookId',
      folders: 'id, name, deletedAt',
      tags: 'id, type, name, deletedAt',
      settings: 'id',
    })
    this.version(2).stores({
      articles: 'id, title, folderId, isFavorite, isArchived, lastReadAt, deletedAt, contentHash',
      paragraphs: 'id, articleId, orderIndex, deletedAt',
      annotations: 'id, articleId, paragraphId, type, deletedAt',
      notes: 'id, articleId, paragraphId, annotationId, isFavorite, updatedAt, deletedAt',
      notebooks: 'id, name, isPinned, updatedAt, deletedAt',
      noteNotebooks: 'id, noteId, notebookId',
      folders: 'id, name, deletedAt',
      tags: 'id, type, name, deletedAt',
      settings: 'id',
      audioAssets: 'id, articleId, paragraphId, kind, deletedAt',
      backupRecords: 'id, provider, status, createdAt',
      exportRecords: 'id, kind, target, status, createdAt',
      readingProgress: 'id, articleId, updatedAt',
    })
    this.version(3).stores({
      articles: 'id, title, folderId, isFavorite, isArchived, lastReadAt, deletedAt, contentHash', paragraphs: 'id, articleId, orderIndex, deletedAt', annotations: 'id, articleId, paragraphId, type, deletedAt', notes: 'id, articleId, paragraphId, annotationId, isFavorite, updatedAt, deletedAt', notebooks: 'id, name, isPinned, updatedAt, deletedAt', noteNotebooks: 'id, noteId, notebookId', folders: 'id, name, deletedAt', tags: 'id, type, name, deletedAt', settings: 'id', audioAssets: 'id, articleId, paragraphId, kind, deletedAt', backupRecords: 'id, provider, status, createdAt', exportRecords: 'id, kind, target, status, createdAt', readingProgress: 'id, articleId, updatedAt', savedThemes: 'id, name, updatedAt'
    })
  }
}

export const db = new LinguaNoteDatabase()

export function nowIso() {
  return new Date().toISOString()
}

export function createId(prefix: string) {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomUUID().slice(0, 8)}`
}

export async function ensureSeedData() {
  const timestamp = nowIso()
  const settings = await db.settings.get('default')
  if (!settings) {
    await db.settings.put({
      id: 'default',
      language: 'en',
      themeName: 'Quiet Paper',
      readingBackgroundColor: '#F7F2E8',
      readerTextColor: '#2C2A25',
      accentColor: '#6D7F5F',
      interfaceFontFamily: defaultInterfaceFontFamily,
      englishFontFamily: 'Georgia, Times New Roman, serif',
      chineseFontFamily: 'system-ui, sans-serif',
      headingFontFamily: 'Georgia, Times New Roman, serif',
      bodyFontSize: 18,
      lineHeight: 1.72,
      paragraphSpacing: 22,
      defaultChineseNoteVisible: false,
      defaultPlaybackSpeed: 1,
      highlightColors: defaultHighlightColors,
      underlineColors: defaultUnderlineColors,
      defaultHighlightColorId: defaultHighlightColors[0].id,
      defaultUnderlineColorId: defaultUnderlineColors[0].id,
      highlightOpacity: 0.58,
      underlineThickness: 2,
      updatedAt: timestamp,
    })
  } else if (!settings.interfaceFontFamily || legacyInterfaceFontFamilies.includes(settings.interfaceFontFamily) || !settings.highlightColors || !settings.underlineColors) {
    await db.settings.put({
      ...settings,
      interfaceFontFamily: !settings.interfaceFontFamily || legacyInterfaceFontFamilies.includes(settings.interfaceFontFamily) ? defaultInterfaceFontFamily : settings.interfaceFontFamily,
      highlightColors: settings.highlightColors?.length ? settings.highlightColors : defaultHighlightColors,
      underlineColors: settings.underlineColors?.length ? settings.underlineColors : defaultUnderlineColors,
      defaultHighlightColorId: settings.defaultHighlightColorId || defaultHighlightColors[0].id,
      defaultUnderlineColorId: settings.defaultUnderlineColorId || defaultUnderlineColors[0].id,
      highlightOpacity: settings.highlightOpacity ?? 0.58,
      underlineThickness: settings.underlineThickness ?? 2,
      updatedAt: timestamp,
    })
  }

  const unfiled = await db.folders.get('folder_unfiled')
  if (!unfiled) {
    await db.folders.put({
      id: 'folder_unfiled',
      name: 'Unfiled',
      colorHex: '#BCCBD3',
      coverStyle: 'label',
      createdAt: timestamp,
      updatedAt: timestamp,
    })
  }

  const notebookCount = await db.notebooks.count()
  if (notebookCount === 0) {
    await db.notebooks.bulkPut([
      {
        id: 'notebook_magazine',
        name: 'Magazine Expressions',
        description: 'Useful phrases and article-style expressions.',
        colorHex: '#DDBB6C',
        icon: 'article',
        isPinned: true,
        createdAt: timestamp,
        updatedAt: timestamp,
      },
      {
        id: 'notebook_audio',
        name: 'Audio Hard Words',
        description: 'Words I can read but cannot recognize in audio.',
        colorHex: '#8FA985',
        icon: 'audio',
        isPinned: true,
        createdAt: timestamp,
        updatedAt: timestamp,
      },
      {
        id: 'notebook_sentences',
        name: 'Good Sentences',
        description: 'Sentences worth reusing in writing.',
        colorHex: '#9BAEC8',
        icon: 'sentence',
        isPinned: false,
        createdAt: timestamp,
        updatedAt: timestamp,
      },
    ])
  } else {
    const legacyIconMap: Record<string, string> = {
      'book-open': 'article',
      headphones: 'audio',
      'pen-line': 'sentence',
      'notebook-tabs': 'sentence',
    }
    const notebooks = await db.notebooks.toArray()
    await Promise.all(notebooks.map((notebook) => {
      const icon = legacyIconMap[notebook.icon]
      return icon ? db.notebooks.update(notebook.id, { icon, updatedAt: timestamp }) : Promise.resolve()
    }))
  }

  const articleRows = await db.articles.toArray()
  const usedSlugs = new Set(articleRows.map((article) => article.slug).filter(Boolean) as string[])
  await Promise.all(articleRows.map((article) => {
    if (article.slug) return Promise.resolve()
    const slug = uniqueSlug(slugFromTitle(article.title), usedSlugs)
    usedSlugs.add(slug)
    return db.articles.update(article.id, { slug, updatedAt: article.updatedAt || timestamp })
  }))
}

export async function getArticleBundle(articleId: string) {
  const [article, paragraphs, annotations, audioAssets, progress] = await Promise.all([
    db.articles.get(articleId),
    db.paragraphs.where('articleId').equals(articleId).sortBy('orderIndex'),
    db.annotations.where('articleId').equals(articleId).toArray(),
    db.audioAssets.where('articleId').equals(articleId).toArray(),
    db.readingProgress.where('articleId').equals(articleId).first(),
  ])
  return {
    article,
    paragraphs: paragraphs.filter((item) => !item.deletedAt),
    annotations: annotations.filter((item) => !item.deletedAt),
    audioAssets: audioAssets.filter((item) => !item.deletedAt),
    progress,
  }
}





