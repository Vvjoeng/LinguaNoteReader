export type View =
  | { name: 'articles' }
  | { name: 'new' }
  | { name: 'preview'; draft: ParsedArticle }
  | { name: 'reader'; articleId: string; focusParagraphId?: string; focusQuery?: string; focusToken?: number }
  | { name: 'manageParagraphs'; articleId: string }
  | { name: 'articleDetails'; articleId: string; from?: 'articles' | 'reader' }
  | { name: 'articleDetailsPage'; articleId: string; from?: 'articles' | 'reader' }
  | { name: 'notebooks' }
  | { name: 'settings' }

export type ParagraphDraft = {
  id: string
  text: string
}

export type ParsedArticle = {
  title: string
  author?: string
  source?: string
  folderId?: string
  tagIds: string[]
  rawText: string
  paragraphs: ParagraphDraft[]
}

export type Article = {
  id: string
  title: string
  slug?: string
  author?: string
  source?: string
  folderId?: string
  tagIds: string[]
  isFavorite: boolean
  isArchived: boolean
  rawText: string
  contentHash: string
  createdAt: string
  updatedAt: string
  lastReadAt?: string
  lastReadParagraphIndex?: number
  deletedAt?: string
}

export type Paragraph = {
  id: string
  articleId: string
  orderIndex: number
  text: string
  chineseNote?: string
  isLocked: boolean
  createdAt: string
  updatedAt: string
  deletedAt?: string
}

export type AnnotationType = 'highlight' | 'underline' | 'comment'

export type Annotation = {
  id: string
  articleId: string
  paragraphId: string
  type: AnnotationType
  selectedText: string
  startOffset: number
  endOffset: number
  colorName?: string
  colorHex?: string
  underlineStyle?: 'single' | 'wavy' | 'dotted'
  commentText?: string
  needsReview?: boolean
  createdAt: string
  updatedAt: string
  deletedAt?: string
}

export type Note = {
  id: string
  articleId?: string
  paragraphId?: string
  annotationId?: string
  selectedText: string
  startOffset?: number
  endOffset?: number
  userNote?: string
  tagIds: string[]
  isFavorite: boolean
  originalStatus: 'available' | 'paragraph-edited' | 'paragraph-deleted' | 'annotation-deleted'
  createdAt: string
  updatedAt: string
  deletedAt?: string
}

export type Notebook = {
  id: string
  name: string
  description?: string
  colorHex: string
  icon: string
  initials?: string
  isPinned: boolean
  createdAt: string
  updatedAt: string
  deletedAt?: string
}

export type NoteNotebook = {
  id: string
  noteId: string
  notebookId: string
  createdAt: string
}

export type Tag = {
  id: string
  type: 'article' | 'note'
  name: string
  colorHex: string
  isPinned?: boolean
  createdAt: string
  updatedAt: string
  deletedAt?: string
}

export type Folder = {
  id: string
  name: string
  colorHex?: string
  coverStyle?: 'spine' | 'label' | 'grid' | 'wash'
  isFavorite?: boolean
  createdAt: string
  updatedAt: string
  deletedAt?: string
}

export type AppSettings = {
  id: 'default'
  language: 'en' | 'zh-CN'
  themeName: string
  readingBackgroundColor: string
  readerTextColor: string
  accentColor: string
  interfaceFontFamily: string
  englishFontFamily: string
  chineseFontFamily: string
  headingFontFamily: string
  bodyFontSize: number
  lineHeight: number
  paragraphSpacing: number
  defaultChineseNoteVisible: boolean
  defaultPlaybackSpeed: 1 | 1.25 | 1.5 | 2
  highlightColors?: AnnotationColor[]
  underlineColors?: AnnotationColor[]
  defaultHighlightColorId?: string
  defaultUnderlineColorId?: string
  highlightOpacity?: number
  underlineThickness?: number
  updatedAt: string
}

export type AnnotationColor = {
  id: string
  name: string
  hex: string
}

export type SavedTheme = {
  id: string
  name: string
  readingBackgroundColor: string
  readerTextColor: string
  accentColor: string
  createdAt: string
  updatedAt: string
}

export type AudioAsset = {
  id: string
  articleId: string
  paragraphId?: string
  paragraphIndex?: number
  kind: 'full_article' | 'paragraph'
  audioType?: 'full' | 'paragraph'
  originalFileName: string
  storedFileName: string
  filePath?: string
  localUri: string
  mimeType: string
  size?: number
  durationSeconds?: number
  note?: string
  isPossiblyMismatched?: boolean
  needsReimport?: boolean
  createdAt: string
  updatedAt: string
  deletedAt?: string
}

export type BackupRecord = {
  id: string
  provider: 'local' | 'onedrive'
  fileName: string
  fileUri?: string
  status: 'success' | 'failed'
  summary: BackupSummary
  createdAt: string
}

export type ExportRecord = {
  id: string
  kind: 'article_markdown' | 'notebook_markdown' | 'full_json'
  target: 'local' | 'onedrive'
  fileName: string
  fileUri?: string
  status: 'success' | 'failed'
  createdAt: string
}

export type ReadingProgress = {
  id: string
  articleId: string
  paragraphIndex: number
  updatedAt: string
}

export type BackupSummary = {
  articles: number
  paragraphs: number
  annotations: number
  notes: number
  notebooks: number
  folders: number
  articleTags: number
  noteTags: number
  audioAssets: number
  includesSettings: boolean
}

export type BackupPayload = {
  app: 'LinguaNote Reader'
  version: 1
  exportedAt: string
  summary: BackupSummary
  data: {
    articles: Article[]
    paragraphs: Paragraph[]
    annotations: Annotation[]
    notes: Note[]
    notebooks: Notebook[]
    noteNotebooks: NoteNotebook[]
    folders: Folder[]
    tags: Tag[]
    settings: AppSettings[]
    audioAssets: AudioAsset[]
    backupRecords: BackupRecord[]
    exportRecords: ExportRecord[]
    readingProgress: ReadingProgress[]
  }
}

export type RestorePreview = {
  imported: BackupSummary
  skipped: {
    articles: number
    paragraphs: number
    annotations: number
    notes: number
    notebooks: number
    folders: number
    tags: number
    audioAssets: number
    noteNotebookLinks: number
  }
  renamedArticleCopies: number
  willOverwriteSettings: boolean
  details: {
    importedArticles: Array<{ title: string; paragraphs: number; notes: number; annotations: number; audioAssets: number; willRename: boolean }>
    skippedArticles: Array<{ title: string; reason: 'duplicate_content' }>
    skippedCollections: Array<{ label: string; count: number; reason: 'already_exists' | 'missing_parent' }>
    audioNeedsReimport: Array<{ label: string; articleTitle: string }>
    logs: string[]
  }
}
export type RestoreResult = {
  imported: BackupSummary
  skippedArticles: number
  importedArticleCopies: number
  details: {
    importedArticles: Array<{ title: string; paragraphs: number; notes: number; annotations: number; audioAssets: number; renamedFrom?: string }>
    skippedArticles: Array<{ title: string; reason: 'duplicate_content' }>
    skippedCollections: Array<{ label: string; count: number; reason: 'already_exists' | 'missing_parent' }>
    audioNeedsReimport: Array<{ label: string; articleTitle: string }>
    logs: string[]
    failedItems: Array<{ label: string; reason: string }>
  }
}



