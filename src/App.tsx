import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import {
  Archive,
  ArrowDown,
  ArrowUp,
  BookMarked,
  BookOpen,
  BookText,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  CaseSensitive,
  Download,
  Folder as FolderIcon,
  Globe2,
  GraduationCap,
  HardDrive,
  Headphones,
  Highlighter,
  Home,
  Languages,
  PenTool,
  Quote,
  MessageSquare,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  NotebookTabs,
  Pause,
  Pencil,
  Play,
  Plus,
  Save,
  Search,
  Settings,
  ScrollText,
  Star,
  Tags,
  Trash2,
  TriangleAlert,
  Underline,
  Volume2,
  WholeWord,
  X,
} from 'lucide-react'
import './styles/tokens.css'
import './App.css'
import './styles/modules/base-pages.css'
import './styles/modules/controls.css'
import './styles/modules/drawers.css'
import './styles/modules/reader.css'
import './styles/modules/settings.css'
import './styles/modules/articles.css'
import './styles/modules/article-editor.css'
import './styles/modules/folder-editor.css'
import './styles/modules/search.css'
import './styles/modules/notebooks.css'
import './styles/modules/navigation.css'
import { createId, defaultChineseInterfaceFontFamily, defaultEnglishInterfaceFontFamily, ensureSeedData, db, getArticleBundle, nowIso } from './lib/db'
import { parseArticleText, saveParsedArticle } from './lib/articleService'
import { deleteAnnotation, saveAnnotationDraft, updateAnnotation } from './lib/annotationService'
import { annotationStyleSettings } from './lib/annotationStyles'
import { deleteAudioAsset, deleteAudioAssetsForArticle, saveAudioAsset, updateAudioNote } from './lib/audioService'
import { deleteParagraph, editLockedParagraph, insertParagraph, moveParagraph, updateParagraphChineseNote } from './lib/paragraphService'
import { exportLocalBackup, parseBackupJson, previewRestoreFromBackupPayload, restoreFromBackupPayload } from './lib/backupService'
import { exportArticleMarkdown, exportNotesMarkdown } from './lib/exportService'
import type { Annotation, AppSettings, Article, AudioAsset, BackupPayload, BackupRecord, BackupSummary, ExportRecord, RestorePreview, SavedTheme, Folder, Notebook, Note, NoteNotebook, ParsedArticle, Paragraph, RestoreResult, Tag, View } from './lib/types'

type ArticleCardStats = {
  noteCount: number
  hasFullAudio: boolean
  paragraphAudioCount: number
}

type ThemePreset = Pick<AppSettings, 'themeName' | 'readingBackgroundColor' | 'readerTextColor' | 'accentColor'>

const themePresets: ThemePreset[] = [
  { themeName: 'Quiet Paper', readingBackgroundColor: '#F7F2E8', readerTextColor: '#2C2A25', accentColor: '#6D7F5F' },
  { themeName: 'Modern Minimal', readingBackgroundColor: '#F8FAFC', readerTextColor: '#1F2937', accentColor: '#0F766E' },
  { themeName: 'Academic Archive', readingBackgroundColor: '#F3F0E7', readerTextColor: '#302D28', accentColor: '#7C5D3C' },
  { themeName: 'Warm Notebook', readingBackgroundColor: '#FFF7EB', readerTextColor: '#3B3028', accentColor: '#B85C38' },
]

type InterfaceFontOption = {
  label: [string, string]
  value: string
  languages: AppSettings['language'][]
}

const interfaceFontOptions: InterfaceFontOption[] = [
  {
    label: ['Newspaper Serif', '书报宋体'],
    value: '"Songti SC", SimSun, "Noto Serif SC", "Source Han Serif SC", Georgia, "Times New Roman", serif',
    languages: ['zh-CN'],
  },
  {
    label: ['Soft Rounded', '文艺圆黑'],
    value: '"Yuanti SC", "Hiragino Sans GB", "PingFang SC", "Noto Sans SC", "Avenir Next", "Microsoft YaHei UI", sans-serif',
    languages: ['zh-CN'],
  },
  {
    label: ['Quiet Sans', '清爽黑体'],
    value: '"PingFang SC", "Noto Sans SC", "Source Han Sans SC", "Microsoft YaHei UI", "Avenir Next", system-ui, sans-serif',
    languages: ['zh-CN'],
  },
  {
    label: ['Apple Humanist', '苹果人文'],
    value: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif',
    languages: ['en'],
  },
  {
    label: ['Classic Serif', '西文衬线'],
    value: 'Georgia, "Times New Roman", "Noto Serif SC", "Songti SC", SimSun, serif',
    languages: ['en'],
  },
  {
    label: ['Soft Serif UI', '柔和衬线'],
    value: defaultEnglishInterfaceFontFamily,
    languages: ['en'],
  },
]

function interfaceFontLabel(option: InterfaceFontOption, t: UiText) {
  return t(option.label[0], option.label[1])
}

function interfaceFontOptionsForLanguage(language: AppSettings['language']) {
  return interfaceFontOptions.filter((option) => option.languages.includes(language))
}

function defaultInterfaceFontForLanguage(language: AppSettings['language']) {
  return language === 'zh-CN' ? defaultChineseInterfaceFontFamily : defaultEnglishInterfaceFontFamily
}

function normalizeHexColor(value: string) {
  const trimmed = value.trim()
  const withHash = trimmed.startsWith('#') ? trimmed : `#${trimmed}`
  return /^#[0-9a-fA-F]{6}$/.test(withHash) ? withHash.toUpperCase() : undefined
}

function ColorHexField({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  const t = useUiText()
  const [textValue, setTextValue] = useState(value.toUpperCase())

  useEffect(() => {
    setTextValue(value.toUpperCase())
  }, [value])

  const normalized = normalizeHexColor(textValue)
  const isInvalid = textValue.trim().length > 0 && !normalized

  return (
    <label className="color-hex-field">
      <span>{label}</span>
      <div>
        <input aria-label={`${label} ${t('color picker', '色块')}`} type="color" value={value} onChange={(event) => onChange(event.target.value.toUpperCase())} />
        <input
          aria-label={`${label} ${t('hex value', '色号')}`}
          className={isInvalid ? 'invalid' : undefined}
          value={textValue}
          onBlur={() => normalized ? setTextValue(normalized) : setTextValue(value.toUpperCase())}
          onChange={(event) => {
            const nextText = event.target.value
            setTextValue(nextText)
            const nextColor = normalizeHexColor(nextText)
            if (nextColor) onChange(nextColor)
          }}
          placeholder="#F0D2D3"
        />
      </div>
      {isInvalid && <small>{t('Use a 6-digit hex color, for example #F0D2D3.', '请输入 6 位色号，例如 #F0D2D3。')}</small>}
    </label>
  )
}

type StorageSummary = {
  articles: number
  paragraphs: number
  notes: number
  annotations: number
  notebooks: number
  folders: number
  tags: number
  audioAssets: number
  backupRecords: number
  exportRecords: number
}

type SettingsPage =
  | 'home'
  | 'account'
  | 'appearance'
  | 'typography'
  | 'reading'
  | 'audio'
  | 'backup'
  | 'export'
  | 'data'
  | 'language'
  | 'tags'
  | 'folders'
  | 'storage'
  | 'about'

const LanguageContext = createContext<AppSettings['language']>('en')

function useUiText() {
  const language = useContext(LanguageContext)
  return (english: string, chinese: string) => language === 'zh-CN' ? chinese : english
}

type UiText = ReturnType<typeof useUiText>

const notebookIconCatalog = [
  { id: 'vocabulary', label: ['Vocabulary', '词汇'], icon: WholeWord },
  { id: 'phrase', label: ['Phrases', '短语'], icon: Quote },
  { id: 'sentence', label: ['Sentences', '句子'], icon: BookText },
  { id: 'audio', label: ['Listening', '听力'], icon: Headphones },
  { id: 'writing', label: ['Writing', '写作'], icon: PenTool },
  { id: 'article', label: ['Magazine', '杂志'], icon: BookMarked },
  { id: 'culture', label: ['Culture', '文化'], icon: Globe2 },
  { id: 'law', label: ['Legal', '法律'], icon: ScrollText },
  { id: 'exam', label: ['Exam', '考试'], icon: GraduationCap },
  { id: 'mistake', label: ['Mistakes', '错题'], icon: TriangleAlert },
  { id: 'favorite', label: ['Favorite', '收藏'], icon: Star },
  { id: 'custom', label: ['Custom', '自定义'], icon: CaseSensitive },
] as const

type NotebookIconId = typeof notebookIconCatalog[number]['id']

const notebookColorPresets = ['#DCC7D8', '#E7C8C3', '#F0D8CF', '#C9DCCF', '#BFD6CC', '#BFD4DF', '#C9D1E6', '#D8D8B8'] as const
const folderColorPresets = ['#D9BEB9', '#BCCBD3', '#BCD3CD', '#C9C1D8', '#D7D0A5', '#C9B8A8', '#B8C5A7', '#D8C6D4'] as const
const folderCoverStyles: Array<{ id: NonNullable<Folder['coverStyle']>; label: [string, string] }> = [
  { id: 'spine', label: ['Book spine', '书脊'] },
  { id: 'label', label: ['Paper label', '纸签'] },
  { id: 'grid', label: ['Notebook grid', '方格'] },
  { id: 'wash', label: ['Soft wash', '淡彩'] },
]

function notebookIconOption(icon: string | undefined) {
  if (icon === 'book-open') return notebookIconCatalog[5]
  if (icon === 'headphones') return notebookIconCatalog[3]
  if (icon === 'pen-line') return notebookIconCatalog[2]
  if (icon === 'notebook-tabs') return notebookIconCatalog[2]
  return notebookIconCatalog.find((item) => item.id === icon) || notebookIconCatalog[11]
}

function notebookInitials(notebook: Notebook, t: UiText) {
  return (notebook.initials || notebookDisplayName(notebook, t).trim().slice(0, 3) || 'N').toUpperCase()
}

function normalizeNotebookInitials(value: string) {
  return value.trim().slice(0, 3).toUpperCase()
}

function NotebookSignal({ notebook, compact = false }: { notebook: Notebook; compact?: boolean }) {
  const t = useUiText()
  const option = notebookIconOption(notebook.icon)
  const Icon = option.icon
  const showInitials = notebook.icon === 'custom' || Boolean(notebook.initials)
  return (
    <span
      className={compact ? 'notebook-signal compact' : 'notebook-signal'}
      style={{ '--notebook-color': notebook.colorHex } as CSSProperties}
      aria-hidden="true"
    >
      {showInitials ? <span>{notebookInitials(notebook, t)}</span> : <Icon />}
    </span>
  )
}

const systemNotebookLabels: Record<string, { name: [string, string]; description?: [string, string] }> = {
  notebook_magazine: {
    name: ['Magazine Expressions', '杂志表达'],
    description: ['Useful phrases and article-style expressions.', '适合积累文章、杂志和评论中的实用表达。'],
  },
  notebook_audio: {
    name: ['Audio Hard Words', '听力难词'],
    description: ['Words I can read but cannot recognize in audio.', '看得懂但听不出来的词和表达。'],
  },
  notebook_sentences: {
    name: ['Good Sentences', '好句摘录'],
    description: ['Sentences worth reusing in writing.', '值得在写作中复用的句子。'],
  },
}

function notebookDisplayName(notebook: Notebook, t: UiText) {
  const label = systemNotebookLabels[notebook.id]?.name
  return label && notebook.name === label[0] ? t(label[0], label[1]) : notebook.name
}

function notebookDisplayDescription(notebook: Notebook, t: UiText) {
  const label = systemNotebookLabels[notebook.id]?.description
  return label && notebook.description === label[0] ? t(label[0], label[1]) : notebook.description
}

function folderDisplayName(folder: Folder | undefined, t: UiText) {
  if (!folder || folder.id === 'folder_unfiled') return t('Unfiled', '未分类')
  return folder.name
}

function folderDisplayColor(folder: Folder | undefined) {
  return folder?.colorHex || (folder?.id === 'folder_unfiled' ? '#BCCBD3' : '#D9BEB9')
}

function folderDisplayCoverStyle(folder: Folder | undefined): NonNullable<Folder['coverStyle']> {
  return folder?.coverStyle || (folder?.id === 'folder_unfiled' ? 'label' : 'spine')
}

function noteOriginalStatusLabel(status: Note['originalStatus'], t: UiText) {
  if (status === 'available') return t('Available', '可用')
  if (status === 'paragraph-edited') return t('Paragraph edited', '原段落已编辑')
  if (status === 'paragraph-deleted') return t('Paragraph deleted', '原段落已删除')
  return t('Annotation deleted', '原标注已删除')
}

function annotationColorLabel(name: string, t: UiText) {
  const chineseNames: Record<string, string> = {
    'Quiet Gold': '静谧金',
    Sage: '鼠尾草',
    'Mist Blue': '雾蓝',
    'Ink Blue': '墨蓝',
    Terracotta: '陶土橘',
  }
  return t(name, chineseNames[name] || name)
}

function underlineStyleLabel(style: NonNullable<Annotation['underlineStyle']>, t: UiText) {
  if (style === 'single') return t('Single', '实线')
  if (style === 'wavy') return t('Wavy', '波浪线')
  return t('Dotted', '点线')
}

function annotationTypeLabel(type: Annotation['type'], t: UiText) {
  if (type === 'highlight') return t('Highlight', '高亮')
  if (type === 'underline') return t('Underline', '下划线')
  return t('Comment', '注释')
}

function UnderlineStyleSample({ style }: { style: NonNullable<Annotation['underlineStyle']> }) {
  return <span className={'underline-style-sample ' + style} aria-hidden="true">Aa</span>
}

function App() {
  const t = useUiText()
  const [view, setView] = useState<View>({ name: 'articles' })
  const [ready, setReady] = useState(false)
  const [language, setLanguage] = useState<AppSettings['language']>('en')
  const [settings, setSettings] = useState<AppSettings | undefined>()
  const [articles, setArticles] = useState<Article[]>([])
  const [tags, setTags] = useState<Tag[]>([])
  const [folders, setFolders] = useState<Folder[]>([])
  const [articleStats, setArticleStats] = useState<Record<string, ArticleCardStats>>({})

  async function refresh() {
    const [articleRows, noteRows, tagRows, folderRows, audioRows] = await Promise.all([
      db.articles.orderBy('lastReadAt').reverse().toArray(),
      db.notes.toArray(),
      db.tags.toArray(),
      db.folders.toArray(),
      db.audioAssets.toArray(),
    ])
    const activeArticles = articleRows.filter((item) => !item.deletedAt)
    const activeNotes = noteRows.filter((item) => !item.deletedAt)
    const activeAudio = audioRows.filter((item) => !item.deletedAt)
    const nextStats = Object.fromEntries(activeArticles.map((article) => {
      const articleAudio = activeAudio.filter((audio) => audio.articleId === article.id)
      return [article.id, {
        noteCount: activeNotes.filter((note) => note.articleId === article.id).length,
        hasFullAudio: articleAudio.some((audio) => audio.kind === 'full_article'),
        paragraphAudioCount: articleAudio.filter((audio) => audio.kind === 'paragraph').length,
      }]
    }))
    setArticles(activeArticles)
    setTags(tagRows.filter((item) => !item.deletedAt))
    setFolders(folderRows.filter((item) => !item.deletedAt))
    setArticleStats(nextStats)
  }

  useEffect(() => {
    ensureSeedData().then(async () => {
      const currentSettings = await db.settings.get('default')
      setSettings(currentSettings)
      setLanguage(currentSettings?.language || 'en')
      setReady(true)
      refresh()
    })
  }, [])

  const shellStyle = settings ? {
    '--interface-font': settings.interfaceFontFamily,
    '--app-accent': settings.accentColor,
  } as CSSProperties : undefined

  if (!ready) {
    return <LanguageContext.Provider value={language}><Shell view={view} setView={setView} style={shellStyle}><div className="empty-state">{t('Loading local notebook...', '正在打开本地笔记本...')}</div></Shell></LanguageContext.Provider>
  }

  return (
    <LanguageContext.Provider value={language}>
    <Shell view={view} setView={setView} style={shellStyle}>
      {view.name === 'articles' && (
        <ArticlesHome
          articles={articles}
          tags={tags}
          folders={folders}
          articleStats={articleStats}
          openArticle={(articleId, focusParagraphId, focusQuery) => setView({ name: 'reader', articleId, focusParagraphId, focusQuery, focusToken: Date.now() })}
          openDetails={(articleId) => setView({ name: 'articleDetails', articleId, from: 'articles' })}
          openEdit={(articleId) => setView({ name: 'articleDetailsPage', articleId, from: 'articles' })}
          onChanged={refresh}
        />
      )}
      {view.name === 'new' && <NewArticle onParsed={(draft) => setView({ name: 'preview', draft })} />}
      {view.name === 'preview' && (
        <ParsePreview
          draft={view.draft}
          onBack={() => setView({ name: 'new' })}
          onSaved={async (articleId) => {
            await refresh()
            setView({ name: 'reader', articleId })
          }}
        />
      )}
      {view.name === 'reader' && (
        <Reader
          articleId={view.articleId}
          focusParagraphId={view.focusParagraphId}
          focusQuery={view.focusQuery}
          focusToken={view.focusToken}
          onBack={async () => {
            await refresh()
            setView({ name: 'articles' })
          }}
          onManageParagraphs={() => setView({ name: 'manageParagraphs', articleId: view.articleId })}
          onArticleDetails={() => setView({ name: 'articleDetails', articleId: view.articleId, from: 'reader' })}
          onEditArticleDetails={() => setView({ name: 'articleDetailsPage', articleId: view.articleId, from: 'reader' })}
          onDeleted={async () => {
            await refresh()
            setView({ name: 'articles' })
          }}
        />
      )}
      {view.name === 'manageParagraphs' && (
        <ManageParagraphs
          articleId={view.articleId}
          onBack={() => setView({ name: 'reader', articleId: view.articleId })}
        />
      )}
      {view.name === 'articleDetails' && (
        <ArticleDetailsDrawer
          articleId={view.articleId}
          onClose={async () => {
            await refresh()
            setView(view.from === 'reader' ? { name: 'reader', articleId: view.articleId } : { name: 'articles' })
          }}
          onEdit={() => setView({ name: 'articleDetailsPage', articleId: view.articleId, from: view.from })}
        />
      )}
      {view.name === 'articleDetailsPage' && (
        <ArticleDetailsPage
          articleId={view.articleId}
          onBack={async () => {
            await refresh()
            setView({ name: 'articleDetails', articleId: view.articleId, from: view.from })
          }}
        />
      )}
      {view.name === 'notebooks' && <Notebooks openArticle={(articleId) => setView({ name: 'reader', articleId })} />}
      {view.name === 'settings' && <SettingsView onLanguageChanged={setLanguage} onSettingsChanged={setSettings} />}
    </Shell>
    </LanguageContext.Provider>
  )
}

function Shell({ children, view, setView, style }: { children: React.ReactNode; view: View; setView: (view: View) => void; style?: CSSProperties }) {
  const current = view.name
  const t = useUiText()
  return (
    <div className="app-shell" style={style}>
      <main className="screen">{children}</main>
      <nav className="bottom-nav" aria-label={t('Primary navigation', '主导航')}>
        <NavButton active={current === 'articles'} icon="articles" label={t('Articles', '文章')} onClick={() => setView({ name: 'articles' })} />
        <NavButton active={current === 'notebooks'} icon="notebooks" label={t('Notebooks', '笔记本')} onClick={() => setView({ name: 'notebooks' })} />
        <NavButton active={current === 'new' || current === 'preview'} icon="new" label={t('New', '新建')} onClick={() => setView({ name: 'new' })} />
        <NavButton active={current === 'settings'} icon="settings" label={t('Settings', '设置')} onClick={() => setView({ name: 'settings' })} />
      </nav>
    </div>
  )
}

type NavGlyphName = 'articles' | 'notebooks' | 'new' | 'settings'

function NavButton({ active, icon, label, onClick }: { active: boolean; icon: NavGlyphName; label: string; onClick: () => void }) {
  return (
    <button className={active ? 'nav-button active' : 'nav-button'} onClick={onClick}>
      <NavGlyph name={icon} />
      <span>{label}</span>
    </button>
  )
}

function NavGlyph({ name }: { name: NavGlyphName }) {
  if (name === 'articles') {
    return (
      <svg className="nav-glyph" viewBox="0 0 24 24" aria-hidden="true">
        <path className="nav-glyph-fill" d="M5 5.6c0-1 0.8-1.8 1.8-1.8h10.4c1 0 1.8 0.8 1.8 1.8v13.6l-3.3-1.9-3.7 2.1-3.7-2.1L5 19.2V5.6Z" />
        <path className="nav-glyph-line" d="M6.2 4.4h11.6c0.7 0 1.2 0.5 1.2 1.2v13.6l-3.3-1.9-3.7 2.1-3.7-2.1L5 19.2V5.6c0-0.7 0.5-1.2 1.2-1.2Z" />
        <path className="nav-glyph-line" d="M8.7 8.2h6.6M8.7 11.4h5" />
        <path className="nav-glyph-cut" d="M8.7 8.2h6.6M8.7 11.4h5" />
      </svg>
    )
  }
  if (name === 'notebooks') {
    return (
      <svg className="nav-glyph" viewBox="0 0 24 24" aria-hidden="true">
        <path className="nav-glyph-fill" d="M6 4.6c0-0.9 0.7-1.6 1.6-1.6h8.8c0.9 0 1.6 0.7 1.6 1.6v14.8c0 0.9-0.7 1.6-1.6 1.6H7.6C6.7 21 6 20.3 6 19.4V4.6Z" />
        <path className="nav-glyph-line" d="M7.4 3.5h9.2c0.8 0 1.4 0.6 1.4 1.4v14.2c0 0.8-0.6 1.4-1.4 1.4H7.4c-0.8 0-1.4-0.6-1.4-1.4V4.9c0-0.8 0.6-1.4 1.4-1.4Z" />
        <path className="nav-glyph-line" d="M9 3.5v17M11 7.2h4.3M11 10.2h3.2" />
        <path className="nav-glyph-cut" d="M9 3.5v17M11 7.2h4.3M11 10.2h3.2" />
      </svg>
    )
  }
  if (name === 'new') {
    return (
      <svg className="nav-glyph" viewBox="0 0 24 24" aria-hidden="true">
        <path className="nav-glyph-fill" d="M6.5 4h8.2L18 7.3v12.1c0 0.9-0.7 1.6-1.6 1.6H6.5c-0.9 0-1.6-0.7-1.6-1.6V5.6C4.9 4.7 5.6 4 6.5 4Z" />
        <path className="nav-glyph-line" d="M6.5 4h8.2L18 7.3v12.1c0 0.9-0.7 1.6-1.6 1.6H6.5c-0.9 0-1.6-0.7-1.6-1.6V5.6C4.9 4.7 5.6 4 6.5 4Z" />
        <path className="nav-glyph-line" d="M14.6 4.2v3.4h3.2M11.5 9.3v6.4M8.3 12.5h6.4" />
        <path className="nav-glyph-cut" d="M14.6 4.2v3.4h3.2M11.5 9.3v6.4M8.3 12.5h6.4" />
      </svg>
    )
  }
  return (
    <svg className="nav-glyph" viewBox="0 0 24 24" aria-hidden="true">
      <path className="nav-glyph-fill" d="M12 3.8 13.6 6l2.7-0.2 0.9 2.6 2.2 1.6-1.1 2.5 0.5 2.7-2.5 1.1-1.6 2.2-2.7-0.7-2.6 0.7-1.6-2.2-2.5-1.1 0.5-2.7L4.6 10l2.2-1.6 0.9-2.6 2.7 0.2L12 3.8Z" />
      <path className="nav-glyph-line" d="M12 3.8 13.6 6l2.7-0.2 0.9 2.6 2.2 1.6-1.1 2.5 0.5 2.7-2.5 1.1-1.6 2.2-2.7-0.7-2.6 0.7-1.6-2.2-2.5-1.1 0.5-2.7L4.6 10l2.2-1.6 0.9-2.6 2.7 0.2L12 3.8Z" />
      <circle className="nav-glyph-hole" cx="12" cy="12" r="3.1" />
      <circle className="nav-glyph-line" cx="12" cy="12" r="3.1" />
    </svg>
  )
}

function ArticlesHome({
  articles,
  tags,
  folders,
  articleStats,
  openArticle,
  openDetails,
  openEdit,
  onChanged,
}: {
  articles: Article[]
  tags: Tag[]
  folders: Folder[]
  articleStats: Record<string, ArticleCardStats>
  openArticle: (id: string, focusParagraphId?: string, focusQuery?: string) => void
  openDetails: (id: string) => void
  openEdit: (id: string) => void
  onChanged: () => void
}) {
  const t = useUiText()
  const [searchOpen, setSearchOpen] = useState(false)
  const [movingArticle, setMovingArticle] = useState<Article | null>(null)
  const [menuArticle, setMenuArticle] = useState<Article | null>(null)
  const [tagEditingArticle, setTagEditingArticle] = useState<Article | null>(null)
  const [mode, setMode] = useState<'active' | 'archived'>('active')
  const [libraryMode, setLibraryMode] = useState<'folders' | 'articles'>('folders')
  const [selectedFolderId, setSelectedFolderId] = useState<string>('all')
  const [selectedArticleIds, setSelectedArticleIds] = useState<Set<string>>(() => new Set())
  const [bulkMoveOpen, setBulkMoveOpen] = useState(false)
  const [folderManagerOpen, setFolderManagerOpen] = useState(false)
  const [newFolderName, setNewFolderName] = useState('')
  const [newFolderColor, setNewFolderColor] = useState('#D9BEB9')
  const [newFolderCoverStyle, setNewFolderCoverStyle] = useState<NonNullable<Folder['coverStyle']>>('spine')
  const [exportStatus, setExportStatus] = useState('')
  const sorted = useMemo(() => {
    return articles
      .filter((article) => mode === 'archived' ? article.isArchived : !article.isArchived)
      .filter((article) => selectedFolderId === 'all' || (article.folderId || 'folder_unfiled') === selectedFolderId)
      .sort((a, b) => Number(b.isFavorite) - Number(a.isFavorite) || (b.lastReadAt || '').localeCompare(a.lastReadAt || ''))
  }, [articles, mode, selectedFolderId])
  const tagById = useMemo(() => new Map(tags.map((tag) => [tag.id, tag])), [tags])
  const folderById = useMemo(() => new Map(folders.map((folder) => [folder.id, folder])), [folders])
  const selectedArticles = articles.filter((article) => selectedArticleIds.has(article.id))
  const visibleSelectedCount = sorted.filter((article) => selectedArticleIds.has(article.id)).length
  const activeArticles = articles.filter((article) => !article.isArchived)
  const folderOverview = useMemo(() => {
    const createStats = () => ({ active: 0, archived: 0, total: 0, favorite: 0, latestReadAt: '' })
    const all = createStats()
    const byFolder = new Map(folders.map((folder) => [folder.id, createStats()]))

    for (const article of articles) {
      const folderId = article.folderId || 'folder_unfiled'
      const targets = [all, byFolder.get(folderId)].filter(Boolean) as ReturnType<typeof createStats>[]
      for (const target of targets) {
        target.total += 1
        if (article.isArchived) {
          target.archived += 1
        } else {
          target.active += 1
        }
        if (article.isFavorite) target.favorite += 1
        if (article.lastReadAt && article.lastReadAt > target.latestReadAt) target.latestReadAt = article.lastReadAt
      }
    }

    return {
      all,
      folders: folders.map((folder) => ({ folder, stats: byFolder.get(folder.id) || createStats() })),
    }
  }, [articles, folders])
  const continueArticle = activeArticles.find((item) => item.lastReadAt) || activeArticles[0]
  const currentFolder = selectedFolderId === 'all' ? undefined : folderById.get(selectedFolderId)
  const currentFolderTitle = selectedFolderId === 'all' ? t('All Articles', '全部文章') : folderDisplayName(currentFolder, t)

  function openFolderArticles(folderId: string) {
    setSelectedFolderId(folderId)
    setLibraryMode('articles')
    setSelectedArticleIds(new Set())
  }

  async function toggleFavorite(article: Article) {
    await db.articles.update(article.id, { isFavorite: !article.isFavorite, updatedAt: nowIso() })
    await onChanged()
  }

  async function toggleArchived(article: Article) {
    await db.articles.update(article.id, { isArchived: !article.isArchived, updatedAt: nowIso() })
    await onChanged()
  }

  function openArticleMenuAction(action: 'details' | 'edit' | 'move' | 'tags' | 'favorite' | 'archive' | 'export' | 'delete', article: Article) {
    setMenuArticle(null)
    if (action === 'details') openDetails(article.id)
    if (action === 'edit') openEdit(article.id)
    if (action === 'move') setMovingArticle(article)
    if (action === 'tags') setTagEditingArticle(article)
    if (action === 'favorite') void toggleFavorite(article)
    if (action === 'archive') void toggleArchived(article)
    if (action === 'export') void exportFromCard(article)
    if (action === 'delete') void deleteArticle(article)
  }

  function toggleArticleSelection(articleId: string) {
    setSelectedArticleIds((current) => {
      const next = new Set(current)
      if (next.has(articleId)) {
        next.delete(articleId)
      } else {
        next.add(articleId)
      }
      return next
    })
  }

  function toggleVisibleSelection() {
    setSelectedArticleIds((current) => {
      const next = new Set(current)
      const allVisibleSelected = sorted.length > 0 && sorted.every((article) => next.has(article.id))
      for (const article of sorted) {
        if (allVisibleSelected) {
          next.delete(article.id)
        } else {
          next.add(article.id)
        }
      }
      return next
    })
  }

  async function archiveSelected(isArchived: boolean) {
    if (!selectedArticles.length) return
    const timestamp = nowIso()
    await db.transaction('rw', db.articles, async () => {
      await Promise.all(selectedArticles.map((article) => db.articles.update(article.id, { isArchived, updatedAt: timestamp })))
    })
    setSelectedArticleIds(new Set())
    await onChanged()
  }

  async function moveSelected(folderId: string) {
    if (!selectedArticles.length) return
    const timestamp = nowIso()
    await db.transaction('rw', db.articles, async () => {
      await Promise.all(selectedArticles.map((article) => db.articles.update(article.id, { folderId, updatedAt: timestamp })))
    })
    setBulkMoveOpen(false)
    setSelectedArticleIds(new Set())
    await onChanged()
  }

  async function createFolderFromLibrary() {
    const name = newFolderName.trim()
    if (!name) return
    const timestamp = nowIso()
    await db.folders.add({
      id: createId('folder'),
      name,
      colorHex: newFolderColor,
      coverStyle: newFolderCoverStyle,
      createdAt: timestamp,
      updatedAt: timestamp,
    })
    setNewFolderName('')
    await onChanged()
  }

  async function deleteSelectedArticles() {
    if (!selectedArticles.length) return
    if (!window.confirm(`Delete ${selectedArticles.length} selected article${selectedArticles.length === 1 ? '' : 's'}? Notes and annotations will be hidden with them.`)) return
    const timestamp = nowIso()
    await Promise.all(selectedArticles.map((article) => deleteAudioAssetsForArticle(article.id, timestamp)))
    await db.transaction('rw', db.articles, db.paragraphs, db.annotations, db.notes, async () => {
      for (const article of selectedArticles) {
        await db.articles.update(article.id, { deletedAt: timestamp, updatedAt: timestamp })
        const [paragraphs, annotations, notes] = await Promise.all([
          db.paragraphs.where('articleId').equals(article.id).toArray(),
          db.annotations.where('articleId').equals(article.id).toArray(),
          db.notes.where('articleId').equals(article.id).toArray(),
        ])
        await Promise.all([
          ...paragraphs.filter((item) => !item.deletedAt).map((item) => db.paragraphs.update(item.id, { deletedAt: timestamp, updatedAt: timestamp })),
          ...annotations.filter((item) => !item.deletedAt).map((item) => db.annotations.update(item.id, { deletedAt: timestamp, updatedAt: timestamp })),
          ...notes.filter((item) => !item.deletedAt).map((item) => db.notes.update(item.id, { deletedAt: timestamp, updatedAt: timestamp })),
        ])
      }
    })
    setSelectedArticleIds(new Set())
    await onChanged()
  }

  async function deleteArticle(article: Article) {
    if (!window.confirm(`Delete "${article.title}" from the library? Notes and annotations will be hidden with it.`)) return
    const timestamp = nowIso()
    await deleteAudioAssetsForArticle(article.id, timestamp)
    await db.transaction('rw', db.articles, db.paragraphs, db.annotations, db.notes, async () => {
      await db.articles.update(article.id, { deletedAt: timestamp, updatedAt: timestamp })
      const [paragraphs, annotations, notes] = await Promise.all([
        db.paragraphs.where('articleId').equals(article.id).toArray(),
        db.annotations.where('articleId').equals(article.id).toArray(),
        db.notes.where('articleId').equals(article.id).toArray(),
      ])
      await Promise.all([
        ...paragraphs.filter((item) => !item.deletedAt).map((item) => db.paragraphs.update(item.id, { deletedAt: timestamp, updatedAt: timestamp })),
        ...annotations.filter((item) => !item.deletedAt).map((item) => db.annotations.update(item.id, { deletedAt: timestamp, updatedAt: timestamp })),
        ...notes.filter((item) => !item.deletedAt).map((item) => db.notes.update(item.id, { deletedAt: timestamp, updatedAt: timestamp })),
      ])
    })
    await onChanged()
  }

  async function exportFromCard(article: Article) {
    try {
      const result = await exportArticleMarkdown(article.id)
      if (result.markdown) downloadTextFile(result.fileName, result.markdown, 'text/markdown')
      setExportStatus(`${t('Exported', '已导出')} ${result.fileName}.`)
    } catch (error) {
      setExportStatus(error instanceof Error ? error.message : t('Export failed.', '导出失败。'))
    }
  }

  return (
    <section className="articles-page">
      {libraryMode === 'folders' && (
        <>
      <header className="page-header">
        <div>
          <p className="eyebrow">{t('Offline library', '离线书库')}</p>
          <h1>{t('Articles', '文章')}</h1>
        </div>
        <button className="article-search-entry" aria-label={t('Search Library', '搜索书库')} onClick={() => setSearchOpen(true)}>
          <Search />
          <span>{t('Search Library', '搜索书库')}</span>
        </button>
      </header>

      {continueArticle ? (
        <button className="continue-card" onClick={() => openArticle(continueArticle.id)}>
          <span className="eyebrow">{t('Continue Reading', '继续阅读')}</span>
          <strong>{continueArticle.title}</strong>
          <span className="continue-progress-chip">{t('Paragraph', '段落')} {(continueArticle.lastReadParagraphIndex || 0) + 1}</span>
        </button>
      ) : (
        <div className="empty-state">
          <BookOpen />
          <strong>{t('No articles yet', '还没有文章')}</strong>
          <span>{t('Paste your first English article from the New tab.', '从“新建”页面粘贴第一篇英文文章。')}</span>
        </div>
      )}

      <section className="folder-shelf" aria-label={t('Article folders', '文章文件夹')}>
        <div className="folder-shelf-heading">
          <div className="folder-shelf-heading-copy">
            <span className="folder-shelf-kicker">{t('Reading shelf', '阅读书架')}</span>
            <h2>{t('Folder shelf', '文件夹书架')}</h2>
          </div>
          <button className="folder-shelf-create-button" aria-label={t('Create folder', '新建文件夹')} onClick={() => setFolderManagerOpen(true)}>
            <Plus />
            <span>{t('New', '新建')}</span>
          </button>
        </div>
        <div className="folder-shelf-list">
          <button
            className="folder-shelf-card cover-wash"
            style={{ '--folder-color': 'var(--app-accent, #D9BEB9)' } as CSSProperties}
            onClick={() => openFolderArticles('all')}
          >
            <span className="folder-shelf-cover"><BookText /></span>
            <span className="folder-shelf-main">
              <span className="folder-shelf-title">{t('All Articles', '全部文章')}</span>
              <span className="folder-shelf-meta">
                {folderOverview.all.active} {t('active', '进行中')} · {folderOverview.all.archived} {t('archived', '已归档')}
              </span>
            </span>
            <span className="folder-shelf-side">
              <strong>{folderOverview.all.total}</strong>
              <span>{t('articles', '篇文章')}</span>
            </span>
            <ChevronRight className="folder-shelf-arrow" />
          </button>
          {folderOverview.folders.map(({ folder, stats }) => (
            <button
              className={`folder-shelf-card cover-${folderDisplayCoverStyle(folder)}`}
              key={folder.id}
              style={{ '--folder-color': folderDisplayColor(folder) } as CSSProperties}
              onClick={() => openFolderArticles(folder.id)}
            >
              <span className="folder-shelf-cover"><FolderIcon /></span>
              <span className="folder-shelf-main">
                <span className="folder-shelf-title">{folderDisplayName(folder, t)}</span>
                <span className="folder-shelf-meta">
                  {stats.active} {t('active', '进行中')} · {stats.archived} {t('archived', '已归档')}
                  {stats.favorite > 0 ? ` · ${stats.favorite} ${t('favorite', '收藏')}` : ''}
                </span>
                {stats.latestReadAt && <span className="folder-shelf-date">{formatShortDateTime(stats.latestReadAt)}</span>}
              </span>
              <span className="folder-shelf-side">
                <strong>{stats.total}</strong>
                <span>{t('articles', '篇文章')}</span>
              </span>
              <ChevronRight className="folder-shelf-arrow" />
            </button>
          ))}
        </div>
      </section>
        </>
      )}

      {libraryMode === 'articles' && (
        <>
      <header className="folder-articles-header">
        <button className="folder-back-button" onClick={() => { setLibraryMode('folders'); setSelectedArticleIds(new Set()) }}>
          <ChevronLeft />
          <span>{t('Folders', '文件夹')}</span>
        </button>
        <button className="icon-button" aria-label={t('Search', '搜索')} onClick={() => setSearchOpen(true)}>
          <Search />
        </button>
      </header>
      <div className="folder-articles-title">
        <span className="eyebrow">{t('Current folder', '当前文件夹')}</span>
        <h1>{currentFolderTitle}</h1>
        <p>{sorted.length} {mode === 'active' ? t('active articles', '篇进行中文章') : t('archived articles', '篇已归档文章')}</p>
      </div>
      {exportStatus && <p className="hint export-status">{exportStatus}</p>}
      <div className="segmented compact-segmented">
        <button className={mode === 'active' ? 'active' : ''} onClick={() => setMode('active')}>{t('Active', '进行中')}</button>
        <button className={mode === 'archived' ? 'active' : ''} onClick={() => setMode('archived')}>{t('Archived', '已归档')}</button>
      </div>
      <div className="bulk-action-bar">
        <label className="bulk-select-toggle">
          <input type="checkbox" checked={sorted.length > 0 && visibleSelectedCount === sorted.length} onChange={toggleVisibleSelection} />
          <span>{selectedArticleIds.size ? `${selectedArticleIds.size} ${t('selected', '已选择')}` : t('Select articles', '选择文章')}</span>
        </label>
        {selectedArticleIds.size > 0 && (
          <div className="bulk-action-buttons">
            <button onClick={() => archiveSelected(mode === 'active')}>{mode === 'active' ? t('Archive', '归档') : t('Unarchive', '取消归档')}</button>
            <button onClick={() => setBulkMoveOpen(true)}>{t('Move', '移动')}</button>
            <button className="danger-text-button" onClick={deleteSelectedArticles}>{t('Delete', '删除')}</button>
            <button onClick={() => setSelectedArticleIds(new Set())}>{t('Clear', '清除')}</button>
          </div>
        )}
      </div>
      <div className="article-list">
        {sorted.length === 0 ? (
          <div className="empty-state">
            <Archive />
            <strong>{mode === 'active' ? t('No active articles', '没有进行中的文章') : t('No archived articles', '没有已归档文章')}</strong>
            <span>{mode === 'active' ? t('Paste an article from the New tab.', '可以从“新建”页粘贴文章。') : t('Archive articles from the active library.', '可从进行中的书库归档文章。')}</span>
          </div>
        ) : (
          sorted.map((article) => {
            const stats = articleStats[article.id] || { noteCount: 0, hasFullAudio: false, paragraphAudioCount: 0 }
            return (
            <article className={selectedArticleIds.has(article.id) ? 'article-card selected' : 'article-card'} key={article.id}>
              <label className="article-select-box" aria-label={`Select ${article.title}`}>
                <input type="checkbox" checked={selectedArticleIds.has(article.id)} onChange={() => toggleArticleSelection(article.id)} />
              </label>
              <button className="article-card-main" onClick={() => openArticle(article.id)}>
                <div>
                  <h2>{article.title}</h2>
                  <p>{article.source || article.author || folderDisplayName(folderById.get(article.folderId || 'folder_unfiled'), t)}</p>
                  <span className="folder-chip">
                    <FolderIcon />
                    {folderDisplayName(folderById.get(article.folderId || 'folder_unfiled'), t)}
                  </span>
                  {article.tagIds.length > 0 && (
                    <div className="tag-chip-row">
                      {article.tagIds.map((tagId) => {
                        const tag = tagById.get(tagId)
                        if (!tag) return null
                        return <TagChip tag={tag} key={tag.id} />
                      })}
                    </div>
                  )}
                </div>
                <div className="article-meta">
                  {article.isFavorite && <Star className="tiny-icon fill" />}
                  {article.isArchived && <Archive className="tiny-icon" />}
                  <span>{t('Paragraph', '段落')} {(article.lastReadParagraphIndex || 0) + 1}</span>
                  <span>{stats.noteCount} {t('notes', '条笔记')}</span>
                  {(stats.hasFullAudio || stats.paragraphAudioCount > 0) && (
                    <span>{stats.hasFullAudio ? t('Full audio', '全文音频') : `${stats.paragraphAudioCount} ${t('audio', '段音频')}`}</span>
                  )}
                  {article.lastReadAt && <span>{formatShortDateTime(article.lastReadAt)}</span>}
                </div>
              </button>
              <div className="article-actions">
                <button aria-label={`${article.isFavorite ? 'Unfavorite' : 'Favorite'} ${article.title}`} onClick={() => toggleFavorite(article)}>
                  <Star className={article.isFavorite ? 'tiny-icon fill' : 'tiny-icon'} />
                </button>
                <button aria-label={`${article.isArchived ? 'Unarchive' : 'Archive'} ${article.title}`} onClick={() => toggleArchived(article)}>
                  <Archive className="tiny-icon" />
                </button>
                <button aria-label={`Article menu for ${article.title}`} onClick={() => setMenuArticle(article)}>
                  <MoreHorizontal className="tiny-icon" />
                </button>
              </div>
            </article>
          )})
        )}
      </div>
        </>
      )}
      {searchOpen && (
        <SearchDrawer
          onClose={() => setSearchOpen(false)}
          onOpenArticle={(result, focusQuery) => {
            setSearchOpen(false)
            openArticle(result.articleId, result.paragraphId, focusQuery)
          }}
        />
      )}
      {movingArticle && (
        <MoveArticleDrawer
          article={movingArticle}
          folders={folders}
          onClose={() => setMovingArticle(null)}
          onMoved={async () => {
            setMovingArticle(null)
            await onChanged()
          }}
        />
      )}
      {tagEditingArticle && (
        <ArticleTagsDrawer
          article={tagEditingArticle}
          tags={tags.filter((tag) => tag.type === 'article')}
          onClose={() => setTagEditingArticle(null)}
          onSaved={async () => {
            setTagEditingArticle(null)
            await onChanged()
          }}
        />
      )}
      {menuArticle && (
        <ArticleCardMenuDrawer
          article={menuArticle}
          folderName={folderDisplayName(folderById.get(menuArticle.folderId || 'folder_unfiled'), t)}
          tags={menuArticle.tagIds.map((tagId) => tagById.get(tagId)).filter(Boolean) as Tag[]}
          onClose={() => setMenuArticle(null)}
          onAction={(action) => openArticleMenuAction(action, menuArticle)}
        />
      )}
      {bulkMoveOpen && (
        <BulkMoveArticlesDrawer
          count={selectedArticleIds.size}
          folders={folders}
          onClose={() => setBulkMoveOpen(false)}
          onMove={moveSelected}
        />
      )}
      {folderManagerOpen && (
        <FolderManagerDrawer
          newFolderName={newFolderName}
          setNewFolderName={setNewFolderName}
          newFolderColor={newFolderColor}
          setNewFolderColor={setNewFolderColor}
          newFolderCoverStyle={newFolderCoverStyle}
          setNewFolderCoverStyle={setNewFolderCoverStyle}
          onClose={() => setFolderManagerOpen(false)}
          onCreate={createFolderFromLibrary}
        />
      )}
    </section>
  )
}

type SearchResult = {
  id: string
  articleId: string
  title: string
  kind: 'Article' | 'Body' | 'Chinese Note' | 'Annotation' | 'Note'
  detail: string
  snippet: string
  paragraphId?: string
}

const recentSearchStorageKey = 'linguanote.recentSearches'

function readRecentSearches() {
  try {
    const parsed = JSON.parse(localStorage.getItem(recentSearchStorageKey) || '[]')
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string').slice(0, 8) : []
  } catch {
    return []
  }
}

function saveRecentSearches(searches: string[]) {
  try {
    localStorage.setItem(recentSearchStorageKey, JSON.stringify(searches.slice(0, 8)))
  } catch {
    // Local storage can be unavailable in restricted browser modes.
  }
}

function searchResultKindLabel(kind: SearchResult['kind'], t: UiText) {
  if (kind === 'Article') return t('Article', '文章')
  if (kind === 'Body') return t('Body', '正文')
  if (kind === 'Chinese Note') return t('Chinese Note', '中文注释')
  if (kind === 'Annotation') return t('Annotation', '标注')
  return t('Note', '笔记')
}

type ArticleMenuAction = 'details' | 'edit' | 'move' | 'tags' | 'favorite' | 'archive' | 'export' | 'delete'

function ArticleCardMenuDrawer({
  article,
  folderName,
  tags,
  onClose,
  onAction,
}: {
  article: Article
  folderName: string
  tags: Tag[]
  onClose: () => void
  onAction: (action: ArticleMenuAction) => void
}) {
  const t = useUiText()
  const tagSummary = tags.length ? tags.map((tag) => tag.name).join(', ') : t('No article tags', '暂无文章标签')

  return (
    <aside className="drawer-backdrop">
      <section className="note-drawer article-menu-drawer" aria-label={t('Article menu', '文章菜单')}>
        <header className="drawer-header">
          <div>
            <span className="drawer-handle" />
            <strong>{t('Article Menu', '文章菜单')}</strong>
          </div>
          <button className="icon-button" onClick={onClose} aria-label={t('Close', '关闭')}><X /></button>
        </header>

        <div className="article-menu-summary">
          <h2>{article.title}</h2>
          <p>{article.source || article.author || folderName}</p>
          <div>
            <span><FolderIcon />{folderName}</span>
            <span><Tags />{tagSummary}</span>
          </div>
        </div>

        <div className="reader-menu-actions article-menu-actions">
          <button onClick={() => onAction('details')}><BookOpen /><span>{t('View details', '查看详情')}</span></button>
          <button onClick={() => onAction('edit')}><Pencil /><span>{t('Rename / edit metadata', '重命名 / 编辑元数据')}</span></button>
          <button onClick={() => onAction('move')}><FolderIcon /><span>{t('Move folder', '移动文件夹')}</span></button>
          <button onClick={() => onAction('tags')}><Tags /><span>{t('Edit tags', '编辑标签')}</span></button>
          <button onClick={() => onAction('favorite')}><Star /><span>{article.isFavorite ? t('Unfavorite', '取消收藏') : t('Favorite', '收藏')}</span></button>
          <button onClick={() => onAction('archive')}><Archive /><span>{article.isArchived ? t('Unarchive', '取消归档') : t('Archive', '归档')}</span></button>
          <button onClick={() => onAction('export')}><Save /><span>{t('Export Markdown', '导出 Markdown')}</span></button>
          <button className="danger-menu-button" onClick={() => onAction('delete')}><Trash2 /><span>{t('Delete', '删除')}</span></button>
        </div>
      </section>
    </aside>
  )
}

function BulkMoveArticlesDrawer({
  count,
  folders,
  onClose,
  onMove,
}: {
  count: number
  folders: Folder[]
  onClose: () => void
  onMove: (folderId: string) => void
}) {
  const t = useUiText()
  const [folderId, setFolderId] = useState('folder_unfiled')

  return (
    <aside className="drawer-backdrop">
      <section className="note-drawer" aria-label="Move selected articles drawer">
        <header className="drawer-header">
          <div>
            <span className="drawer-handle" />
            <strong>{t('Move', '移动')} {count} {t('selected', '已选择')}</strong>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close"><X /></button>
        </header>
        <div className="folder-select-list">
          {folders.map((folder) => (
            <label className="folder-select-row" key={folder.id}>
              <input type="radio" name="bulk-article-folder" checked={folderId === folder.id} onChange={() => setFolderId(folder.id)} />
              <FolderIcon />
              <span>{folder.name}</span>
            </label>
          ))}
        </div>
        <button className="primary-button" onClick={() => onMove(folderId)}>{t('Move articles', '移动文章')}</button>
      </section>
    </aside>
  )
}

function FolderManagerDrawer({
  newFolderName,
  setNewFolderName,
  newFolderColor,
  setNewFolderColor,
  newFolderCoverStyle,
  setNewFolderCoverStyle,
  onClose,
  onCreate,
}: {
  newFolderName: string
  setNewFolderName: (value: string) => void
  newFolderColor: string
  setNewFolderColor: (value: string) => void
  newFolderCoverStyle: NonNullable<Folder['coverStyle']>
  setNewFolderCoverStyle: (value: NonNullable<Folder['coverStyle']>) => void
  onClose: () => void
  onCreate: () => void
}) {
  const t = useUiText()
  const normalizedNewFolderColor = normalizeHexColor(newFolderColor) || '#D9BEB9'
  return (
    <aside className="drawer-backdrop">
      <section className="note-drawer folder-manager-drawer" aria-label={t('Manage folders', '管理文件夹')}>
        <header className="drawer-header">
          <div>
            <span className="drawer-handle" />
            <strong>{t('Manage folders', '管理文件夹')}</strong>
            <p>{t('Create shelves for articles, then move articles from each card menu or bulk actions.', '为文章创建书架；之后可在卡片菜单或批量操作中移动文章。')}</p>
          </div>
          <button className="icon-button" onClick={onClose} aria-label={t('Close', '关闭')}><X /></button>
        </header>
        <div className="folder-create-row library-folder-create">
          <input
            aria-label={t('New folder name', '新文件夹名称')}
            placeholder={t('New folder', '新文件夹')}
            value={newFolderName}
            onChange={(event) => setNewFolderName(event.target.value)}
          />
        </div>
        <div className="folder-visual-editor">
          <div className={`folder-editor-preview cover-${newFolderCoverStyle}`} style={{ '--folder-color': normalizedNewFolderColor } as CSSProperties}>
            <span className="folder-editor-preview-cover"><FolderIcon /></span>
            <div>
              <span>{newFolderName.trim() || t('New folder', '新文件夹')}</span>
              <strong>{t('Cover', '封面')}</strong>
            </div>
          </div>
          <section className="folder-editor-panel">
            <div className="folder-editor-section-title">
              <strong>{t('Cover color', '封面颜色')}</strong>
            </div>
            <div className="folder-editor-color-board">
              <label className="folder-editor-color-field">
                <span className="folder-editor-current-color" style={{ background: normalizedNewFolderColor }} />
                <span className="folder-editor-color-copy">
                  <strong>{t('Cover color', '封面颜色')}</strong>
                  <input
                    aria-label={t('Cover color hex value', '封面颜色色号')}
                    value={newFolderColor.toUpperCase()}
                    onChange={(event) => {
                      const nextValue = event.target.value.toUpperCase()
                      setNewFolderColor(nextValue)
                    }}
                    onBlur={() => setNewFolderColor(normalizedNewFolderColor)}
                  />
                </span>
                <input type="color" value={normalizedNewFolderColor} onChange={(event) => setNewFolderColor(event.target.value.toUpperCase())} />
              </label>
              <div className="folder-cover-style-row folder-editor-style-row" aria-label={t('Cover style', '封面样式')}>
                {folderCoverStyles.map((style) => (
                  <button className={newFolderCoverStyle === style.id ? 'active' : ''} key={style.id} onClick={() => setNewFolderCoverStyle(style.id)}>
                    {t(style.label[0], style.label[1])}
                  </button>
                ))}
              </div>
            </div>
            <div className="folder-color-row folder-editor-color-row" aria-label={t('Cover color presets', '封面颜色预设')}>
              {folderColorPresets.map((color) => (
                <button className={normalizedNewFolderColor === color ? 'active' : ''} key={color} style={{ background: color }} onClick={() => setNewFolderColor(color)} aria-label={color} />
              ))}
            </div>
          </section>
        </div>
        <div className="folder-manager-actions">
          <button className="folder-manager-cancel-button" onClick={onClose}>{t('Cancel', '取消')}</button>
          <button className="folder-manager-confirm-button" disabled={!newFolderName.trim()} onClick={onCreate}>{t('Confirm', '确认')}</button>
        </div>
      </section>
    </aside>
  )
}

function MoveArticleDrawer({
  article,
  folders,
  onClose,
  onMoved,
}: {
  article: Article
  folders: Folder[]
  onClose: () => void
  onMoved: () => void
}) {
  const t = useUiText()
  const [folderId, setFolderId] = useState(article.folderId || 'folder_unfiled')

  async function move() {
    await db.articles.update(article.id, {
      folderId,
      updatedAt: nowIso(),
    })
    onMoved()
  }

  return (
    <aside className="drawer-backdrop">
      <section className="note-drawer" aria-label="Move article drawer">
        <header className="drawer-header">
          <div>
            <span className="drawer-handle" />
            <strong>{t('Move Article', '移动文章')}</strong>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close"><X /></button>
        </header>

        <blockquote>{article.title}</blockquote>

        <div className="folder-select-list">
          {folders.map((folder) => (
            <label className="folder-select-row" key={folder.id}>
              <input type="radio" name="article-folder" checked={folderId === folder.id} onChange={() => setFolderId(folder.id)} />
              <FolderIcon />
              <span>{folder.name}</span>
            </label>
          ))}
        </div>

        <button className="primary-button" onClick={move}>{t('Move article', '移动文章')}</button>
      </section>
    </aside>
  )
}

function SearchDrawer({ onClose, onOpenArticle }: { onClose: () => void; onOpenArticle: (result: SearchResult, focusQuery: string) => void }) {
  const t = useUiText()
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState<'all' | 'article' | 'body' | 'chinese' | 'annotation' | 'note'>('all')
  const [statusFilter, setStatusFilter] = useState<'active' | 'favorite' | 'archived'>('active')
  const [sort, setSort] = useState<'relevance' | 'updated' | 'read'>('relevance')
  const [resultView, setResultView] = useState<'items' | 'articles'>('items')
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [folderFilter, setFolderFilter] = useState('all')
  const [articleTagFilter, setArticleTagFilter] = useState('all')
  const [noteTagFilter, setNoteTagFilter] = useState('all')
  const [resultLimit, setResultLimit] = useState(30)
  const [recentSearches, setRecentSearches] = useState<string[]>(() => readRecentSearches())
  const [filterFolders, setFilterFolders] = useState<Folder[]>([])
  const [filterTags, setFilterTags] = useState<Tag[]>([])
  const [results, setResults] = useState<SearchResult[]>([])
  const articleFilterTags = filterTags.filter((tag) => tag.type === 'article')
  const noteFilterTags = filterTags.filter((tag) => tag.type === 'note')

  useEffect(() => {
    let cancelled = false
    async function runSearch() {
      const term = query.trim().toLowerCase()
      if (term.length < 2) {
        setResults([])
        return
      }

      const [articles, paragraphs, notes, annotations, folders, tags] = await Promise.all([
        db.articles.toArray(),
        db.paragraphs.toArray(),
        db.notes.toArray(),
        db.annotations.toArray(),
        db.folders.toArray(),
        db.tags.toArray(),
      ])
      if (cancelled) return

      setFilterFolders(folders.filter((folder) => !folder.deletedAt))
      setFilterTags(tags.filter((tag) => !tag.deletedAt))
      const activeArticles = articles.filter((article) => !article.deletedAt)
        .filter((article) => statusFilter === 'archived' ? article.isArchived : !article.isArchived)
        .filter((article) => statusFilter === 'favorite' ? article.isFavorite : true)
        .filter((article) => folderFilter === 'all' || (article.folderId || 'folder_unfiled') === folderFilter)
        .filter((article) => articleTagFilter === 'all' || article.tagIds.includes(articleTagFilter))
      const articleById = new Map(activeArticles.map((article) => [article.id, article]))
      const folderById = new Map(folders.filter((folder) => !folder.deletedAt).map((folder) => [folder.id, folder]))
      const tagById = new Map(tags.filter((tag) => !tag.deletedAt).map((tag) => [tag.id, tag]))
      const found: SearchResult[] = []

      for (const article of activeArticles) {
        const haystack = [article.title, article.source, article.author, folderById.get(article.folderId || 'folder_unfiled')?.name, ...article.tagIds.map((id) => tagById.get(id)?.name)].filter(Boolean).join(' ')
        if ((scope === 'all' || scope === 'article') && haystack.toLowerCase().includes(term)) {
          found.push({
            id: `article-${article.id}`,
            articleId: article.id,
            title: article.title,
            kind: 'Article',
            detail: article.source || article.author || t('Unfiled', '未分类'),
            snippet: makeSearchSnippet(haystack, term),
          })
        }
      }

      for (const paragraph of paragraphs.filter((item) => !item.deletedAt)) {
        const article = articleById.get(paragraph.articleId)
        if (!article) continue
        if ((scope === 'all' || scope === 'body') && paragraph.text.toLowerCase().includes(term)) {
        found.push({
          id: `paragraph-${paragraph.id}`,
          articleId: article.id,
          title: article.title,
          kind: 'Body',
          detail: `${t('Paragraph', '段落')} ${paragraph.orderIndex + 1}`,
          paragraphId: paragraph.id,
          snippet: makeSearchSnippet(paragraph.text, term),
        })
        }
        if ((scope === 'all' || scope === 'chinese') && paragraph.chineseNote?.toLowerCase().includes(term)) found.push({ id: `cn-${paragraph.id}`, articleId: article.id, title: article.title, kind: 'Chinese Note', detail: `${t('Paragraph', '段落')} ${paragraph.orderIndex + 1}`, snippet: makeSearchSnippet(paragraph.chineseNote, term), paragraphId: paragraph.id })
      }

      for (const annotation of annotations.filter((item) => !item.deletedAt)) {
        const article = articleById.get(annotation.articleId)
        const haystack = [annotation.selectedText, annotation.commentText].filter(Boolean).join(' ')
        if (article && (scope === 'all' || scope === 'annotation') && haystack.toLowerCase().includes(term)) found.push({ id: `annotation-${annotation.id}`, articleId: article.id, title: article.title, kind: 'Annotation', detail: annotation.type, snippet: makeSearchSnippet(haystack, term), paragraphId: annotation.paragraphId })
      }

      for (const note of notes.filter((item) => !item.deletedAt)) {
        if (!note.articleId) continue
        const article = articleById.get(note.articleId)
        const haystack = [note.selectedText, note.userNote].filter(Boolean).join(' ')
        if (!article || !(scope === 'all' || scope === 'note') || (noteTagFilter !== 'all' && !note.tagIds.includes(noteTagFilter)) || !haystack.toLowerCase().includes(term)) continue
        found.push({
          id: `note-${note.id}`,
          articleId: article.id,
          title: article.title,
          kind: 'Note',
          detail: note.originalStatus === 'available' ? t('Saved note', '已保存笔记') : noteOriginalStatusLabel(note.originalStatus, t),
          snippet: makeSearchSnippet(haystack, term), paragraphId: note.paragraphId,
        })
      }

      const ranked = found.sort((a, b) => {
        const articleA = articleById.get(a.articleId)
        const articleB = articleById.get(b.articleId)
        if (sort === 'updated') return (articleB?.updatedAt || '').localeCompare(articleA?.updatedAt || '')
        if (sort === 'read') return (articleB?.lastReadAt || '').localeCompare(articleA?.lastReadAt || '')
        const score = (result: SearchResult) => Number(result.title.toLowerCase().includes(term)) * 2 + Number(result.kind === 'Article')
        return score(b) - score(a)
      })
      setResults(ranked)
    }

    void runSearch()
    return () => {
      cancelled = true
    }
  }, [query, scope, sort, statusFilter, folderFilter, articleTagFilter, noteTagFilter, t])

  useEffect(() => {
    setResultLimit(30)
  }, [query, scope, sort, statusFilter, folderFilter, articleTagFilter, noteTagFilter])

  function rememberSearch(term: string) {
    const normalized = term.trim()
    if (normalized.length < 2) return
    const next = [normalized, ...recentSearches.filter((item) => item.toLowerCase() !== normalized.toLowerCase())].slice(0, 8)
    setRecentSearches(next)
    saveRecentSearches(next)
  }

  function clearFilters() {
    setScope('all')
    setStatusFilter('active')
    setSort('relevance')
    setFolderFilter('all')
    setArticleTagFilter('all')
    setNoteTagFilter('all')
  }

  const visibleResults = results.slice(0, resultLimit)
  const hasMoreResults = results.length > visibleResults.length
  const groupedResults = Array.from(visibleResults.reduce((groups, result) => {
    const current = groups.get(result.articleId) || { articleId: result.articleId, title: result.title, results: [] as SearchResult[] }
    current.results.push(result)
    groups.set(result.articleId, current)
    return groups
  }, new Map<string, { articleId: string; title: string; results: SearchResult[] }>()).values())
  const openSearchResult = (result: SearchResult) => {
    const term = query.trim()
    rememberSearch(term)
    onOpenArticle(result, term)
  }

  return (
    <aside className="drawer-backdrop">
      <section className="note-drawer search-library-drawer" aria-label={t('Search drawer', '搜索抽屉')}>
        <header className="drawer-header">
          <div>
            <span className="drawer-handle" />
            <strong>{t('Search articles, paragraphs, and notes', '搜索文章、段落和笔记')}</strong>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close"><X /></button>
        </header>

        <label className="search-field search-library-field">
          <Search />
          <input autoFocus value={query} placeholder={t('Search titles, body, translations, annotations, and notes', '搜索标题、正文、翻译、标注和笔记')} onChange={(event) => setQuery(event.target.value)} />
        </label>
        {recentSearches.length > 0 && (
          <div className="recent-search-row" aria-label={t('Recent searches', '最近搜索')}>
            <span>{t('Recent', '最近')}</span>
            {recentSearches.map((item) => <button key={item} onClick={() => setQuery(item)}>{item}</button>)}
            <button className="muted-search-button" onClick={() => { setRecentSearches([]); saveRecentSearches([]) }}>{t('Clear', '清除')}</button>
          </div>
        )}
        <div className="search-filter-stack">
          <label className="search-view-line">
            <span>{t('Scope', '范围')}</span>
            <select className="search-scope-select" value={scope} onChange={(event) => setScope(event.target.value as typeof scope)} aria-label={t('Search scope', '搜索范围')}>
              <option value="all">{t('All', '全部')}</option><option value="article">{t('Articles', '文章')}</option><option value="body">{t('Body', '正文')}</option><option value="chinese">{t('Chinese Notes', '中文注释')}</option><option value="annotation">{t('Annotations', '标注')}</option><option value="note">{t('Notes', '笔记')}</option>
            </select>
          </label>
          <div className="search-filter-line">
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)} aria-label={t('Article status', '文章状态')}><option value="active">{t('Active', '进行中')}</option><option value="favorite">{t('Favorites', '收藏')}</option><option value="archived">{t('Archived', '已归档')}</option></select>
            <select value={sort} onChange={(event) => setSort(event.target.value as typeof sort)} aria-label={t('Sort results', '结果排序')}><option value="relevance">{t('Relevance', '相关性')}</option><option value="updated">{t('Recently updated', '最近更新')}</option><option value="read">{t('Recently read', '最近阅读')}</option></select>
          </div>
        </div>

        <button className={advancedOpen ? 'search-advanced-toggle active' : 'search-advanced-toggle'} onClick={() => setAdvancedOpen((value) => !value)}>
          <span className="search-advanced-copy">
            <span>{t('More filters', '更多筛选')}</span>
            <small>{t('Folder, tags, and result layout', '文件夹、标签和结果视图')}</small>
          </span>
          <ChevronDown />
        </button>
        {advancedOpen && (
          <div className="search-advanced-panel">
            <div className="search-result-view-toggle" role="group" aria-label={t('Search result view', '搜索结果视图')}>
              <button className={resultView === 'items' ? 'active' : ''} onClick={() => setResultView('items')}>{t('By matched item', '按匹配项')}</button>
              <button className={resultView === 'articles' ? 'active' : ''} onClick={() => setResultView('articles')}>{t('Organize by article', '按文章整理')}</button>
            </div>
            <div className="search-filter-line">
              <select value={folderFilter} onChange={(event) => setFolderFilter(event.target.value)} aria-label={t('Folder', '文件夹')}><option value="all">{t('All folders', '全部文件夹')}</option>{filterFolders.map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}</select>
              <select value={articleTagFilter} onChange={(event) => setArticleTagFilter(event.target.value)} aria-label={t('Article tags', '文章标签')}><option value="all">{t('All article tags', '全部文章标签')}</option>{articleFilterTags.map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}</select>
              <select value={noteTagFilter} onChange={(event) => setNoteTagFilter(event.target.value)} aria-label={t('Note tags', '笔记标签')}><option value="all">{t('All note tags', '全部笔记标签')}</option>{noteFilterTags.map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}</select>
            </div>
            <button className="secondary-button search-clear-button" onClick={clearFilters}>{t('Clear filters', '清除筛选')}</button>
          </div>
        )}

        {query.trim().length < 2 ? null : results.length === 0 ? (
          <p className="hint">{t('No local results.', '没有本地结果。')}</p>
        ) : (
          resultView === 'items' ? <div className="search-result-list">
              {visibleResults.map((result) => <button className="search-result" key={result.id} onClick={() => openSearchResult(result)}><span>{searchResultKindLabel(result.kind, t)}</span><strong>{result.title}</strong><small>{result.detail}</small><p>{renderSearchHighlightedText(result.snippet, query, `search-${result.id}`)}</p></button>)}
            </div> : <div className="search-group-list">
              {groupedResults.map((group) => <section className="search-result-group" key={group.articleId}><header><strong>{group.title}</strong><span>{group.results.length}</span></header>{group.results.map((result) => <button className="search-result" key={result.id} onClick={() => openSearchResult(result)}><span>{searchResultKindLabel(result.kind, t)}</span><small>{result.detail}</small><p>{renderSearchHighlightedText(result.snippet, query, `search-${result.id}`)}</p></button>)}</section>)}
            </div>
        )}
        {hasMoreResults && <button className="secondary-button search-load-more" onClick={() => setResultLimit((current) => current + 30)}>{t(`Show 30 more of ${results.length}`, `再显示 30 条，共 ${results.length} 条`)}</button>}
      </section>
    </aside>
  )
}

function makeSearchSnippet(text: string, term: string) {
  const normalized = text.replace(/\s+/g, ' ').trim()
  const index = normalized.toLowerCase().indexOf(term)
  if (index < 0) return normalized.slice(0, 120)
  const start = Math.max(0, index - 42)
  const end = Math.min(normalized.length, index + term.length + 78)
  return `${start > 0 ? '...' : ''}${normalized.slice(start, end)}${end < normalized.length ? '...' : ''}`
}

function formatShortDateTime(value: string) {
  return new Date(value).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function splitDraftParagraphText(text: string) {
  const blankLineParts = text.split(/\n\s*\n/g).map((part) => part.trim()).filter(Boolean)
  if (blankLineParts.length > 1) return blankLineParts

  const markerPattern = /(?:^|\s)(?:P(?:aragraph)?\s*\d+|\u6bb5\u843d\s*\d+|\u7b2c\s*\d+\s*\u6bb5)\s*[:\uff1a)\uff09.]?\s*/gi
  const matches = [...text.matchAll(markerPattern)]
  if (matches.length < 2) return [text.trim()].filter(Boolean)

  return matches
    .map((match, index) => {
      const start = (match.index ?? 0) + match[0].length
      const end = matches[index + 1]?.index ?? text.length
      return text.slice(start, end).trim()
    })
    .filter(Boolean)
}

function countDraftWords(text: string) {
  const latinWords = text.match(/[A-Za-z0-9]+(?:[-'][A-Za-z0-9]+)*/g)?.length ?? 0
  const cjkChars = text.match(/[\u3400-\u9fff]/g)?.length ?? 0
  return latinWords + cjkChars
}

function getDraftTextMetrics(text: string) {
  const normalized = text.replace(/\r\n/g, '\n').trim()
  const lines = normalized.split('\n')
  const firstContentIndex = lines.findIndex((line) => line.trim())
  const bodyText = firstContentIndex >= 0 ? lines.slice(firstContentIndex + 1).join('\n').trim() : normalized
  const paragraphEstimate = bodyText ? bodyText.split(/\n\s*\n/g).map((part) => part.trim()).filter(Boolean).length : 0
  return {
    characters: normalized.length,
    words: countDraftWords(normalized),
    paragraphEstimate,
  }
}

function getParsedDraftMetrics(draft: ParsedArticle) {
  const paragraphs = draft.paragraphs.map((paragraph) => paragraph.text.trim()).filter(Boolean)
  const rawText = paragraphs.join('\n\n')
  return {
    paragraphs: paragraphs.length,
    characters: rawText.length,
    words: countDraftWords(rawText),
    emptyParagraphs: draft.paragraphs.length - paragraphs.length,
  }
}

function downloadTextFile(fileName: string, content: string, type: string) {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  URL.revokeObjectURL(url)
}

function NewArticle({ onParsed }: { onParsed: (draft: ParsedArticle) => void }) {
  const t = useUiText()
  const sample = `The Age of Useful Friction\nSource: LinguaNote sample\n\nThe best learning tools do not remove every difficulty. They preserve the useful friction that makes attention possible.\n\nFor advanced readers, a magazine paragraph can be simple at the surface and surprisingly dense underneath. A phrase may carry register, rhythm, cultural context, and a writer's stance.`
  const [text, setText] = useState('')
  const canParse = Boolean(text.trim())
  const textMetrics = useMemo(() => getDraftTextMetrics(text), [text])
  const parseWarning = canParse && textMetrics.words > 500 && textMetrics.paragraphEstimate <= 1

  return (
    <section>
      <header className="page-header">
        <div>
          <p className="eyebrow">{t('Create locally', '本地创建')}</p>
          <h1>{t('New Article', '新建文章')}</h1>
        </div>
      </header>
      <div className="form-stack">
        <label>
          <span>{t('Paste article text', '粘贴文章正文')}</span>
          <textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={t('Paste your article here. The first line will become the title.', '在这里粘贴你的文章。第一行会作为标题。')}
            rows={14}
          />
        </label>
        <div className="parse-assist-grid">
          <section className="parse-rules-card">
            <div>
              <strong>{t('Parse rules', '解析规则')}</strong>
              <span>{t('You can adjust everything before saving.', '保存前仍可调整所有内容。')}</span>
            </div>
            <ul>
              <li>{t('First non-empty line becomes the title.', '第一行非空文本会作为标题。')}</li>
              <li>{t('Use a blank line to split paragraphs.', '用空行分隔段落。')}</li>
              <li>{t('Second line can be Source:, Author:, or By ...', '第二行可写 Source:、Author: 或 By ...。')}</li>
            </ul>
          </section>
          <section className="parse-metrics-card">
            <div><strong>{textMetrics.words}</strong><span>{t('words', '词/字')}</span></div>
            <div><strong>{textMetrics.paragraphEstimate}</strong><span>{t('paragraphs', '段落')}</span></div>
            <div><strong>{textMetrics.characters}</strong><span>{t('characters', '字符')}</span></div>
          </section>
        </div>
        {parseWarning && <p className="hint parse-warning">{t('This looks like a long article with only one paragraph. Add blank lines before preview for a calmer reader layout.', '这像是一篇长文但只有一个段落。建议先加入空行，再预览解析。')}</p>}
        <div className="form-action-row new-article-actions">
          <button className="primary-button" disabled={!canParse} onClick={() => canParse && onParsed(parseArticleText(text))}>{t('Preview & Parse', '预览并解析')}</button>
          <button className="secondary-button" onClick={() => setText(sample)}>{t('Use sample article', '填入示例文章')}</button>
        </div>
      </div>
    </section>
  )
}

function ParsePreview({ draft, onBack, onSaved }: { draft: ParsedArticle; onBack: () => void; onSaved: (articleId: string) => void }) {
  const t = useUiText()
  const [localDraft, setLocalDraft] = useState(draft)
  const [expanded, setExpanded] = useState<string | null>(draft.paragraphs[0]?.id ?? null)
  const [folders, setFolders] = useState<Folder[]>([])
  const [tags, setTags] = useState<Tag[]>([])
  const [newTagName, setNewTagName] = useState('')
  const [newTagColor, setNewTagColor] = useState('#CFA7AE')
  const [status, setStatus] = useState('')
  const [history, setHistory] = useState<ParsedArticle[]>([])
  const [showSaveConfirm, setShowSaveConfirm] = useState(false)
  const previewMetrics = useMemo(() => getParsedDraftMetrics(localDraft), [localDraft])
  const selectedFolder = folders.find((folder) => folder.id === (localDraft.folderId || 'folder_unfiled'))
  const selectedTags = tags.filter((tag) => localDraft.tagIds.includes(tag.id))
  const canSaveDraft = Boolean(localDraft.title.trim()) && previewMetrics.paragraphs > 0

  const loadPreviewOptions = useCallback(async () => {
    const [folderRows, tagRows] = await Promise.all([
      db.folders.toArray(),
      db.tags.where('type').equals('article').toArray(),
    ])
    setFolders(folderRows.filter((folder) => !folder.deletedAt))
    setTags(tagRows.filter((tag) => !tag.deletedAt))
  }, [])

  useEffect(() => {
    void loadPreviewOptions()
  }, [loadPreviewOptions])

  function applyDraftChange(updater: (current: ParsedArticle) => ParsedArticle, message?: string) {
    setLocalDraft((current) => {
      const next = updater(current)
      if (next === current) return current
      setHistory((items) => [current, ...items].slice(0, 20))
      if (message) setStatus(message)
      return next
    })
  }

  function undoLastDraftChange() {
    setHistory((items) => {
      const [previous, ...rest] = items
      if (!previous) return items
      setLocalDraft(previous)
      setStatus(t('Last paragraph operation restored.', '已撤回上一步段落操作。'))
      return rest
    })
  }

  function updateParagraph(id: string, text: string) {
    setLocalDraft((current) => ({
      ...current,
      paragraphs: current.paragraphs.map((paragraph) => paragraph.id === id ? { ...paragraph, text } : paragraph),
    }))
  }

  function moveDraftParagraph(id: string, direction: 'up' | 'down') {
    applyDraftChange((current) => {
      const index = current.paragraphs.findIndex((paragraph) => paragraph.id === id)
      const nextIndex = direction === 'up' ? index - 1 : index + 1
      if (index < 0 || nextIndex < 0 || nextIndex >= current.paragraphs.length) return current
      const paragraphs = [...current.paragraphs]
      const [item] = paragraphs.splice(index, 1)
      paragraphs.splice(nextIndex, 0, item)
      return { ...current, paragraphs }
    }, t('Paragraph moved. You can undo it.', '段落已移动，可撤回。'))
  }

  function mergeWithPrevious(id: string) {
    applyDraftChange((current) => {
      const index = current.paragraphs.findIndex((paragraph) => paragraph.id === id)
      if (index <= 0) return current
      const paragraphs = [...current.paragraphs]
      const previous = paragraphs[index - 1]
      const currentParagraph = paragraphs[index]
      paragraphs.splice(index - 1, 2, {
        ...previous,
        text: `${previous.text.trim()}\n\n${currentParagraph.text.trim()}`.trim(),
      })
      setExpanded(previous.id)
      return { ...current, paragraphs }
    }, t('Paragraphs merged. You can undo it.', '段落已合并，可撤回。'))
  }

  function splitParagraph(id: string) {
    applyDraftChange((current) => {
      const index = current.paragraphs.findIndex((paragraph) => paragraph.id === id)
      if (index < 0) return current
      const paragraph = current.paragraphs[index]
      const parts = splitDraftParagraphText(paragraph.text)
      if (parts.length < 2) {
        setStatus(t('No blank line or paragraph marker found. Add one manually before splitting.', '未找到空行或段落标记。请先手动添加后再拆分。'))
        return current
      }
      const paragraphs = [...current.paragraphs]
      paragraphs.splice(index, 1, ...parts.map((text, partIndex) => ({
        id: partIndex === 0 ? paragraph.id : createId('draft_p'),
        text,
      })))
      return { ...current, paragraphs }
    }, t('Paragraph split. You can undo it.', '段落已拆分，可撤回。'))
  }

  function trimAllParagraphs() {
    let changedCount = 0
    applyDraftChange((current) => {
      const paragraphs = current.paragraphs.map((paragraph) => {
        const text = paragraph.text.replace(/[ \t]+\n/g, '\n').replace(/\n[ \t]+/g, '\n').replace(/[ \t]{2,}/g, ' ').trim()
        if (text !== paragraph.text) changedCount += 1
        return { ...paragraph, text }
      })
      return changedCount ? { ...current, paragraphs } : current
    }, changedCount ? t('Paragraph spacing cleaned. You can undo it.', '段落空格已整理，可撤回。') : undefined)
    if (!changedCount) setStatus(t('No extra paragraph spacing found.', '没有发现需要清理的段落空格。'))
  }

  function removeEmptyParagraphs() {
    let removedCount = 0
    applyDraftChange((current) => {
      const paragraphs = current.paragraphs.filter((paragraph) => paragraph.text.trim())
      removedCount = current.paragraphs.length - paragraphs.length
      return removedCount ? { ...current, paragraphs } : current
    }, removedCount ? t('Empty paragraphs removed. You can undo it.', '空段落已移除，可撤回。') : undefined)
    if (!removedCount) setStatus(t('No empty paragraphs found.', '没有发现空段落。'))
  }

  function splitAllParagraphs() {
    let splitCount = 0
    applyDraftChange((current) => {
      const paragraphs = current.paragraphs.flatMap((paragraph) => {
        const parts = splitDraftParagraphText(paragraph.text)
        if (parts.length < 2) return [paragraph]
        splitCount += parts.length - 1
        return parts.map((text, index) => ({
          id: index === 0 ? paragraph.id : createId('draft_p'),
          text,
        }))
      })
      return splitCount ? { ...current, paragraphs } : current
    }, splitCount ? t('Paragraph markers split across the article. You can undo it.', '全文段落标记已拆分，可撤回。') : undefined)
    if (!splitCount) setStatus(t('No extra blank lines or paragraph markers found.', '没有发现可批量拆分的空行或段落标记。'))
  }

  function collapseAllParagraphs() {
    setExpanded(null)
  }

  function expandFirstParagraph() {
    setExpanded(localDraft.paragraphs[0]?.id ?? null)
  }

  function toggleTag(tagId: string) {
    setLocalDraft((current) => ({
      ...current,
      tagIds: current.tagIds.includes(tagId) ? current.tagIds.filter((id) => id !== tagId) : [...current.tagIds, tagId],
    }))
  }

  async function createPreviewTag() {
    const name = newTagName.trim()
    if (!name) return
    const tag: Tag = {
      id: createId('tag'),
      type: 'article',
      name,
      colorHex: normalizeHexColor(newTagColor) ?? '#CFA7AE',
      createdAt: nowIso(),
      updatedAt: nowIso(),
    }
    await db.tags.add(tag)
    setNewTagName('')
    setLocalDraft((current) => ({ ...current, tagIds: [...current.tagIds, tag.id] }))
    await loadPreviewOptions()
  }

  async function save() {
    const paragraphs = localDraft.paragraphs
      .map((paragraph) => ({ ...paragraph, text: paragraph.text.trim() }))
      .filter((paragraph) => paragraph.text)
    if (!localDraft.title.trim()) {
      setStatus(t('Add a title before saving.', '保存前请填写标题。'))
      return
    }
    if (paragraphs.length === 0) {
      setStatus(t('Keep at least one paragraph before saving.', '保存前请至少保留一个段落。'))
      return
    }
    const articleId = await saveParsedArticle({ ...localDraft, paragraphs })
    onSaved(articleId)
  }

  return (
    <section>
      <header className="reader-bar">
        <button className="icon-button" onClick={onBack}><ChevronLeft /></button>
        <strong>{t('Parse Preview', '解析预览')}</strong>
        <button className="text-button" disabled={!canSaveDraft} onClick={() => setShowSaveConfirm(true)}>{t('Review save', '确认保存')}</button>
      </header>
      <div className="form-stack">
        <section className="parse-workbench-card">
          <div className="parse-workbench-summary">
            <div><strong>{previewMetrics.paragraphs}</strong><span>{t('paragraphs', '段落')}</span></div>
            <div><strong>{previewMetrics.words}</strong><span>{t('words', '词/字')}</span></div>
            <div><strong>{previewMetrics.emptyParagraphs}</strong><span>{t('empty', '空段')}</span></div>
          </div>
          <div className="parse-tool-row">
            <button className="secondary-button" onClick={undoLastDraftChange} disabled={!history.length}>{t('Undo', '撤回')}</button>
            <button className="secondary-button" onClick={trimAllParagraphs}>{t('Clean spacing', '整理空格')}</button>
            <button className="secondary-button" onClick={removeEmptyParagraphs}>{t('Remove empty', '移除空段')}</button>
            <button className="secondary-button" onClick={splitAllParagraphs}>{t('Split all', '批量拆分')}</button>
            <button className="secondary-button" onClick={collapseAllParagraphs}>{t('Collapse all', '全部收起')}</button>
            <button className="secondary-button" onClick={expandFirstParagraph}>{t('Open first', '展开首段')}</button>
          </div>
        </section>
        <label><span>{t('Title', '标题')}</span><input value={localDraft.title} onChange={(event) => setLocalDraft({ ...localDraft, title: event.target.value })} /></label>
        <label><span>{t('Author', '作者')}</span><input value={localDraft.author || ''} onChange={(event) => setLocalDraft({ ...localDraft, author: event.target.value })} /></label>
        <label><span>{t('Source', '来源')}</span><input value={localDraft.source || ''} onChange={(event) => setLocalDraft({ ...localDraft, source: event.target.value })} /></label>
        <label>
          <span>{t('Folder', '文件夹')}</span>
          <select value={localDraft.folderId || 'folder_unfiled'} onChange={(event) => setLocalDraft({ ...localDraft, folderId: event.target.value })}>
            {folders.map((folder) => <option value={folder.id} key={folder.id}>{folder.name}</option>)}
          </select>
        </label>
        <section className="detail-section">
          <h2>{t('Article Tags', '文章标签')}</h2>
          <div className="tag-create-inline">
            <input aria-label={t('New preview article tag', '新预览文章标签')} placeholder={t('New article tag', '新文章标签')} value={newTagName} onChange={(event) => setNewTagName(event.target.value)} />
            <input aria-label={t('New article tag color', '新文章标签颜色')} type="color" value={normalizeHexColor(newTagColor) ?? '#CFA7AE'} onChange={(event) => setNewTagColor(event.target.value.toUpperCase())} />
            <input aria-label={t('New article tag hex color', '新文章标签色号')} value={newTagColor} onChange={(event) => setNewTagColor(event.target.value)} onBlur={() => setNewTagColor(normalizeHexColor(newTagColor) ?? '#CFA7AE')} placeholder="#CFA7AE" />
            <button className="mini-icon-button" onClick={createPreviewTag} aria-label={t('Create preview article tag', '创建预览文章标签')}><Plus /></button>
          </div>
          {tags.length > 0 && (
            <div className="tag-select-list">
              {tags.map((tag) => (
                <label className="tag-select-row" key={tag.id}>
                  <input type="checkbox" checked={localDraft.tagIds.includes(tag.id)} onChange={() => toggleTag(tag.id)} />
                  <TagChip tag={tag} />
                </label>
              ))}
            </div>
          )}
        </section>
      </div>
      <div className="section-title">{localDraft.paragraphs.length} {t('paragraphs', '个段落')}</div>
      <div className="paragraph-preview-list">
        {localDraft.paragraphs.map((paragraph, index) => (
          <article className="preview-paragraph" key={paragraph.id}>
            <button onClick={() => setExpanded(expanded === paragraph.id ? null : paragraph.id)}>
              <span>P{index + 1}</span>
              <p>{paragraph.text}</p>
            </button>
            {expanded === paragraph.id && (
              <div className="preview-edit-panel">
                <textarea value={paragraph.text} onChange={(event) => updateParagraph(paragraph.id, event.target.value)} rows={5} />
                <div className="preview-edit-actions">
                  <button className="mini-icon-button" disabled={index === 0} onClick={() => moveDraftParagraph(paragraph.id, 'up')} aria-label={`${t('Move paragraph', '移动段落')} ${index + 1} ${t('up', '上移')}`}><ArrowUp /></button>
                  <button className="mini-icon-button" disabled={index === localDraft.paragraphs.length - 1} onClick={() => moveDraftParagraph(paragraph.id, 'down')} aria-label={`${t('Move paragraph', '移动段落')} ${index + 1} ${t('down', '下移')}`}><ArrowDown /></button>
                  <button className="secondary-button" onClick={() => splitParagraph(paragraph.id)}>{t('Split', '拆分')}</button>
                  <button className="secondary-button" disabled={index === 0} onClick={() => mergeWithPrevious(paragraph.id)}>{t('Merge up', '向上合并')}</button>
                </div>
              </div>
            )}
          </article>
        ))}
      </div>
      {status && <p className="hint restore-status">{status}</p>}
      {showSaveConfirm && (
        <aside className="drawer-backdrop">
          <section className="note-drawer save-preview-drawer" aria-label={t('Confirm article save', '确认保存文章')}>
            <div className="drawer-handle" />
            <header className="drawer-header">
              <div>
                <p className="eyebrow">{t('Before saving', '保存前确认')}</p>
                <strong>{localDraft.title.trim() || t('Untitled Article', '未命名文章')}</strong>
              </div>
              <button className="icon-button" onClick={() => setShowSaveConfirm(false)} aria-label={t('Close', '关闭')}><X /></button>
            </header>
            <div className="save-preview-summary">
              <div><strong>{previewMetrics.paragraphs}</strong><span>{t('paragraphs', '段落')}</span></div>
              <div><strong>{previewMetrics.words}</strong><span>{t('words', '词/字')}</span></div>
              <div><strong>{selectedTags.length}</strong><span>{t('tags', '标签')}</span></div>
            </div>
            <div className="drawer-metadata-panel">
              <div><span>{t('Folder', '文件夹')}</span><strong>{selectedFolder?.name ?? t('Unfiled', '未分类')}</strong></div>
              <div><span>{t('Author', '作者')}</span><strong>{localDraft.author?.trim() || t('Not set', '未设置')}</strong></div>
              <div><span>{t('Source', '来源')}</span><strong>{localDraft.source?.trim() || t('Not set', '未设置')}</strong></div>
            </div>
            {previewMetrics.emptyParagraphs > 0 && <p className="hint parse-warning">{t('Empty paragraphs will be ignored when saved.', '保存时会自动忽略空段落。')}</p>}
            <p className="hint">{t('Chinese notes, audio, annotations, and paragraph notes can be added later in Reader.', '中文注释、音频、标注和段落笔记可在阅读器中继续添加。')}</p>
            <div className="drawer-action-row">
              <button className="secondary-button" onClick={() => setShowSaveConfirm(false)}>{t('Keep editing', '继续编辑')}</button>
              <button className="primary-button" onClick={save}><Save />{t('Save article', '保存文章')}</button>
            </div>
          </section>
        </aside>
      )}
    </section>
  )
}

function Reader({
  articleId,
  focusParagraphId,
  focusQuery,
  focusToken,
  onBack,
  onManageParagraphs,
  onArticleDetails,
  onEditArticleDetails,
  onDeleted,
}: {
  articleId: string
  focusParagraphId?: string
  focusQuery?: string
  focusToken?: number
  onBack: () => void
  onManageParagraphs: () => void
  onArticleDetails: () => void
  onEditArticleDetails: () => void
  onDeleted: () => void
}) {
  const t = useUiText()
  const [article, setArticle] = useState<Article | undefined>()
  const [paragraphs, setParagraphs] = useState<Paragraph[]>([])
  const [annotations, setAnnotations] = useState<Annotation[]>([])
  const [notes, setNotes] = useState<Note[]>([])
  const [noteLinks, setNoteLinks] = useState<NoteNotebook[]>([])
  const [audioAssets, setAudioAssets] = useState<AudioAsset[]>([])
  const [notebooks, setNotebooks] = useState<Notebook[]>([])
  const [folders, setFolders] = useState<Folder[]>([])
  const [tags, setTags] = useState<Tag[]>([])
  const [settings, setSettings] = useState<AppSettings | undefined>()
  const [showPreferenceLoaded, setShowPreferenceLoaded] = useState(false)
  const [showChinese, setShowChinese] = useState(false)
  const [selection, setSelection] = useState<{
    paragraph: Paragraph
    selectedText: string
    startOffset: number
    endOffset: number
  } | null>(null)
  const [activeAnnotations, setActiveAnnotations] = useState<Annotation[] | null>(null)
  const [activeReaderNote, setActiveReaderNote] = useState<Note | null>(null)
  const [manualExcerptTarget, setManualExcerptTarget] = useState<Paragraph | null>(null)
  const [editingChineseNote, setEditingChineseNote] = useState<Paragraph | null>(null)
  const [editingArticleTags, setEditingArticleTags] = useState(false)
  const [movingArticle, setMovingArticle] = useState<Article | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [exportStatus, setExportStatus] = useState('')
  const [readerSearchQuery, setReaderSearchQuery] = useState('')
  const [activeSearchIndex, setActiveSearchIndex] = useState(0)
  const [focusedParagraphIndex, setFocusedParagraphIndex] = useState<number | null>(null)
  const [focusedTitle, setFocusedTitle] = useState(false)
  const [progressIndex, setProgressIndex] = useState(0)
  const [audioTarget, setAudioTarget] = useState<{ kind: 'full_article'; article: Article } | { kind: 'paragraph'; article: Article; paragraph: Paragraph } | null>(null)
  const restoredProgressArticleId = useRef<string | null>(null)
  const progressSaveTimer = useRef<number | null>(null)
  const suppressProgressObserverUntil = useRef(0)

  const saveReadingProgress = useCallback(async (currentArticleId: string, paragraphIndex: number) => {
    const timestamp = nowIso()
    const existing = await db.readingProgress.where('articleId').equals(currentArticleId).first()
    await db.transaction('rw', db.articles, db.readingProgress, async () => {
      await db.articles.update(currentArticleId, {
        lastReadAt: timestamp,
        lastReadParagraphIndex: paragraphIndex,
      })
      if (existing) {
        await db.readingProgress.update(existing.id, { paragraphIndex, updatedAt: timestamp })
      } else {
        await db.readingProgress.add({
          id: createId('progress'),
          articleId: currentArticleId,
          paragraphIndex,
          updatedAt: timestamp,
        })
      }
    })
  }, [])

  const jumpToParagraph = useCallback((paragraphIndex: number, behavior: ScrollBehavior = 'smooth') => {
    if (!paragraphs.length) return
    const boundedIndex = Math.max(0, Math.min(paragraphIndex, paragraphs.length - 1))
    suppressProgressObserverUntil.current = Date.now() + 1200
    if (progressSaveTimer.current) window.clearTimeout(progressSaveTimer.current)
    setProgressIndex(boundedIndex)
    if (article) void saveReadingProgress(article.id, boundedIndex)
    window.setTimeout(() => {
      document.querySelector(`[data-reading-index="${boundedIndex}"]`)?.scrollIntoView({ block: 'center', behavior })
    }, 80)
  }, [article, paragraphs.length, saveReadingProgress])

  const loadArticle = useCallback(async () => {
    const [bundle, notebookRows, folderRows, tagRows, appSettings, noteRows, noteLinkRows] = await Promise.all([
      getArticleBundle(articleId),
      db.notebooks.toArray(),
      db.folders.toArray(),
      db.tags.toArray(),
      db.settings.get('default'),
      db.notes.where('articleId').equals(articleId).toArray(),
      db.noteNotebooks.toArray(),
    ])
      setArticle(bundle.article)
      setParagraphs(bundle.paragraphs)
      setAnnotations(bundle.annotations)
      setNotes(noteRows.filter((note) => !note.deletedAt))
      setNoteLinks(noteLinkRows)
      setAudioAssets(bundle.audioAssets)
      setNotebooks(notebookRows.filter((item) => !item.deletedAt))
      setFolders(folderRows.filter((item) => !item.deletedAt))
      setTags(tagRows.filter((item) => !item.deletedAt))
      setSettings(appSettings)
      setProgressIndex(bundle.progress?.paragraphIndex ?? bundle.article?.lastReadParagraphIndex ?? 0)
      if (!showPreferenceLoaded) {
        setShowChinese(Boolean(appSettings?.defaultChineseNoteVisible))
        setShowPreferenceLoaded(true)
      }
      if (bundle.article) {
        await db.articles.update(bundle.article.id, { lastReadAt: nowIso() })
      }
  }, [articleId, showPreferenceLoaded])

  useEffect(() => {
    void loadArticle()
  }, [loadArticle])

  const markerNumbers = useMemo(() => {
    const numbers = new Map<string, number>()
    let nextNumber = 1
    for (const paragraph of paragraphs) {
      const locations = new Map<string, { startOffset: number; endOffset: number }>()
      annotations.filter((annotation) => annotation.paragraphId === paragraph.id && annotation.type === 'comment').forEach((annotation) => {
        locations.set(`${paragraph.id}:${annotation.startOffset}:${annotation.endOffset}`, annotation)
      })
      notes.filter((note) => note.paragraphId === paragraph.id).forEach((note) => {
        const startOffset = note.startOffset ?? paragraph.text.indexOf(note.selectedText)
        const endOffset = note.endOffset ?? (startOffset >= 0 ? startOffset + note.selectedText.length : -1)
        if (startOffset >= 0 && endOffset > startOffset) locations.set(`${paragraph.id}:${startOffset}:${endOffset}`, { startOffset, endOffset })
      })
      Array.from(locations.entries()).sort((a, b) => a[1].startOffset - b[1].startOffset || a[1].endOffset - b[1].endOffset).forEach(([key]) => {
        numbers.set(key, nextNumber)
        nextNumber += 1
      })
    }
    return numbers
  }, [annotations, notes, paragraphs])

  useEffect(() => {
    const trimmedFocusQuery = focusQuery?.trim() || ''
    if (!focusParagraphId && !trimmedFocusQuery) return
    if (trimmedFocusQuery) {
      setReaderSearchQuery(trimmedFocusQuery)
      setActiveSearchIndex(0)
    }

    const normalizedFocusQuery = trimmedFocusQuery.toLowerCase()
    let paragraphIndex = focusParagraphId ? paragraphs.findIndex((paragraph) => paragraph.id === focusParagraphId) : -1
    if (paragraphIndex < 0 && normalizedFocusQuery) {
      paragraphIndex = paragraphs.findIndex((paragraph) => [paragraph.text, paragraph.chineseNote].filter(Boolean).join(' ').toLowerCase().includes(normalizedFocusQuery))
    }

    if (paragraphIndex < 0) {
      setFocusedTitle(true)
      const clearTitleFocus = window.setTimeout(() => setFocusedTitle(false), 1900)
      window.setTimeout(() => document.querySelector('.reader-article-title')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 80)
      return () => window.clearTimeout(clearTitleFocus)
    }

    jumpToParagraph(paragraphIndex)
    setFocusedParagraphIndex(paragraphIndex)
    const clearFocus = window.setTimeout(() => setFocusedParagraphIndex(null), 1900)
    return () => window.clearTimeout(clearFocus)
  }, [focusParagraphId, focusQuery, focusToken, jumpToParagraph, paragraphs])

  useEffect(() => {
    if (!article || paragraphs.length === 0 || restoredProgressArticleId.current === article.id) return
    restoredProgressArticleId.current = article.id
    const index = Math.min(progressIndex, paragraphs.length - 1)
    if (index <= 0) return
    window.setTimeout(() => {
      document.querySelector(`[data-reading-index="${index}"]`)?.scrollIntoView({ block: 'start' })
    }, 80)
  }, [article, paragraphs, progressIndex])

  useEffect(() => {
    if (!article || paragraphs.length === 0) return
    const observer = new IntersectionObserver((entries) => {
      if (Date.now() < suppressProgressObserverUntil.current) return
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .map((entry) => Number((entry.target as HTMLElement).dataset.readingIndex))
        .filter((index) => Number.isFinite(index))
        .sort((a, b) => a - b)
      const nextIndex = visible[0]
      if (nextIndex === undefined) return
      setProgressIndex((current) => {
        if (current === nextIndex) return current
        if (progressSaveTimer.current) window.clearTimeout(progressSaveTimer.current)
        progressSaveTimer.current = window.setTimeout(() => {
          void saveReadingProgress(article.id, nextIndex)
        }, 250)
        return nextIndex
      })
    }, {
      rootMargin: '-20% 0px -55% 0px',
      threshold: [0, 0.25, 0.5],
    })

    document.querySelectorAll<HTMLElement>('[data-reading-index]').forEach((node) => observer.observe(node))
    return () => {
      observer.disconnect()
      if (progressSaveTimer.current) window.clearTimeout(progressSaveTimer.current)
    }
  }, [article, paragraphs, saveReadingProgress])

  if (!article) return <div className="empty-state">{t('Opening article...', '正在打开文章...')}</div>

  function captureSelection(paragraph: Paragraph) {
    const browserSelection = window.getSelection()
    const range = browserSelection?.rangeCount ? browserSelection.getRangeAt(0) : null
    const paragraphNode = document.querySelector(`[data-paragraph-id="${paragraph.id}"]`)
    const selectedText = browserSelection?.toString().trim() || ''

    if (!range || !paragraphNode || !selectedText || !paragraphNode.contains(range.commonAncestorContainer)) {
      return
    }

    const beforeRange = document.createRange()
    beforeRange.selectNodeContents(paragraphNode)
    beforeRange.setEnd(range.startContainer, range.startOffset)
    const startOffset = beforeRange.toString().length
    const endOffset = startOffset + selectedText.length

    setSelection({ paragraph, selectedText, startOffset, endOffset })
    browserSelection?.removeAllRanges()
  }

  function createManualSelection(paragraph: Paragraph, excerpt: string) {
    const selectedText = excerpt.trim()
    if (!selectedText) return
    const startOffset = paragraph.text.indexOf(selectedText)
    const safeStartOffset = startOffset >= 0 ? startOffset : 0
    setManualExcerptTarget(null)
    setSelection({
      paragraph,
      selectedText,
      startOffset: safeStartOffset,
      endOffset: safeStartOffset + selectedText.length,
    })
  }

  async function exportMarkdown() {
    if (!article) return
    try {
      const result = await exportArticleMarkdown(article.id)
      if (result.markdown) downloadTextFile(result.fileName, result.markdown, 'text/markdown')
      setExportStatus(`${t('Exported', '已导出')} ${result.fileName}.`)
    } catch (error) {
      setExportStatus(error instanceof Error ? error.message : t('Export failed.', '导出失败。'))
    }
  }

  async function toggleArticleFavorite() {
    if (!article) return
    await db.articles.update(article.id, { isFavorite: !article.isFavorite, updatedAt: nowIso() })
    await loadArticle()
  }

  async function toggleArticleArchived() {
    if (!article) return
    await db.articles.update(article.id, { isArchived: !article.isArchived, updatedAt: nowIso() })
    await loadArticle()
  }

  async function deleteCurrentArticle() {
    if (!article) return
    if (!window.confirm(`${t('Delete', '删除')} "${article.title}"? ${t('Notes and annotations will be hidden with it.', '相关笔记和标注也会被隐藏。')}`)) return
    const timestamp = nowIso()
    await deleteAudioAssetsForArticle(article.id, timestamp)
    await db.transaction('rw', db.articles, db.paragraphs, db.annotations, db.notes, async () => {
      await db.articles.update(article.id, { deletedAt: timestamp, updatedAt: timestamp })
      const [paragraphRows, annotationRows, noteRows] = await Promise.all([
        db.paragraphs.where('articleId').equals(article.id).toArray(),
        db.annotations.where('articleId').equals(article.id).toArray(),
        db.notes.where('articleId').equals(article.id).toArray(),
      ])
      await Promise.all([
        ...paragraphRows.filter((item) => !item.deletedAt).map((item) => db.paragraphs.update(item.id, { deletedAt: timestamp, updatedAt: timestamp })),
        ...annotationRows.filter((item) => !item.deletedAt).map((item) => db.annotations.update(item.id, { deletedAt: timestamp, updatedAt: timestamp })),
        ...noteRows.filter((item) => !item.deletedAt).map((item) => db.notes.update(item.id, { deletedAt: timestamp, updatedAt: timestamp })),
      ])
    })
    onDeleted()
  }

  const normalizedReaderSearch = readerSearchQuery.trim().toLowerCase()
  const readerSearchMatches = normalizedReaderSearch
    ? paragraphs
      .map((paragraph, index) => {
        const haystack = [paragraph.text, paragraph.chineseNote].filter(Boolean).join(' ').toLowerCase()
        return haystack.includes(normalizedReaderSearch) ? index : -1
      })
      .filter((index) => index >= 0)
    : []
  const activeMatchedParagraphIndex = readerSearchMatches[activeSearchIndex]

  function jumpToReaderSearchMatch(nextMatchIndex: number) {
    if (!readerSearchMatches.length) return
    const boundedIndex = (nextMatchIndex + readerSearchMatches.length) % readerSearchMatches.length
    setActiveSearchIndex(boundedIndex)
    const paragraphIndex = readerSearchMatches[boundedIndex]
    jumpToParagraph(paragraphIndex)
  }

  const readerStyle = settings ? {
    '--reader-bg': settings.readingBackgroundColor,
    '--reader-text': settings.readerTextColor,
    '--reader-accent': settings.accentColor,
    '--reader-heading-font': settings.headingFontFamily,
    '--reader-body-font': settings.englishFontFamily,
    '--reader-cn-font': settings.chineseFontFamily,
    '--reader-font-size': `${settings.bodyFontSize}px`,
    '--reader-line-height': String(settings.lineHeight),
    '--reader-paragraph-spacing': `${settings.paragraphSpacing}px`,
  } as CSSProperties : undefined

  return (
    <section className="reader" style={readerStyle}>
      <header className="reader-bar">
        <button className="icon-button" onClick={onBack}><ChevronLeft /></button>
        <button className="icon-button" onClick={() => setAudioTarget({ kind: 'full_article', article })}><Headphones /></button>
        <button className="text-button" onClick={() => setShowChinese(!showChinese)}>{showChinese ? t('Hide translation', '隐藏翻译') : t('Show translation', '显示翻译')}</button>
        <button className="icon-button" aria-label={t('Reader more menu', '阅读器更多菜单')} onClick={() => setMenuOpen(true)}><MoreHorizontal /></button>
      </header>
      {exportStatus && <p className="hint export-status">{exportStatus}</p>}
      <div className="reader-search-panel">
        <label className="search-field reader-search-field">
          <Search />
          <input
            value={readerSearchQuery}
            placeholder={t('Find in article', '在文章中查找')}
            onChange={(event) => {
              setReaderSearchQuery(event.target.value)
              setActiveSearchIndex(0)
            }}
          />
        </label>
        {normalizedReaderSearch && (
          <div className="reader-search-actions">
            <span>{readerSearchMatches.length ? `${activeSearchIndex + 1} / ${readerSearchMatches.length}` : t('No matches', '没有匹配项')}</span>
            <button className="mini-icon-button" disabled={!readerSearchMatches.length} onClick={() => jumpToReaderSearchMatch(activeSearchIndex - 1)} aria-label={t('Previous search match', '上一个匹配项')}><ArrowUp /></button>
            <button className="mini-icon-button" disabled={!readerSearchMatches.length} onClick={() => jumpToReaderSearchMatch(activeSearchIndex + 1)} aria-label={t('Next search match', '下一个匹配项')}><ArrowDown /></button>
            <button className="mini-icon-button" onClick={() => setReaderSearchQuery('')} aria-label={t('Clear reader search', '清除文章搜索')}><X /></button>
          </div>
        )}
      </div>
      <div className="reader-progress" aria-label={t('Reading progress', '阅读进度')}>
        <span>{t('Paragraph', '段落')} {Math.min(progressIndex + 1, paragraphs.length)} / {paragraphs.length}</span>
        <div><span style={{ width: `${paragraphs.length ? ((progressIndex + 1) / paragraphs.length) * 100 : 0}%` }} /></div>
      </div>
      <article className="reader-article">
        <p className="eyebrow">{article.source || t('Unfiled', '未分类')}</p>
        <h1 className={focusedTitle ? 'reader-article-title reader-focus-flash' : 'reader-article-title'}>{article.title}</h1>
        {paragraphs.map((paragraph, index) => {
          const paragraphAudioAsset = audioAssets.find((asset) => asset.paragraphId === paragraph.id && asset.kind === 'paragraph')
          return (
          <section
            className={[
              'reader-paragraph',
              readerSearchMatches.includes(index) ? 'search-match' : '',
              index === activeMatchedParagraphIndex ? 'active-search-match' : '',
              focusedParagraphIndex === index ? 'reader-focus-flash' : '',
            ].filter(Boolean).join(' ')}
            data-reading-index={index}
            key={paragraph.id}
          >
            <p
              data-paragraph-id={paragraph.id}
              onMouseUp={() => captureSelection(paragraph)}
              onTouchEnd={() => setTimeout(() => captureSelection(paragraph), 0)}
            >
              <AnnotatedText
                paragraphId={paragraph.id}
                text={paragraph.text}
                annotations={annotations.filter((annotation) => annotation.paragraphId === paragraph.id)}
                notes={notes.filter((note) => note.paragraphId === paragraph.id)}
                markerNumbers={markerNumbers}
                settings={settings}
                searchQuery={readerSearchQuery}
                onOpen={(items) => setActiveAnnotations(items)}
                onOpenNote={(note) => setActiveReaderNote(note)}
              />
            </p>
            <div className="paragraph-actions" aria-label={`${t('Paragraph tools', '段落工具')} ${index + 1}`}>
              <button className="paragraph-tool-button" aria-label={`${t('Paragraph', '段落')} ${index + 1} ${t('audio', '音频')}`} onClick={() => setAudioTarget({ kind: 'paragraph', article, paragraph })}>
                <Volume2 />
                <span>{t('Audio', '音频')}</span>
                {paragraphAudioAsset && <span className={paragraphAudioAsset.needsReimport ? 'audio-dot missing' : 'audio-dot'} />}
              </button>
              <button className="paragraph-tool-button" aria-label={`${t('Create note from paragraph', '从段落创建笔记')} ${index + 1}`} onClick={() => setManualExcerptTarget(paragraph)}>
                <PenTool />
                <span>{t('Excerpt', '摘录')}</span>
              </button>
              <button className="paragraph-tool-button" onClick={() => setEditingChineseNote(paragraph)}>
                <MessageSquare />
                <span>{t('Translation', '中文翻译')}</span>
              </button>
            </div>
            {showChinese && <div className="chinese-note">{paragraph.chineseNote ? renderSearchHighlightedText(paragraph.chineseNote, readerSearchQuery, 'cn-' + paragraph.id) : t('No translation yet.', '暂无中文翻译。')}</div>}
          </section>
          )
        })}
      </article>
      {selection && (
        <AnnotationDrawer
          articleId={article.id}
          selection={selection}
          notebooks={notebooks}
          noteTags={tags.filter((tag) => tag.type === 'note')}
          settings={settings}
          onClose={() => setSelection(null)}
          onSaved={async () => {
            setSelection(null)
            await loadArticle()
          }}
          onExistingNote={(note) => {
            setSelection(null)
            setActiveReaderNote(note)
          }}
        />
      )}
      {manualExcerptTarget && (
        <ManualExcerptDrawer
          paragraph={manualExcerptTarget}
          onClose={() => setManualExcerptTarget(null)}
          onContinue={(excerpt) => createManualSelection(manualExcerptTarget, excerpt)}
        />
      )}
      {editingChineseNote && (
        <ChineseNoteDrawer
          paragraph={editingChineseNote}
          onClose={() => setEditingChineseNote(null)}
          onSaved={async () => {
            setEditingChineseNote(null)
            setShowChinese(true)
            await loadArticle()
          }}
        />
      )}
      {editingArticleTags && (
        <ArticleTagsDrawer
          article={article}
          tags={tags.filter((tag) => tag.type === 'article')}
          onClose={() => setEditingArticleTags(false)}
          onSaved={async () => {
            setEditingArticleTags(false)
            await loadArticle()
          }}
        />
      )}
      {movingArticle && (
        <MoveArticleDrawer
          article={movingArticle}
          folders={folders}
          onClose={() => setMovingArticle(null)}
          onMoved={async () => {
            setMovingArticle(null)
            await loadArticle()
          }}
        />
      )}
      {menuOpen && (
        <ReaderMoreDrawer
          article={article}
          onClose={() => setMenuOpen(false)}
          onArticleDetails={() => {
            setMenuOpen(false)
            onArticleDetails()
          }}
          onEditMetadata={() => {
            setMenuOpen(false)
            onEditArticleDetails()
          }}
          onMoveFolder={() => {
            setMenuOpen(false)
            setMovingArticle(article)
          }}
          onManageParagraphs={() => {
            setMenuOpen(false)
            onManageParagraphs()
          }}
          onArticleTags={() => {
            setMenuOpen(false)
            setEditingArticleTags(true)
          }}
          onExport={async () => {
            setMenuOpen(false)
            await exportMarkdown()
          }}
          onFullAudio={() => {
            setMenuOpen(false)
            setAudioTarget({ kind: 'full_article', article })
          }}
          onToggleFavorite={async () => {
            setMenuOpen(false)
            await toggleArticleFavorite()
          }}
          onToggleArchived={async () => {
            setMenuOpen(false)
            await toggleArticleArchived()
          }}
          onDelete={async () => {
            setMenuOpen(false)
            await deleteCurrentArticle()
          }}
        />
      )}
      {audioTarget && (
        <AudioDrawer
          target={audioTarget}
          asset={
            audioTarget.kind === 'full_article'
              ? audioAssets.find((asset) => asset.kind === 'full_article')
              : audioAssets.find((asset) => asset.kind === 'paragraph' && asset.paragraphId === audioTarget.paragraph.id)
          }
          onClose={() => setAudioTarget(null)}
          onChanged={async () => {
            setAudioTarget(null)
            await loadArticle()
          }}
        />
      )}
      {activeAnnotations && (
        <AnnotationDetailDrawer
          annotations={activeAnnotations}
          notes={notes}
          notebooks={notebooks}
          noteLinks={noteLinks}
          tags={tags.filter((tag) => tag.type === 'note')}
          settings={settings}
          onClose={() => setActiveAnnotations(null)}
          onOpenNote={(note) => {
            setActiveAnnotations(null)
            setActiveReaderNote(note)
          }}
          onChanged={async () => {
            setActiveAnnotations(null)
            await loadArticle()
          }}
        />
      )}
      {activeReaderNote && (
        <NoteDetailDrawer
          note={activeReaderNote}
          tags={tags.filter((tag) => tag.type === 'note')}
          notebooks={notebooks}
          selectedNotebookIds={noteLinks.filter((link) => link.noteId === activeReaderNote.id).map((link) => link.notebookId)}
          onClose={() => setActiveReaderNote(null)}
          onChanged={async () => {
            setActiveReaderNote(null)
            await loadArticle()
          }}
        />
      )}
    </section>
  )
}

function ArticleDetailsDrawer({ articleId, onClose, onEdit }: { articleId: string; onClose: () => void; onEdit: () => void }) {
  const t = useUiText()
  const [article, setArticle] = useState<Article | undefined>()
  const [folder, setFolder] = useState<Folder | undefined>()
  const [tags, setTags] = useState<Tag[]>([])
  const [paragraphCount, setParagraphCount] = useState(0)
  const [noteCount, setNoteCount] = useState(0)
  const [annotationCount, setAnnotationCount] = useState(0)
  const [hasAudio, setHasAudio] = useState(false)
  const [hasMissingAudio, setHasMissingAudio] = useState(false)

  useEffect(() => {
    void (async () => {
      const [bundle, folders, allTags, notes] = await Promise.all([
        getArticleBundle(articleId),
        db.folders.toArray(),
        db.tags.toArray(),
        db.notes.where('articleId').equals(articleId).toArray(),
      ])
      if (!bundle.article) return
      setArticle(bundle.article)
      setFolder(folders.find((item) => item.id === (bundle.article?.folderId || 'folder_unfiled') && !item.deletedAt))
      setTags(allTags.filter((tag) => !tag.deletedAt && bundle.article?.tagIds.includes(tag.id)))
      setParagraphCount(bundle.paragraphs.length)
      setAnnotationCount(bundle.annotations.length)
      setNoteCount(notes.filter((note) => !note.deletedAt).length)
      setHasAudio(bundle.audioAssets.some((asset) => asset.kind === 'full_article'))
      setHasMissingAudio(bundle.audioAssets.some((asset) => asset.kind === 'full_article' && asset.needsReimport))
    })()
  }, [articleId])

  if (!article) return null

  return (
    <aside className="drawer-backdrop">
      <section className="note-drawer article-details-drawer" aria-label={t('Article details', '文章详情')}>
        <header className="drawer-header">
          <div><span className="drawer-handle" /><strong>{t('Article Details', '文章详情')}</strong></div>
          <button className="icon-button" onClick={onClose} aria-label={t('Close', '关闭')}><X /></button>
        </header>
        <div className="article-details-preview">
          <p className="eyebrow">{folder?.name || t('Unfiled', '未分类')}</p>
          <h2>{article.title}</h2>
          {(article.author || article.source) && <p className="article-details-meta">{[article.author, article.source].filter(Boolean).join(' · ')}</p>}
          <p className="article-details-last-read">
            <span>{t('Last read', '最后阅读')}</span>
            <time dateTime={article.lastReadAt}>{article.lastReadAt ? new Date(article.lastReadAt).toLocaleString() : t('Not read yet', '尚未阅读')}</time>
          </p>
          <div className="details-stat-grid">
            <div><strong>{paragraphCount}</strong><span>{t('Paragraphs', '段落')}</span></div>
            <div><strong>{noteCount}</strong><span>{t('Notes', '笔记')}</span></div>
            <div><strong>{annotationCount}</strong><span>{t('Marks', '标注')}</span></div>
          </div>
          <div className="article-details-status">
            {article.isFavorite && <span className="status-chip favorite-chip">{t('Favorite', '收藏')}</span>}
            {article.isArchived && <span className="status-chip">{t('Archived', '已归档')}</span>}
            {hasAudio && (
              <span className={hasMissingAudio ? 'status-chip audio-status-chip audio-missing-chip' : 'status-chip audio-status-chip'}>
                <Headphones /> {hasMissingAudio ? t('Audio needs re-import', '音频需重新导入') : t('Audio attached', '已添加音频')}
              </span>
            )}
          </div>
          {tags.length > 0 && <div className="tag-chip-row">{tags.map((tag) => <TagChip key={tag.id} tag={tag} />)}</div>}
        </div>
        <button className="primary-button article-details-edit" onClick={onEdit}><Pencil />{t('Edit details', '编辑详情')}</button>
      </section>
    </aside>
  )
}

function ArticleDetailsPage({ articleId, onBack }: { articleId: string; onBack: () => void }) {
  const t = useUiText()
  const [article, setArticle] = useState<Article | undefined>()
  const [folders, setFolders] = useState<Folder[]>([])
  const [tags, setTags] = useState<Tag[]>([])
  const [paragraphCount, setParagraphCount] = useState(0)
  const [noteCount, setNoteCount] = useState(0)
  const [annotationCount, setAnnotationCount] = useState(0)
  const [audioAsset, setAudioAsset] = useState<AudioAsset | undefined>()
  const [title, setTitle] = useState('')
  const [author, setAuthor] = useState('')
  const [source, setSource] = useState('')
  const [folderId, setFolderId] = useState('folder_unfiled')
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([])
  const [isFavorite, setIsFavorite] = useState(false)
  const [isArchived, setIsArchived] = useState(false)
  const [audioOpen, setAudioOpen] = useState(false)
  const [status, setStatus] = useState('')
  const [newArticleTagName, setNewArticleTagName] = useState('')
  const [newArticleTagColor, setNewArticleTagColor] = useState('#6D7F5F')

  const loadDetails = useCallback(async () => {
    const [bundle, folderRows, tagRows, noteRows] = await Promise.all([
      getArticleBundle(articleId),
      db.folders.toArray(),
      db.tags.where('type').equals('article').toArray(),
      db.notes.where('articleId').equals(articleId).toArray(),
    ])
    if (!bundle.article) return
    const activeNotes = noteRows.filter((note) => !note.deletedAt)
    setArticle(bundle.article)
    setFolders(folderRows.filter((folder) => !folder.deletedAt))
    setTags(tagRows.filter((tag) => !tag.deletedAt))
    setParagraphCount(bundle.paragraphs.length)
    setAnnotationCount(bundle.annotations.length)
    setNoteCount(activeNotes.length)
    setAudioAsset(bundle.audioAssets.find((asset) => asset.kind === 'full_article'))
    setTitle(bundle.article.title)
    setAuthor(bundle.article.author || '')
    setSource(bundle.article.source || '')
    setFolderId(bundle.article.folderId || 'folder_unfiled')
    setSelectedTagIds(bundle.article.tagIds)
    setIsFavorite(bundle.article.isFavorite)
    setIsArchived(bundle.article.isArchived)
  }, [articleId])

  useEffect(() => {
    void loadDetails()
  }, [loadDetails])

  function toggleTag(tagId: string) {
    setSelectedTagIds((current) => current.includes(tagId) ? current.filter((id) => id !== tagId) : [...current, tagId])
  }

  async function createArticleTag() {
    const name = newArticleTagName.trim()
    if (!name) return
    const timestamp = nowIso()
    const tag: Tag = { id: createId('tag'), type: 'article', name, colorHex: newArticleTagColor, createdAt: timestamp, updatedAt: timestamp }
    await db.tags.add(tag)
    setTags((current) => [...current, tag].sort((a, b) => a.name.localeCompare(b.name)))
    setSelectedTagIds((current) => [...current, tag.id])
    setNewArticleTagName('')
  }

  async function saveDetails() {
    if (!article) return
    const nextTitle = title.trim()
    if (!nextTitle) {
      setStatus(t('Title is required.', '标题不能为空。'))
      return
    }
    await db.articles.update(article.id, {
      title: nextTitle,
      author: author.trim() || undefined,
      source: source.trim() || undefined,
      folderId,
      tagIds: selectedTagIds,
      isFavorite,
      isArchived,
      updatedAt: nowIso(),
    })
    setStatus(t('Article details saved.', '文章详情已保存。'))
    await loadDetails()
  }

  if (!article) return <div className="empty-state">{t('Opening article details...', '正在打开文章详情...')}</div>

  return (
    <section className="article-details-page">
      <header className="reader-bar article-details-page-bar">
        <button className="icon-button" onClick={onBack} aria-label={t('Back', '返回')}><ChevronLeft /></button>
        <strong>{t('Article Details', '文章详情')}</strong>
        <button className="text-button" onClick={saveDetails}>{t('Save', '保存')}</button>
      </header>

      <div className="details-summary article-details-hero">
        <p className="eyebrow">{t('Full-screen details', '完整详情页')}</p>
        <h1>{article.title}</h1>
        <p className="article-details-meta">{[author || article.author, source || article.source].filter(Boolean).join(' · ') || t('No author or source yet', '尚未填写作者或来源')}</p>
        <div className="details-stat-grid">
          <div><strong>{paragraphCount}</strong><span>{t('Paragraphs', '段落')}</span></div>
          <div><strong>{noteCount}</strong><span>{t('Notes', '笔记')}</span></div>
          <div><strong>{annotationCount}</strong><span>{t('Marks', '标注')}</span></div>
        </div>
        <button className="secondary-button" onClick={() => setAudioOpen(true)}>
          <Headphones />
          {audioAsset?.needsReimport ? t('Audio needs re-import', '音频需重新导入') : audioAsset ? audioAsset.originalFileName : t('Add full article audio', '添加全文音频')}
        </button>
      </div>

      <div className="form-stack">
        <section className="detail-section">
          <h2>{t('Metadata', '元数据')}</h2>
        <label><span>{t('Title', '标题')}</span><input value={title} onChange={(event) => setTitle(event.target.value)} /></label>
        <label><span>{t('Author', '作者')}</span><input value={author} onChange={(event) => setAuthor(event.target.value)} /></label>
        <label><span>{t('Source', '来源')}</span><input value={source} onChange={(event) => setSource(event.target.value)} /></label>

        <label>
          <span>{t('Folder', '文件夹')}</span>
          <select value={folderId} onChange={(event) => setFolderId(event.target.value)}>
            {folders.map((folder) => <option value={folder.id} key={folder.id}>{folderDisplayName(folder, t)}</option>)}
          </select>
        </label>

        <div className="toggle-row">
          <label><input type="checkbox" checked={isFavorite} onChange={(event) => setIsFavorite(event.target.checked)} /> {t('Favorite', '收藏')}</label>
          <label><input type="checkbox" checked={isArchived} onChange={(event) => setIsArchived(event.target.checked)} /> {t('Archived', '已归档')}</label>
        </div>
        </section>

        <section className="detail-section">
          <h2>{t('Article Tags', '文章标签')}</h2>
          <div className="tag-inline-create-row">
            <input aria-label={t('New article tag name', '新文章标签名称')} placeholder={t('New article tag', '新文章标签')} value={newArticleTagName} onChange={(event) => setNewArticleTagName(event.target.value)} />
            <input aria-label={t('New article tag color', '新文章标签颜色')} type="color" value={newArticleTagColor} onChange={(event) => setNewArticleTagColor(event.target.value)} />
            <button className="mini-icon-button" aria-label={t('Add article tag', '添加文章标签')} onClick={() => void createArticleTag()}><Plus /></button>
          </div>
          {tags.length === 0 ? (
            <p className="hint">{t('Create the first article tag above.', '请在上方创建第一个文章标签。')}</p>
          ) : (
            <div className="tag-select-list">
              {tags.map((tag) => (
                <label className="tag-select-row" key={tag.id}>
                  <input type="checkbox" checked={selectedTagIds.includes(tag.id)} onChange={() => toggleTag(tag.id)} />
                  <TagChip tag={tag} />
                </label>
              ))}
            </div>
          )}
        </section>

        {status && <p className="hint restore-status">{status}</p>}
        <button className="primary-button" onClick={saveDetails}>{t('Save article details', '保存文章详情')}</button>
      </div>

      {audioOpen && (
        <AudioDrawer
          target={{ kind: 'full_article', article }}
          asset={audioAsset}
          onClose={() => setAudioOpen(false)}
          onChanged={async () => {
            setAudioOpen(false)
            await loadDetails()
          }}
        />
      )}
    </section>
  )
}

function ReaderMoreDrawer({
  article,
  onClose,
  onArticleDetails,
  onEditMetadata,
  onMoveFolder,
  onManageParagraphs,
  onArticleTags,
  onExport,
  onFullAudio,
  onToggleFavorite,
  onToggleArchived,
  onDelete,
}: {
  article: Article
  onClose: () => void
  onArticleDetails: () => void
  onEditMetadata: () => void
  onMoveFolder: () => void
  onManageParagraphs: () => void
  onArticleTags: () => void
  onExport: () => void
  onFullAudio: () => void
  onToggleFavorite: () => void
  onToggleArchived: () => void
  onDelete: () => void
}) {
  const t = useUiText()
  return (
    <aside className="drawer-backdrop">
      <section className="note-drawer" aria-label={t('Reader more menu', '阅读器更多菜单')}>
        <header className="drawer-header">
          <div>
            <span className="drawer-handle" />
            <strong>{t('Reader Menu', '阅读器菜单')}</strong>
          </div>
          <button className="icon-button" onClick={onClose} aria-label={t('Close', '关闭')}><X /></button>
        </header>

        <blockquote>{article.title}</blockquote>

        <div className="reader-menu-actions">
          <button onClick={onArticleDetails}><BookOpen /><span>{t('View details', '查看详情')}</span></button>
          <button onClick={onEditMetadata}><Pencil /><span>{t('Rename / edit metadata', '重命名 / 编辑元数据')}</span></button>
          <button onClick={onMoveFolder}><FolderIcon /><span>{t('Move folder', '移动文件夹')}</span></button>
          <button onClick={onManageParagraphs}><BookOpen /><span>{t('Manage paragraphs', '管理段落')}</span></button>
          <button onClick={onArticleTags}><Tags /><span>{t('Edit article tags', '编辑文章标签')}</span></button>
          <button onClick={onFullAudio}><Headphones /><span>{t('Full article audio', '全文音频')}</span></button>
          <button onClick={onToggleFavorite}><Star /><span>{article.isFavorite ? t('Unfavorite article', '取消收藏文章') : t('Favorite article', '收藏文章')}</span></button>
          <button onClick={onToggleArchived}><Archive /><span>{article.isArchived ? t('Unarchive article', '取消归档文章') : t('Archive article', '归档文章')}</span></button>
          <button onClick={onExport}><Save /><span>{t('Export Markdown', '导出 Markdown')}</span></button>
          <button className="danger-menu-button" onClick={onDelete}><Trash2 /><span>{t('Delete article', '删除文章')}</span></button>
        </div>
      </section>
    </aside>
  )
}

function ChineseNoteDrawer({
  paragraph,
  onClose,
  onSaved,
}: {
  paragraph: Paragraph
  onClose: () => void
  onSaved: () => void
}) {
  const t = useUiText()
  const [note, setNote] = useState(paragraph.chineseNote || '')
  const [error, setError] = useState('')

  async function save() {
    try {
      await updateParagraphChineseNote(paragraph.id, note)
      onSaved()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save Chinese note.')
    }
  }

  return (
    <aside className="drawer-backdrop">
      <section className="note-drawer" aria-label="Chinese note drawer">
        <header className="drawer-header">
          <div>
            <span className="drawer-handle" />
            <strong>{t('Chinese Translation', '中文翻译')}</strong>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close"><X /></button>
        </header>

        <blockquote>{paragraph.text}</blockquote>

        <label className="drawer-field">
          <span>{t('Manual Chinese translation', '手动中文翻译')}</span>
          <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={7} />
        </label>
        <p className="hint">{t('This is user-written. LinguaNote does not generate translations automatically.', '此内容由用户手动填写。LinguaNote 不会自动生成翻译。')}</p>

        {error && <p className="drawer-error">{error}</p>}
        <button className="primary-button" onClick={save}>{t('Save Chinese translation', '保存中文翻译')}</button>
      </section>
    </aside>
  )
}

function TagChip({ tag }: { tag: Tag }) {
  return (
    <span className="tag-chip">
      <span style={{ background: tag.colorHex }} />
      {tag.name}
    </span>
  )
}

function ArticleTagsDrawer({
  article,
  tags,
  onClose,
  onSaved,
}: {
  article: Article
  tags: Tag[]
  onClose: () => void
  onSaved: () => void
}) {
  const t = useUiText()
  const [selected, setSelected] = useState(() => new Set(article.tagIds))
  const [availableTags, setAvailableTags] = useState(tags)
  const [newTagName, setNewTagName] = useState('')
  const [newTagColor, setNewTagColor] = useState('#6D7F5F')

  function toggle(tagId: string) {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(tagId)) {
        next.delete(tagId)
      } else {
        next.add(tagId)
      }
      return next
    })
  }

  async function createTag() {
    const name = newTagName.trim()
    if (!name) return
    const timestamp = nowIso()
    const tag: Tag = {
      id: createId('tag'),
      type: 'article',
      name,
      colorHex: newTagColor,
      createdAt: timestamp,
      updatedAt: timestamp,
    }
    await db.tags.add(tag)
    setAvailableTags((current) => [...current, tag].sort((a, b) => a.name.localeCompare(b.name)))
    setSelected((current) => new Set([...current, tag.id]))
    setNewTagName('')
  }

  async function save() {
    await db.articles.update(article.id, {
      tagIds: Array.from(selected),
      updatedAt: nowIso(),
    })
    onSaved()
  }

  return (
    <aside className="drawer-backdrop">
      <section className="note-drawer" aria-label="Article tags drawer">
        <header className="drawer-header">
          <div>
            <span className="drawer-handle" />
            <strong>{t('Article Tags', '文章标签')}</strong>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close"><X /></button>
        </header>

        <blockquote>{article.title}</blockquote>

        <div className="tag-inline-create-row">
          <input aria-label={t('New article tag name', '新文章标签名称')} placeholder={t('New article tag', '新文章标签')} value={newTagName} onChange={(event) => setNewTagName(event.target.value)} />
          <input aria-label={t('New article tag color', '新文章标签颜色')} type="color" value={newTagColor} onChange={(event) => setNewTagColor(event.target.value)} />
          <button className="mini-icon-button" aria-label={t('Add article tag', '添加文章标签')} onClick={() => void createTag()}><Plus /></button>
        </div>

        {availableTags.length === 0 ? (
          <p className="hint">{t('Create the first article tag above.', '请在上方创建第一个文章标签。')}</p>
        ) : (
          <div className="tag-select-list">
            {availableTags.map((tag) => (
              <label className="tag-select-row" key={tag.id}>
                <input type="checkbox" checked={selected.has(tag.id)} onChange={() => toggle(tag.id)} />
                <TagChip tag={tag} />
              </label>
            ))}
          </div>
        )}

        <button className="primary-button" onClick={save}>{t('Save article tags', '保存文章标签')}</button>
      </section>
    </aside>
  )
}

function AudioDrawer({
  target,
  asset,
  onClose,
  onChanged,
}: {
  target: { kind: 'full_article'; article: Article } | { kind: 'paragraph'; article: Article; paragraph: Paragraph }
  asset?: AudioAsset
  onClose: () => void
  onChanged: () => void
}) {
  const t = useUiText()
  const [note, setNote] = useState(asset?.note || '')
  const [speed, setSpeed] = useState<1 | 1.25 | 1.5 | 2>(1)
  const [playing, setPlaying] = useState(false)
  const [error, setError] = useState('')
  const audioRef = useRef(new Audio())
  const title = target.kind === 'full_article' ? t('Full Article Audio', '全文音频') : t('Paragraph Audio', '段落音频')
  const needsReimport = Boolean(asset?.needsReimport)

  useEffect(() => {
    let cancelled = false
    db.settings.get('default').then((appSettings) => {
      if (!cancelled && appSettings) setSpeed(appSettings.defaultPlaybackSpeed)
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const audio = audioRef.current
    if (!asset || asset.needsReimport) return
    audio.src = asset.localUri
    audio.playbackRate = speed
    audio.onended = () => setPlaying(false)
    return () => {
      audio.pause()
      audio.src = ''
    }
  }, [asset, speed])

  useEffect(() => {
    audioRef.current.playbackRate = speed
  }, [speed])

  async function upload(file: File | undefined) {
    if (!file) return
    try {
      await saveAudioAsset({
        article: target.article,
        paragraphId: target.kind === 'paragraph' ? target.paragraph.id : undefined,
        kind: target.kind,
        file,
        note,
      })
      onChanged()
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Could not save audio.')
    }
  }

  async function saveNote() {
    if (!asset) return
    await updateAudioNote(asset.id, note)
    onChanged()
  }

  async function togglePlayback() {
    if (!asset) return
    if (asset.needsReimport) {
      setError(t('This audio file was not included in the backup. Re-import the file to play it offline.', '此音频文件未随备份恢复。请重新导入音频文件后再播放。'))
      return
    }
    if (playing) {
      audioRef.current.pause()
      setPlaying(false)
      return
    }
    try {
      await audioRef.current.play()
      setPlaying(true)
    } catch (playError) {
      setError(playError instanceof Error ? playError.message : 'Could not play audio.')
    }
  }

  async function remove() {
    if (!asset) return
    if (!window.confirm(t('Delete this imported audio file?', '删除这个已导入的音频文件？'))) return
    await deleteAudioAsset(asset.id)
    onChanged()
  }

  return (
    <aside className="drawer-backdrop">
      <section className="note-drawer" aria-label="Audio drawer">
        <header className="drawer-header">
          <div>
            <span className="drawer-handle" />
            <strong>{title}</strong>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close"><X /></button>
        </header>

        {target.kind === 'paragraph' && <blockquote>{target.paragraph.text}</blockquote>}

        <div className="audio-summary">
          <Headphones />
          <div>
            <strong>{asset?.originalFileName || t('No audio imported', '尚未导入音频')}</strong>
            <span>
              {needsReimport
                ? t('Audio file was not included in the backup. Re-import to play.', '音频文件未随备份恢复，请重新导入后播放。')
                : asset ? t('Available offline after import', '导入后可离线播放') : t('Import mp3, m4a, wav, or ogg', '导入 mp3、m4a、wav 或 ogg')}
            </span>
          </div>
        </div>

        <label className="file-action audio-file-action">
          <Archive />
          <span>{asset ? t('Replace audio file', '替换音频文件') : t('Import audio file', '导入音频文件')}</span>
          <input type="file" accept="audio/mpeg,audio/mp4,audio/wav,audio/ogg,.mp3,.m4a,.wav,.ogg" onChange={(event) => upload(event.target.files?.[0])} />
        </label>

        <label className="drawer-field">
          <span>{t('Audio note', '音频备注')}</span>
          <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={3} />
        </label>

        <div className="speed-row">
          {[1, 1.25, 1.5, 2].map((value) => (
            <button className={speed === value ? 'tool-chip active' : 'tool-chip'} key={value} onClick={() => setSpeed(value as 1 | 1.25 | 1.5 | 2)}>
              {value}x
            </button>
          ))}
        </div>

        <div className="audio-actions">
          <button className="secondary-button" disabled={!asset || needsReimport} onClick={togglePlayback}>
            {playing ? <Pause /> : <Play />}
            {playing ? t('Pause', '暂停') : t('Play', '播放')}
          </button>
          <button className="secondary-button" disabled={!asset} onClick={saveNote}>{t('Save note', '保存备注')}</button>
          <button className="danger-action-button" disabled={!asset} onClick={remove}>
            <Trash2 />
            {t('Delete', '删除')}
          </button>
        </div>

        {needsReimport && <p className="drawer-error">{t('This audio file was not included in the backup. Re-import the file to play it offline.', '此音频文件未随备份恢复。请重新导入音频文件后再播放。')}</p>}
        {asset?.isPossiblyMismatched && <p className="drawer-error">{t('This paragraph was edited after audio import. The audio may no longer match.', '该段落在导入音频后已被编辑，音频可能不再匹配。')}</p>}
        {error && <p className="drawer-error">{error}</p>}
      </section>
    </aside>
  )
}

function ManageParagraphs({ articleId, onBack }: { articleId: string; onBack: () => void }) {
  const t = useUiText()
  const [article, setArticle] = useState<Article | undefined>()
  const [paragraphs, setParagraphs] = useState<Paragraph[]>([])
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [insertAfterId, setInsertAfterId] = useState<string | null | undefined>(undefined)
  const [insertText, setInsertText] = useState('')
  const [status, setStatus] = useState('')

  const load = useCallback(async () => {
    const bundle = await getArticleBundle(articleId)
    setArticle(bundle.article)
    setParagraphs(bundle.paragraphs)
    setDrafts(Object.fromEntries(bundle.paragraphs.map((paragraph) => [paragraph.id, paragraph.text])))
  }, [articleId])

  useEffect(() => {
    void load()
  }, [load])

  async function saveParagraph(paragraph: Paragraph) {
    const nextText = drafts[paragraph.id]?.trim() || ''
    if (!nextText || nextText === paragraph.text) return
    const confirmed = window.confirm(t('Editing a locked paragraph clears annotations in this paragraph and marks linked notes as paragraph-edited. Continue?', '编辑已锁定段落会清除该段落内的标注，并将关联笔记标记为“原段落已编辑”。继续吗？'))
    if (!confirmed) return
    await editLockedParagraph(paragraph.id, nextText)
    setStatus(t('Paragraph updated. Existing annotations in that paragraph were cleared.', '段落已更新，该段落内原有标注已清除。'))
    await load()
  }

  async function removeParagraph(paragraph: Paragraph) {
    const confirmed = window.confirm(t('Delete this paragraph? Its annotations and paragraph audio will be deleted. Linked notes will be kept and marked as paragraph-deleted.', '删除这个段落？它的标注和段落音频会被删除，关联笔记会保留并标记为“原段落已删除”。'))
    if (!confirmed) return
    await deleteParagraph(paragraph.id)
    setStatus(t('Paragraph deleted.', '段落已删除。'))
    await load()
  }

  async function insert() {
    if (!insertText.trim()) return
    await insertParagraph(articleId, insertAfterId ?? null, insertText)
    setInsertAfterId(undefined)
    setInsertText('')
    setStatus(t('Paragraph inserted.', '段落已插入。'))
    await load()
  }

  async function move(paragraph: Paragraph, direction: 'up' | 'down') {
    await moveParagraph(articleId, paragraph.id, direction)
    setStatus(t('Paragraph order updated.', '段落顺序已更新。'))
    await load()
  }

  if (!article) return <div className="empty-state">{t('Opening paragraph manager...', '正在打开段落管理...')}</div>

  return (
    <section>
      <header className="reader-bar">
        <button className="icon-button" onClick={onBack}><ChevronLeft /></button>
        <strong>{t('Manage Paragraphs', '管理段落')}</strong>
        <button className="text-button" onClick={() => setInsertAfterId(null)}>{t('Insert', '插入')}</button>
      </header>

      <div className="manage-heading">
        <p className="eyebrow">{article.title}</p>
        <h1>{paragraphs.length} {t('paragraphs', '个段落')}</h1>
      </div>

      {insertAfterId === null && (
        <InsertParagraphPanel
          label="Insert at beginning"
          text={insertText}
          setText={setInsertText}
          onSave={insert}
          onCancel={() => {
            setInsertAfterId(undefined)
            setInsertText('')
          }}
        />
      )}

      <div className="manage-list">
        {paragraphs.map((paragraph, index) => (
          <article className="manage-paragraph" key={paragraph.id}>
            <div className="manage-paragraph-header">
              <strong>P{index + 1}</strong>
              <div className="manage-actions">
                <button className="mini-icon-button" disabled={index === 0} onClick={() => move(paragraph, 'up')} aria-label={`${t('Move paragraph', '移动段落')} ${index + 1} ${t('up', '上移')}`}>
                  <ArrowUp />
                </button>
                <button className="mini-icon-button" disabled={index === paragraphs.length - 1} onClick={() => move(paragraph, 'down')} aria-label={`${t('Move paragraph', '移动段落')} ${index + 1} ${t('down', '下移')}`}>
                  <ArrowDown />
                </button>
                <button className="mini-icon-button" onClick={() => setInsertAfterId(paragraph.id)} aria-label={`${t('Insert after paragraph', '在段落后插入')} ${index + 1}`}>
                  <Plus />
                </button>
                <button className="danger-icon-button" onClick={() => removeParagraph(paragraph)} aria-label={`${t('Delete paragraph', '删除段落')} ${index + 1}`}>
                  <Trash2 />
                </button>
              </div>
            </div>
            <textarea
              value={drafts[paragraph.id] || ''}
              onChange={(event) => setDrafts((current) => ({ ...current, [paragraph.id]: event.target.value }))}
              rows={5}
            />
            <button className="secondary-button" onClick={() => saveParagraph(paragraph)}>
              <Save /> {t('Save paragraph', '保存段落')}
            </button>
            {insertAfterId === paragraph.id && (
              <InsertParagraphPanel
                label={`Insert after P${index + 1}`}
                text={insertText}
                setText={setInsertText}
                onSave={insert}
                onCancel={() => {
                  setInsertAfterId(null)
                  setInsertText('')
                }}
              />
            )}
          </article>
        ))}
      </div>

      {status && <p className="hint restore-status">{status}</p>}
    </section>
  )
}

function InsertParagraphPanel({
  label,
  text,
  setText,
  onSave,
  onCancel,
}: {
  label: string
  text: string
  setText: (text: string) => void
  onSave: () => void
  onCancel: () => void
}) {
  const t = useUiText()
  return (
    <div className="insert-panel">
      <label>
        <span>{label}</span>
        <textarea value={text} onChange={(event) => setText(event.target.value)} rows={4} />
      </label>
      <div className="insert-actions">
        <button className="secondary-button" onClick={onCancel}>{t('Cancel', '取消')}</button>
        <button className="primary-button" onClick={onSave}>{t('Insert paragraph', '插入段落')}</button>
      </div>
    </div>
  )
}

function AnnotatedText({
  paragraphId,
  text,
  annotations,
  notes,
  markerNumbers,
  settings,
  searchQuery,
  onOpen,
  onOpenNote,
}: {
  paragraphId: string
  text: string
  annotations: Annotation[]
  notes: Note[]
  markerNumbers: Map<string, number>
  settings?: AppSettings
  searchQuery: string
  onOpen: (annotations: Annotation[]) => void
  onOpenNote: (note: Note) => void
}) {
  const styleSettings = annotationStyleSettings(settings)
  const ordered = [...annotations]
    .filter((annotation) => annotation.startOffset >= 0 && annotation.endOffset <= text.length)
    .sort((a, b) => a.startOffset - b.startOffset || b.endOffset - a.endOffset)
  const groups = ordered.reduce<Array<{ startOffset: number; endOffset: number; annotations: Annotation[]; notes: Note[] }>>((result, annotation) => {
    const existing = result.find((group) => group.startOffset === annotation.startOffset && group.endOffset === annotation.endOffset)
    if (existing) {
      existing.annotations.push(annotation)
    } else {
      result.push({ startOffset: annotation.startOffset, endOffset: annotation.endOffset, annotations: [annotation], notes: [] })
    }
    return result
  }, [])
  for (const note of notes) {
    const startOffset = note.startOffset ?? text.indexOf(note.selectedText)
    const endOffset = note.endOffset ?? (startOffset >= 0 ? startOffset + note.selectedText.length : -1)
    if (startOffset < 0 || endOffset > text.length || endOffset <= startOffset) continue
    const existing = groups.find((group) => group.startOffset === startOffset && group.endOffset === endOffset)
    if (existing) existing.notes.push(note)
    else groups.push({ startOffset, endOffset, annotations: [], notes: [note] })
  }
  groups.sort((a, b) => a.startOffset - b.startOffset || b.endOffset - a.endOffset)

  const segments: React.ReactNode[] = []
  let cursor = 0

  for (const group of groups) {
    if (group.startOffset < cursor) continue
    if (group.startOffset > cursor) {
      segments.push(...renderSearchHighlightedText(text.slice(cursor, group.startOffset), searchQuery, `plain-${cursor}`))
    }

    const highlight = group.annotations.find((annotation) => annotation.type === 'highlight')
    const underline = group.annotations.find((annotation) => annotation.type === 'underline')
    const comment = group.annotations.find((annotation) => annotation.type === 'comment')
    const displayAnnotation = highlight || underline || comment || group.annotations[0]
    const markerNumber = markerNumbers.get(`${paragraphId}:${group.startOffset}:${group.endOffset}`)
    const className = [
      'annotation-mark',
      highlight ? 'mark-highlight' : '',
      underline ? `mark-underline ${underline.underlineStyle || 'single'}` : '',
      comment ? 'mark-comment' : '',
      group.annotations.some((annotation) => annotation.needsReview) ? 'mark-needs-review' : '',
    ].filter(Boolean).join(' ')

    segments.push(
      <button
        className={className}
        style={{
          '--mark-color': displayAnnotation?.colorHex || (highlight ? styleSettings.defaultHighlight.hex : styleSettings.defaultUnderline.hex),
          '--mark-opacity': String(styleSettings.highlightOpacity),
          '--mark-underline-thickness': `${styleSettings.underlineThickness}px`,
        } as React.CSSProperties}
        title={comment?.commentText || group.notes[0]?.userNote || displayAnnotation?.selectedText || group.notes[0]?.selectedText}
        key={`${group.annotations.map((annotation) => annotation.id).join('-')}-${group.notes.map((note) => note.id).join('-')}`}
        onClick={(event) => {
          event.stopPropagation()
          if (group.annotations.length) onOpen(group.annotations)
          else if (group.notes[0]) onOpenNote(group.notes[0])
        }}
      >
        <span className="annotation-mark-text">{renderSearchHighlightedText(text.slice(group.startOffset, group.endOffset), searchQuery, `mark-${group.startOffset}`)}</span>
        {(comment || group.notes.length > 0) && markerNumber && <sup className="note-marker">{markerNumber}</sup>}
      </button>,
    )
    cursor = group.endOffset
  }

  if (cursor < text.length) {
    segments.push(...renderSearchHighlightedText(text.slice(cursor), searchQuery, `plain-${cursor}`))
  }

  return <>{segments}</>
}

function renderSearchHighlightedText(text: string, searchQuery: string, keyPrefix: string) {
  const query = searchQuery.trim()
  if (!query) return [text]

  const normalizedText = text.toLowerCase()
  const normalizedQuery = query.toLowerCase()
  const parts: React.ReactNode[] = []
  let cursor = 0
  let matchIndex = normalizedText.indexOf(normalizedQuery)

  while (matchIndex >= 0) {
    if (matchIndex > cursor) {
      parts.push(text.slice(cursor, matchIndex))
    }

    const endIndex = matchIndex + query.length
    parts.push(
      <mark className="reader-search-term" key={`${keyPrefix}-${matchIndex}`}>
        {text.slice(matchIndex, endIndex)}
      </mark>,
    )
    cursor = endIndex
    matchIndex = normalizedText.indexOf(normalizedQuery, cursor)
  }

  if (cursor < text.length) {
    parts.push(text.slice(cursor))
  }

  return parts
}

function AnnotationDetailDrawer({
  annotations,
  notes,
  notebooks,
  noteLinks,
  tags,
  settings,
  onClose,
  onOpenNote,
  onChanged,
}: {
  annotations: Annotation[]
  notes: Note[]
  notebooks: Notebook[]
  noteLinks: NoteNotebook[]
  tags: Tag[]
  settings?: AppSettings
  onClose: () => void
  onOpenNote: (note: Note) => void
  onChanged: () => void
}) {
  const t = useUiText()
  const [items, setItems] = useState(annotations)
  const [error, setError] = useState('')
  const styleSettings = annotationStyleSettings(settings)
  const linkedNotes = notes.filter((note) =>
    !note.deletedAt &&
    annotations.some((annotation) =>
      note.annotationId === annotation.id ||
      (
        note.paragraphId === annotation.paragraphId &&
        note.startOffset === annotation.startOffset &&
        note.endOffset === annotation.endOffset
      ),
    ),
  )
  const linkedNotebookIds = new Set(noteLinks.filter((link) => linkedNotes.some((note) => note.id === link.noteId)).map((link) => link.notebookId))
  const linkedNotebooks = notebooks.filter((notebook) => linkedNotebookIds.has(notebook.id))
  const linkedTagIds = new Set(linkedNotes.flatMap((note) => note.tagIds))
  const linkedTags = tags.filter((tag) => linkedTagIds.has(tag.id))
  const firstItem = items[0]

  function updateLocal(id: string, changes: Partial<Annotation>) {
    setItems((current) => current.map((item) => item.id === id ? { ...item, ...changes } : item))
  }

  async function save(item: Annotation) {
    try {
      await updateAnnotation({
        id: item.id,
        colorName: item.colorName,
        colorHex: item.colorHex,
        underlineStyle: item.underlineStyle,
        commentText: item.commentText,
      })
      onChanged()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : t('Could not update annotation.', '无法更新标注。'))
    }
  }

  async function remove(item: Annotation) {
    if (!window.confirm(t('Delete this annotation? The note created with it will also be deleted.', '删除这个标注？随它创建的对应笔记也会一起删除。'))) {
      return
    }
    try {
      await deleteAnnotation(item.id)
      onChanged()
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : t('Could not delete annotation.', '无法删除标注。'))
    }
  }

  return (
    <aside className="drawer-backdrop">
      <section className="note-drawer" aria-label={t('Annotation detail drawer', '标注详情抽屉')}>
        <header className="drawer-header">
          <div>
            <span className="drawer-handle" />
            <strong>{t('Annotation Detail', '标注详情')}</strong>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close"><X /></button>
        </header>

        <blockquote>{firstItem?.selectedText}</blockquote>

        {firstItem && (
          <section className="drawer-metadata-panel" aria-label={t('Annotation metadata', '标注元数据')}>
            <div><strong>{t('Range', '位置')}</strong><span>{firstItem.startOffset} - {firstItem.endOffset}</span></div>
            <div><strong>{t('Styles', '样式')}</strong><span>{items.map((item) => item.type).join(' · ')}</span></div>
            <div><strong>{t('Linked notes', '关联笔记')}</strong><span>{linkedNotes.length}</span></div>
            <div><strong>{t('Review state', '复核状态')}</strong><span>{items.some((item) => item.needsReview) ? t('Needs review', '需要复核') : t('OK', '正常')}</span></div>
          </section>
        )}

        {(linkedNotes.length > 0 || linkedNotebooks.length > 0 || linkedTags.length > 0) && (
          <section className="drawer-linked-panel" aria-label={t('Linked note context', '关联笔记上下文')}>
            <div className="section-title">{t('Linked Note Context', '关联笔记上下文')}</div>
            {linkedNotes.map((note) => (
              <article className="linked-note-card" key={note.id}>
                {note.userNote && <p>{note.userNote}</p>}
                <div className="note-card-footer">
                  {note.isFavorite && <span className="status-chip favorite-chip">{t('Favorite', '收藏')}</span>}
                  {note.originalStatus !== 'available' && <span className="status-chip">{noteOriginalStatusLabel(note.originalStatus, t)}</span>}
                  <button className="secondary-button" onClick={() => onOpenNote(note)}>{t('Manage note & notebooks', '管理笔记与笔记本')}</button>
                </div>
              </article>
            ))}
            {linkedNotebooks.length > 0 && <div className="notebook-picker">{linkedNotebooks.map((notebook) => <span className="notebook-chip active" key={notebook.id}><NotebookSignal notebook={notebook} compact />{notebookDisplayName(notebook, t)}</span>)}</div>}
            {linkedTags.length > 0 && <div className="tag-chip-row">{linkedTags.map((tag) => <TagChip tag={tag} key={tag.id} />)}</div>}
          </section>
        )}

        <div className="annotation-detail-list">
          {items.map((item) => (
            <article className="annotation-detail-card" key={item.id}>
              <div className="annotation-detail-title">
                <strong>{annotationTypeLabel(item.type, t)}</strong>
              </div>
              {item.needsReview && <p className="annotation-review-warning">{t('This restored annotation no longer matches its saved text. Review or recreate it before relying on the range.', '此恢复标注与保存的文本不一致。请先复核或重新创建标注。')}</p>}

              {item.type === 'highlight' && (
                <div className="swatch-row">
                  {styleSettings.highlightColors.map((color) => (
                    <button
                      className={item.colorHex === color.hex ? 'swatch-chip active' : 'swatch-chip'}
                      key={color.id}
                      onClick={() => updateLocal(item.id, { colorName: color.name, colorHex: color.hex })}
                    >
                      <span style={{ background: color.hex }} />
                      {annotationColorLabel(color.name, t)}
                    </button>
                  ))}
                </div>
              )}

              {item.type === 'underline' && (
                <>
                  <div className="swatch-row">
                    {styleSettings.underlineColors.map((color) => (
                      <button className={item.colorHex === color.hex ? 'swatch-chip active' : 'swatch-chip'} key={color.id} onClick={() => updateLocal(item.id, { colorName: color.name, colorHex: color.hex })}>
                        <span style={{ background: color.hex }} />{annotationColorLabel(color.name, t)}
                      </button>
                    ))}
                  </div>
                  <div className="tool-row annotation-underline-style-row underline-style-picker" role="group" aria-label={t('Underline style', '下划线样式')}>
                    {(['single', 'wavy', 'dotted'] as const).map((style) => (
                    <button
                      className={item.underlineStyle === style ? 'underline-style-chip active' : 'underline-style-chip'}
                      key={style}
                      onClick={() => updateLocal(item.id, { underlineStyle: style, colorHex: item.colorHex || styleSettings.defaultUnderline.hex })}
                      aria-label={underlineStyleLabel(style, t)}
                    >
                      <UnderlineStyleSample style={style} />
                    </button>
                    ))}
                  </div>
                </>
              )}

              {item.type === 'comment' && (
                <label className="drawer-field">
                  <span>{t('Comment', '注释')}</span>
                  <textarea value={item.commentText || ''} onChange={(event) => updateLocal(item.id, { commentText: event.target.value })} rows={4} />
                </label>
              )}

              <div className="annotation-detail-actions">
                <button className="secondary-button" onClick={() => save(item)}>{t('Save', '保存')} {annotationTypeLabel(item.type, t)}</button>
                <button className="danger-action-button annotation-delete-action" onClick={() => remove(item)} aria-label={`Delete ${item.type}`}>
                  <Trash2 />
                  <span>{t('Delete', '删除')}</span>
                </button>
              </div>
            </article>
          ))}
        </div>

        {error && <p className="drawer-error">{error}</p>}
      </section>
    </aside>
  )
}

function AnnotationDrawer({
  articleId,
  selection,
  notebooks,
  noteTags,
  settings,
  onClose,
  onSaved,
  onExistingNote,
}: {
  articleId: string
  selection: { paragraph: Paragraph; selectedText: string; startOffset: number; endOffset: number }
  notebooks: Notebook[]
  noteTags: Tag[]
  settings?: AppSettings
  onClose: () => void
  onSaved: () => void
  onExistingNote: (note: Note) => void
}) {
  const t = useUiText()
  const [useHighlight, setUseHighlight] = useState(true)
  const [useUnderline, setUseUnderline] = useState(false)
  const [useComment, setUseComment] = useState(false)
  const [commentText, setCommentText] = useState('')
  const [saveAsNote, setSaveAsNote] = useState(true)
  const [noteText, setNoteText] = useState('')
  const [notebookIds, setNotebookIds] = useState<string[]>(notebooks.slice(0, 1).map((notebook) => notebook.id))
  const [noteTagIds, setNoteTagIds] = useState<string[]>([])
  const [error, setError] = useState('')
  const [expanded, setExpanded] = useState(false)
  const [notebookManagerOpen, setNotebookManagerOpen] = useState(false)
  const styleSettings = annotationStyleSettings(settings)
  const [highlightColorId, setHighlightColorId] = useState(styleSettings.defaultHighlight.id)
  const [underlineColorId, setUnderlineColorId] = useState(styleSettings.defaultUnderline.id)
  const [underlineStyle, setUnderlineStyle] = useState<'single' | 'wavy' | 'dotted'>('single')
  const highlightColor = styleSettings.highlightColors.find((color) => color.id === highlightColorId) || styleSettings.defaultHighlight
  const underlineColor = styleSettings.underlineColors.find((color) => color.id === underlineColorId) || styleSettings.defaultUnderline
  const initialNotebookIds = notebooks.slice(0, 1).map((notebook) => notebook.id)
  const isDirty = useHighlight !== true || useUnderline || useComment || Boolean(commentText.trim()) || saveAsNote !== true || Boolean(noteText.trim()) || notebookIds.join(',') !== initialNotebookIds.join(',') || noteTagIds.length > 0 || highlightColor.id !== styleSettings.defaultHighlight.id || underlineColor.id !== styleSettings.defaultUnderline.id || underlineStyle !== 'single'

  function closeDrawer() {
    if (!isDirty || window.confirm(t('Discard unsaved annotation changes?', '放弃未保存的标注更改？'))) onClose()
  }

  function toggleNotebook(id: string) {
    setNotebookIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])
  }

  function toggleNoteTag(id: string) {
    setNoteTagIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])
  }

  async function save() {
    const types = [
      useHighlight ? 'highlight' : undefined,
      useUnderline ? 'underline' : undefined,
      useComment ? 'comment' : undefined,
    ].filter(Boolean) as Array<'highlight' | 'underline' | 'comment'>

    if (!types.length && !saveAsNote) {
      setError(t('Choose an annotation style or save the excerpt as a note.', '请选择标注样式或将摘录保存为笔记。'))
      return
    }

    try {
      const result = await saveAnnotationDraft({
        articleId,
        paragraphId: selection.paragraph.id,
        selectedText: selection.selectedText,
        startOffset: selection.startOffset,
        endOffset: selection.endOffset,
        types,
        commentText,
        colorName: highlightColor.name,
        colorHex: highlightColor.hex,
        underlineColorName: underlineColor.name,
        underlineColorHex: underlineColor.hex,
        underlineStyle,
        saveAsNote,
        noteText,
        notebookIds: saveAsNote ? notebookIds : [],
        noteTagIds: saveAsNote ? noteTagIds : [],
      })
      if (result.existingNote) {
        onExistingNote(result.existingNote)
        return
      }
      onSaved()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : t('Could not save annotation.', '无法保存标注。'))
    }
  }

  return (
    <aside className="drawer-backdrop">
      <section className={expanded ? 'note-drawer expanded' : 'note-drawer'} aria-label={t('Annotation and note drawer', '标注与笔记抽屉')}>
        <header className="drawer-header">
          <div>
            <span className="drawer-handle" />
            <strong>{t('Annotation & Note', '标注与笔记')}</strong>
          </div>
          <div className="drawer-header-actions"><button className="icon-button" onClick={() => setExpanded((value) => !value)} aria-label={expanded ? t('Collapse drawer', '收起抽屉') : t('Expand drawer', '展开抽屉')}>{expanded ? <Minimize2 /> : <Maximize2 />}</button><button className="icon-button" onClick={closeDrawer} aria-label="Close"><X /></button></div>
        </header>

        <blockquote>{selection.selectedText}</blockquote>

        <div className="tool-row">
          <button className={useHighlight ? 'tool-chip active' : 'tool-chip'} onClick={() => {
            setUseHighlight(true)
            setUseUnderline(false)
          }}>
            <Highlighter /> {t('Highlight', '高亮')}
          </button>
          <button className={useUnderline ? 'tool-chip active' : 'tool-chip'} onClick={() => {
            setUseUnderline(true)
            setUseHighlight(false)
          }}>
            <Underline /> {t('Underline', '下划线')}
          </button>
          <button className={useComment ? 'tool-chip active' : 'tool-chip'} onClick={() => setUseComment(!useComment)}>
            <MessageSquare /> {t('Comment', '注释')}
          </button>
        </div>
        {useHighlight && <div className="swatch-row">{styleSettings.highlightColors.map((color) => <button className={color.id === highlightColor.id ? 'swatch-chip active' : 'swatch-chip'} key={color.id} onClick={() => setHighlightColorId(color.id)}><span style={{ background: color.hex }} />{annotationColorLabel(color.name, t)}</button>)}</div>}
        {useUnderline && <><div className="swatch-row">{styleSettings.underlineColors.map((color) => <button className={color.id === underlineColor.id ? 'swatch-chip active' : 'swatch-chip'} key={color.id} onClick={() => setUnderlineColorId(color.id)}><span style={{ background: color.hex }} />{annotationColorLabel(color.name, t)}</button>)}</div><div className="tool-row annotation-underline-style-row underline-style-picker" role="group" aria-label={t('Underline style', '下划线样式')}>{(['single', 'wavy', 'dotted'] as const).map((style) => <button className={underlineStyle === style ? 'underline-style-chip active' : 'underline-style-chip'} key={style} onClick={() => setUnderlineStyle(style)} aria-label={underlineStyleLabel(style, t)}><UnderlineStyleSample style={style} /></button>)}</div></>}
        <section className="annotation-style-summary" aria-label={t('Style summary', '样式摘要')}>
          <strong>{t('Style summary', '样式摘要')}</strong>
          <span>{[useHighlight ? t('Highlight', '高亮') + ': ' + annotationColorLabel(highlightColor.name, t) : '', useUnderline ? t('Underline', '下划线') + ': ' + annotationColorLabel(underlineColor.name, t) + ' (' + underlineStyleLabel(underlineStyle, t) + ')' : '', useComment ? t('Comment', '注释') : '', saveAsNote ? t('Notebook note', '笔记本笔记') : ''].filter(Boolean).join(' · ') || t('No annotation style selected', '未选择标注样式')}</span>
        </section>

        <section className="drawer-metadata-panel" aria-label={t('Selection metadata', '选区元数据')}>
          <div><strong>{t('Paragraph', '段落')}</strong><span>{selection.paragraph.orderIndex + 1}</span></div>
          <div><strong>{t('Range', '位置')}</strong><span>{selection.startOffset} - {selection.endOffset}</span></div>
          <div><strong>{t('Notebooks', '笔记本')}</strong><span>{saveAsNote ? notebookIds.length : 0}</span></div>
          <div><strong>{t('Note tags', '笔记标签')}</strong><span>{saveAsNote ? noteTagIds.length : 0}</span></div>
        </section>

        {useComment && (
          <label className="drawer-field">
            <span>{t('Comment', '注释')}</span>
            <textarea value={commentText} onChange={(event) => setCommentText(event.target.value)} rows={3} />
          </label>
        )}

        <label className="check-row">
          <input type="checkbox" checked={saveAsNote} onChange={(event) => setSaveAsNote(event.target.checked)} />
          <span>{t('Save excerpt to notebooks', '将摘录保存到笔记本')}</span>
        </label>

        {saveAsNote && (
          <>
            <label className="drawer-field">
              <span>{t('Notebook note', '笔记本笔记')}</span>
              <textarea value={noteText} onChange={(event) => setNoteText(event.target.value)} rows={4} />
            </label>
            <button className="secondary-button drawer-manage-button" onClick={() => setNotebookManagerOpen((current) => !current)}><NotebookTabs />{notebookManagerOpen ? t('Hide notebooks', '收起笔记本') : t('Manage notebooks', '管理笔记本')}</button>
            {notebookManagerOpen && <div className="notebook-picker">{notebooks.map((notebook) => <button className={notebookIds.includes(notebook.id) ? 'notebook-chip active' : 'notebook-chip'} key={notebook.id} onClick={() => toggleNotebook(notebook.id)}><NotebookSignal notebook={notebook} compact />{notebookDisplayName(notebook, t)}</button>)}</div>}
            <div className="section-title">{t('Note tags', '笔记标签')}</div>
            {noteTags.length === 0 ? <p className="hint">{t('Create note tags in Settings first.', '请先在设置中创建笔记标签。')}</p> : <div className="tag-select-list">{noteTags.map((tag) => <label className="tag-select-row" key={tag.id}><input type="checkbox" checked={noteTagIds.includes(tag.id)} onChange={() => toggleNoteTag(tag.id)} /><TagChip tag={tag} /></label>)}</div>}
          </>
        )}

        {error && <p className="drawer-error">{error}</p>}
        <button className="primary-button" onClick={save}>{t('Save', '保存')}</button>
      </section>
    </aside>
  )
}

function ManualExcerptDrawer({
  paragraph,
  onClose,
  onContinue,
}: {
  paragraph: Paragraph
  onClose: () => void
  onContinue: (excerpt: string) => void
}) {
  const t = useUiText()
  const [excerpt, setExcerpt] = useState('')
  const [error, setError] = useState('')
  const trimmedExcerpt = excerpt.trim()

  function continueToAnnotation() {
    if (!trimmedExcerpt) {
      setError(t('Enter an excerpt before continuing.', '请先输入摘录内容。'))
      return
    }
    setError('')
    onContinue(trimmedExcerpt)
  }

  return (
    <aside className="drawer-backdrop">
      <section className="note-drawer" aria-label={t('Manual excerpt drawer', '手动摘录抽屉')}>
        <header className="drawer-header">
          <div>
            <span className="drawer-handle" />
            <strong>{t('Create Excerpt', '创建摘录')}</strong>
          </div>
          <button className="icon-button" onClick={onClose} aria-label={t('Close', '关闭')}><X /></button>
        </header>

        <blockquote>{paragraph.text}</blockquote>

        <label className="drawer-field">
          <span>{t('Excerpt text', '摘录文本')}</span>
          <textarea
            value={excerpt}
            onChange={(event) => {
              setExcerpt(event.target.value)
              if (error) setError('')
            }}
            placeholder={t('Type or paste the phrase you want to save from this paragraph.', '输入或粘贴你想从本段保存的词句。')}
            rows={4}
          />
        </label>

        {!paragraph.text.includes(trimmedExcerpt) && trimmedExcerpt && (
          <p className="hint manual-excerpt-hint">{t('This excerpt is not an exact match in the paragraph, so it will be saved as a paragraph note without precise text highlighting.', '这段摘录不是本段中的完全匹配文本，因此会作为段落笔记保存，不会精确高亮到原文位置。')}</p>
        )}

        {error && <p className="drawer-error">{error}</p>}
        <div className="manual-excerpt-actions">
          <button className="secondary-button" onClick={() => setExcerpt(paragraph.text)}>{t('Use whole paragraph', '使用整段')}</button>
          <button className="primary-button" disabled={!trimmedExcerpt} onClick={continueToAnnotation}>{t('Continue to annotation', '继续标注')}</button>
        </div>
      </section>
    </aside>
  )
}

function Notebooks({ openArticle }: { openArticle: (articleId: string) => void }) {
  const t = useUiText()
  const [mode, setMode] = useState<'all' | 'notebooks' | 'tags'>('all')
  const [selectedNotebookId, setSelectedNotebookId] = useState<string | null>(null)
  const [selectedNoteTagId, setSelectedNoteTagId] = useState<string | null>(null)
  const [noteSearchQuery, setNoteSearchQuery] = useState('')
  const [favoriteOnly, setFavoriteOnly] = useState(false)
  const [noteSort, setNoteSort] = useState<'recent' | 'oldest' | 'source'>('recent')
  const [notebooks, setNotebooks] = useState<Notebook[]>([])
  const [notes, setNotes] = useState<Note[]>([])
  const [articles, setArticles] = useState<Article[]>([])
  const [noteLinks, setNoteLinks] = useState<NoteNotebook[]>([])
  const [tags, setTags] = useState<Tag[]>([])
  const [editingNote, setEditingNote] = useState<Note | null>(null)
  const [editingNotebook, setEditingNotebook] = useState<Notebook | null>(null)
  const [isNotebookComposerOpen, setIsNotebookComposerOpen] = useState(false)
  const [newNotebookName, setNewNotebookName] = useState('')
  const [newNotebookColor, setNewNotebookColor] = useState('#6D7F5F')
  const [newNotebookIcon, setNewNotebookIcon] = useState<NotebookIconId>('sentence')
  const [newNotebookInitials, setNewNotebookInitials] = useState('')
  const [newNoteTagName, setNewNoteTagName] = useState('')
  const [newNoteTagColor, setNewNoteTagColor] = useState('#C9DCCF')
  const [exportStatus, setExportStatus] = useState('')
  const [isExportConfirmOpen, setIsExportConfirmOpen] = useState(false)

  const loadReviewData = useCallback(async () => {
    const [notebookRows, noteRows, articleRows, linkRows, tagRows] = await Promise.all([
      db.notebooks.toArray(),
      db.notes.orderBy('updatedAt').reverse().toArray(),
      db.articles.toArray(),
      db.noteNotebooks.toArray(),
      db.tags.toArray(),
    ])
    setNotebooks(notebookRows.filter((item) => !item.deletedAt))
    setNotes(noteRows.filter((item) => !item.deletedAt))
    setArticles(articleRows.filter((item) => !item.deletedAt))
    setNoteLinks(linkRows)
    setTags(tagRows.filter((tag) => !tag.deletedAt && tag.type === 'note'))
  }, [])

  useEffect(() => {
    void loadReviewData()
  }, [loadReviewData])

  const notebookById = useMemo(() => {
    return new Map(notebooks.map((notebook) => [notebook.id, notebook]))
  }, [notebooks])

  const articleById = useMemo(() => {
    return new Map(articles.map((article) => [article.id, article]))
  }, [articles])

  const notebookCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const link of noteLinks) {
      const note = notes.find((item) => item.id === link.noteId)
      if (note && !note.deletedAt) {
        counts.set(link.notebookId, (counts.get(link.notebookId) || 0) + 1)
      }
    }
    return counts
  }, [noteLinks, notes])

  const noteTagCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const note of notes) {
      if (note.deletedAt) continue
      for (const tagId of note.tagIds) {
        counts.set(tagId, (counts.get(tagId) || 0) + 1)
      }
    }
    return counts
  }, [notes])

  const tagById = useMemo(() => {
    return new Map(tags.map((tag) => [tag.id, tag]))
  }, [tags])

  const selectedNotebook = selectedNotebookId ? notebookById.get(selectedNotebookId) : undefined
  const selectedNoteTag = selectedNoteTagId ? tagById.get(selectedNoteTagId) : undefined
  const newNotebookPreview: Notebook = {
    id: 'notebook_preview',
    name: newNotebookName.trim() || t('New notebook', '新笔记本'),
    colorHex: newNotebookColor,
    icon: newNotebookIcon,
    initials: normalizeNotebookInitials(newNotebookInitials) || undefined,
    isPinned: true,
    createdAt: '',
    updatedAt: '',
  }
  const normalizedNoteSearch = noteSearchQuery.trim().toLowerCase()
  const filteredNotes = notes
    .filter((note) => selectedNotebookId ? noteLinks.some((link) => link.noteId === note.id && link.notebookId === selectedNotebookId) : true)
    .filter((note) => selectedNoteTagId ? note.tagIds.includes(selectedNoteTagId) : true)
    .filter((note) => favoriteOnly ? note.isFavorite : true)
    .filter((note) => {
      if (!normalizedNoteSearch) return true
      const article = note.articleId ? articleById.get(note.articleId) : undefined
      const haystack = [
        note.selectedText,
        note.userNote,
        article?.title,
        article?.author,
        article?.source,
      ].filter(Boolean).join(' ').toLowerCase()
      return haystack.includes(normalizedNoteSearch)
    })
    .sort((a, b) => {
      if (noteSort === 'oldest') return a.createdAt.localeCompare(b.createdAt)
      if (noteSort === 'source') {
        const sourceA = a.articleId ? articleById.get(a.articleId)?.title || '' : ''
        const sourceB = b.articleId ? articleById.get(b.articleId)?.title || '' : ''
        return sourceA.localeCompare(sourceB) || b.updatedAt.localeCompare(a.updatedAt)
      }
      return b.updatedAt.localeCompare(a.updatedAt)
    })

  function notebooksForNote(noteId: string) {
    return noteLinks
      .filter((link) => link.noteId === noteId)
      .map((link) => notebookById.get(link.notebookId))
      .filter((notebook): notebook is Notebook => Boolean(notebook))
  }

  async function createNotebook() {
    const name = newNotebookName.trim()
    if (!name) return
    const timestamp = nowIso()
    await db.notebooks.add({
      id: createId('notebook'),
      name,
      colorHex: newNotebookColor,
      icon: newNotebookIcon,
      initials: normalizeNotebookInitials(newNotebookInitials) || undefined,
      isPinned: true,
      createdAt: timestamp,
      updatedAt: timestamp,
    })
    setNewNotebookName('')
    setNewNotebookInitials('')
    setIsNotebookComposerOpen(false)
    await loadReviewData()
  }

  async function createNoteTagFromShelf() {
    const name = newNoteTagName.trim()
    const colorHex = normalizeHexColor(newNoteTagColor)
    if (!name || !colorHex) return
    const timestamp = nowIso()
    await db.tags.add({
      id: createId('tag'),
      type: 'note',
      name,
      colorHex,
      createdAt: timestamp,
      updatedAt: timestamp,
    })
    setNewNoteTagName('')
    await loadReviewData()
  }

  function cancelNotebookComposer() {
    setNewNotebookName('')
    setNewNotebookColor('#6D7F5F')
    setNewNotebookIcon('sentence')
    setNewNotebookInitials('')
    setIsNotebookComposerOpen(false)
  }

  async function updateNotebook(notebook: Notebook, patch: Partial<Pick<Notebook, 'name' | 'description' | 'colorHex' | 'icon' | 'initials' | 'isPinned'>>) {
    await db.notebooks.update(notebook.id, {
      ...patch,
      updatedAt: nowIso(),
    })
    await loadReviewData()
  }

  async function deleteNotebook(notebook: Notebook) {
    if (!window.confirm(`${t('Delete notebook', '删除笔记本')} "${notebook.name}"? ${t('Notes will remain in All Notes.', '笔记会保留在全部笔记中。')}`)) return
    const timestamp = nowIso()
    await db.transaction('rw', db.notebooks, db.noteNotebooks, async () => {
      await db.notebooks.update(notebook.id, { deletedAt: timestamp, updatedAt: timestamp })
      await db.noteNotebooks.where('notebookId').equals(notebook.id).delete()
    })
    if (selectedNotebookId === notebook.id) setSelectedNotebookId(null)
    await loadReviewData()
  }

  async function exportCurrentNotes() {
    try {
      const titleParts = [selectedNotebook ? notebookDisplayName(selectedNotebook, t) : undefined, selectedNoteTag?.name, normalizedNoteSearch ? `${t('Search', '搜索')} ${noteSearchQuery.trim()}` : undefined].filter(Boolean)
      const result = await exportNotesMarkdown({
        notebookId: selectedNotebookId || undefined,
        noteIds: filteredNotes.map((note) => note.id),
        title: titleParts.length ? titleParts.join(' - ') : t('All Notes', '全部笔记'),
      })
      if (result.markdown) downloadTextFile(result.fileName, result.markdown, 'text/markdown')
      setExportStatus(`${t('Exported', '已导出')} ${result.fileName}.`)
    } catch (error) {
      setExportStatus(error instanceof Error ? error.message : t('Export failed.', '导出失败。'))
    }
  }

  const exportScopeLabel = selectedNotebook
    ? notebookDisplayName(selectedNotebook, t)
    : selectedNoteTag
      ? selectedNoteTag.name
      : normalizedNoteSearch
        ? t('Search', '搜索') + '：' + noteSearchQuery.trim()
        : t('All Notes', '全部笔记')

  const notebookComposerPanel = !isNotebookComposerOpen ? (
    <button className="notebook-composer-open" onClick={() => setIsNotebookComposerOpen(true)}>
      <Plus />
      <span>{t('Create notebook', '创建笔记本')}</span>
    </button>
  ) : (
    <section className="notebook-composer" aria-label={t('Create notebook', '创建笔记本')}>
      <div className="notebook-composer-preview">
        <NotebookSignal notebook={newNotebookPreview} />
        <div>
          <strong>{newNotebookPreview.name}</strong>
          <span>{t(notebookIconOption(newNotebookIcon).label[0], notebookIconOption(newNotebookIcon).label[1])}</span>
        </div>
      </div>
      <div className="notebook-editor-fields">
        <label>
          <span>{t('Name', '名称')}</span>
          <input aria-label={t('New notebook name', '新笔记本名称')} placeholder={t('New notebook', '新笔记本')} value={newNotebookName} onChange={(event) => setNewNotebookName(event.target.value)} />
        </label>
        <label>
          <span>{t('Initials', '缩写')}</span>
          <input aria-label={t('Notebook initials', '笔记本缩写')} placeholder={t('ABC', '缩写')} value={newNotebookInitials} maxLength={3} onChange={(event) => setNewNotebookInitials(normalizeNotebookInitials(event.target.value))} />
        </label>
        <label>
          <span>{t('Custom color', '自定义颜色')}</span>
          <input aria-label={t('New notebook color', '新笔记本颜色')} type="color" value={newNotebookColor} onChange={(event) => setNewNotebookColor(event.target.value)} />
        </label>
      </div>
      <div className="notebook-icon-grid" role="list" aria-label={t('Notebook icon presets', '笔记本图标预设')}>
        {notebookIconCatalog.map((option) => {
          const Icon = option.icon
          return (
            <button className={newNotebookIcon === option.id ? 'active' : ''} key={option.id} onClick={() => setNewNotebookIcon(option.id)} type="button">
              <Icon />
              <span>{t(option.label[0], option.label[1])}</span>
            </button>
          )
        })}
      </div>
      <div className="notebook-color-row" aria-label={t('Notebook color presets', '笔记本颜色预设')}>
        {notebookColorPresets.map((color) => (
          <button className={newNotebookColor === color ? 'active' : ''} key={color} onClick={() => setNewNotebookColor(color)} type="button" aria-label={`${t('Notebook color', '笔记本颜色')} ${color}`}>
            <span style={{ background: color }} />
          </button>
        ))}
      </div>
      <div className="notebook-composer-actions">
        <button className="secondary-button" onClick={cancelNotebookComposer}>{t('Cancel', '取消')}</button>
        <button className="primary-button" onClick={createNotebook}><Plus />{t('Create notebook', '创建笔记本')}</button>
      </div>
    </section>
  )

  return (
    <section className="review-page">
      <header className="page-header">
        <div>
          <p className="eyebrow">{t('Review flow', '复习流程')}</p>
          <h1>{mode === 'all' ? t('All Notes', '全部笔记') : mode === 'notebooks' ? t('Notebooks', '笔记本') : t('Tags', '标签')}</h1>
        </div>
        <button className="icon-button" aria-label={t('Export notes markdown', '导出笔记 Markdown')} onClick={() => setIsExportConfirmOpen(true)}><Download /></button>
      </header>
      {exportStatus && <p className="hint export-status">{exportStatus}</p>}
      <div className="segmented review-mode-segmented">
        <button className={mode === 'all' ? 'active' : ''} onClick={() => { setMode('all'); setSelectedNotebookId(null) }}>{t('All Notes', '全部笔记')}</button>
        <button className={mode === 'notebooks' ? 'active' : ''} onClick={() => setMode('notebooks')}>{t('Notebooks', '笔记本')}</button>
        <button className={mode === 'tags' ? 'active' : ''} onClick={() => { setMode('tags'); setSelectedNotebookId(null) }}>{t('Tags', '标签')}</button>
      </div>
      {mode === 'notebooks' && notebookComposerPanel}
      {mode === 'tags' && (
        <section className="note-tag-composer" aria-label={t('Create note tag', '创建笔记标签')}>
          <div className="note-tag-composer-preview" style={{ '--tag-color': normalizeHexColor(newNoteTagColor) || '#C9DCCF' } as CSSProperties}>
            <span />
            <div>
              <strong>{newNoteTagName.trim() || t('New note tag', '新笔记标签')}</strong>
              <small>{t('Note tag', '笔记标签')}</small>
            </div>
          </div>
          <input aria-label={t('New note tag name', '新笔记标签名称')} placeholder={t('New note tag', '新笔记标签')} value={newNoteTagName} onChange={(event) => setNewNoteTagName(event.target.value)} />
          <ColorHexField label={t('New note tag color', '新笔记标签颜色')} value={newNoteTagColor} onChange={setNewNoteTagColor} />
          <button className="primary-button" disabled={!newNoteTagName.trim() || !normalizeHexColor(newNoteTagColor)} onClick={() => void createNoteTagFromShelf()} aria-label={t('Create note tag', '创建笔记标签')}><Plus /></button>
        </section>
      )}
      {mode !== 'notebooks' && <div className="note-review-controls">
        <button className={favoriteOnly ? 'note-filter-button active' : 'note-filter-button'} onClick={() => setFavoriteOnly(!favoriteOnly)}>
          <Star className={favoriteOnly ? 'tiny-icon fill' : 'tiny-icon'} /> {t('Favorites', '收藏')}
        </button>
        <label className={selectedNoteTagId ? 'note-filter-button note-tag-filter-control active' : 'note-filter-button note-tag-filter-control'}>
          <Tags className="tiny-icon" />
          <select value={selectedNoteTagId || ''} onChange={(event) => setSelectedNoteTagId(event.target.value || null)} aria-label={t('Filter notes', '筛选笔记')}>
            <option value="">{t('Filter', '筛选')}</option>
            {tags.map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}
          </select>
        </label>
        <label className="note-sort-control">
          <span>{t('Sort', '排序')}</span>
          <select value={noteSort} onChange={(event) => setNoteSort(event.target.value as typeof noteSort)}>
            <option value="recent">{t('Recently updated', '最近更新')}</option>
            <option value="oldest">{t('Oldest first', '最早创建')}</option>
            <option value="source">{t('Source article', '来源文章')}</option>
          </select>
        </label>
      </div>}
      {mode !== 'notebooks' && <label className="search-field note-search-field">
        <Search />
        <input
          value={noteSearchQuery}
          placeholder={t('Search notes, excerpts, sources', '搜索笔记、摘录和来源')}
          onChange={(event) => setNoteSearchQuery(event.target.value)}
        />
      </label>}

      {mode !== 'notebooks' && (selectedNotebook || selectedNoteTag || normalizedNoteSearch || favoriteOnly) && (
        <div className="active-filter-row">
          {selectedNotebook && <button onClick={() => setSelectedNotebookId(null)}>{t('Notebook', '笔记本')}：{notebookDisplayName(selectedNotebook, t)}<X /></button>}
          {selectedNoteTag && <button onClick={() => setSelectedNoteTagId(null)}>{t('Tag', '标签')}：{selectedNoteTag.name}<X /></button>}
          {favoriteOnly && <button onClick={() => setFavoriteOnly(false)}>{t('Favorites', '收藏')}<X /></button>}
          {normalizedNoteSearch && <button onClick={() => setNoteSearchQuery('')}>{t('Search', '搜索')}：{noteSearchQuery.trim()}<X /></button>}
        </div>
      )}

      {mode === 'all' && (filteredNotes.length ? (
        <>
          <div className="section-title note-results-title">
            {mode === 'all' && !selectedNotebook && !selectedNoteTag && !normalizedNoteSearch && !favoriteOnly
              ? t('Recent notes', '最近笔记')
              : t('Filtered notes', '筛选结果')}
          </div>
          <div className="note-list">
            {filteredNotes.map((note) => (
              <NoteCard
                key={note.id}
                note={note}
                article={note.articleId ? articleById.get(note.articleId) : undefined}
                notebooks={notebooksForNote(note.id)}
                tags={tags.filter((tag) => note.tagIds.includes(tag.id))}
                onOpen={() => setEditingNote(note)}
                onOpenArticle={note.articleId ? () => openArticle(note.articleId as string) : undefined}
                onFilterNotebook={(notebookId) => {
                  setMode('notebooks')
                  setSelectedNotebookId(notebookId)
                }}
                onFilterTag={setSelectedNoteTagId}
              />
            ))}
          </div>
        </>
      ) : (
        <div className="empty-state">
          <NotebookTabs />
          <strong>{selectedNotebook || selectedNoteTag || normalizedNoteSearch || favoriteOnly ? t('No notes match this filter', '没有符合此筛选条件的笔记') : t('No saved notes yet', '还没有已保存的笔记')}</strong>
          <span>{selectedNotebook || selectedNoteTag || normalizedNoteSearch || favoriteOnly ? t('Clear the active filter/search or save more excerpts.', '清除筛选或搜索条件，或保存更多摘录。') : t('Highlight or save text from Reader to build your review flow.', '在阅读器中高亮或保存文字，建立你的复习内容。')}</span>
        </div>
      ))}

      {mode === 'notebooks' && (
        <>
          <div className="section-title notebook-results-title">{t('Notebook shelf', '笔记本书架')}</div>
          <div className="notebook-list review-notebook-list">
            {notebooks.map((notebook) => (
              <article
                className={selectedNotebookId === notebook.id ? 'notebook-row active' : 'notebook-row'}
                key={notebook.id}
              >
                <span className="notebook-spine" style={{ background: notebook.colorHex }} />
                <button className="notebook-row-main" onClick={() => setSelectedNotebookId(selectedNotebookId === notebook.id ? null : notebook.id)}>
                  <NotebookSignal notebook={notebook} />
                  <span>
                    <strong>{notebookDisplayName(notebook, t)}</strong>
                    <p>{notebookDisplayDescription(notebook, t) || t('No description', '暂无描述')}</p>
                  </span>
                </button>
                <span className="count-pill">{notebookCounts.get(notebook.id) || 0}</span>
                <div className="notebook-actions">
                  <button aria-label={`${notebook.isPinned ? t('Unpin', '取消置顶') : t('Pin', '置顶')} ${notebookDisplayName(notebook, t)}`} onClick={() => updateNotebook(notebook, { isPinned: !notebook.isPinned })}>
                    <Star className={notebook.isPinned ? 'tiny-icon fill' : 'tiny-icon'} />
                  </button>
                  <button aria-label={`${t('Customize notebook', '自定义笔记本')} ${notebookDisplayName(notebook, t)}`} onClick={() => setEditingNotebook(notebook)}>
                    <Pencil className="tiny-icon" />
                  </button>
                  <button aria-label={`${t('Delete notebook', '删除笔记本')} ${notebookDisplayName(notebook, t)}`} onClick={() => deleteNotebook(notebook)}>
                    <Trash2 className="tiny-icon" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </>
      )}

      {mode === 'tags' && (
        <>
          <div className="section-title notebook-results-title">{t('Note tags', '笔记标签')}</div>
          {tags.length === 0 ? (
            <div className="empty-state note-tag-empty">
              <Tags />
              <strong>{t('No note tags yet', '还没有笔记标签')}</strong>
              <span>{t('Create tags to collect notes by theme.', '创建标签，把笔记按主题收拢。')}</span>
            </div>
          ) : (
            <div className="note-tag-shelf-list">
              {tags.map((tag) => (
                <article className="note-tag-shelf-card" key={tag.id} style={{ '--tag-color': tag.colorHex } as CSSProperties}>
                  <button className="note-tag-shelf-main" onClick={() => { setMode('all'); setSelectedNoteTagId(tag.id) }}>
                    <span className="note-tag-shelf-dot" />
                    <span>
                      <strong>{tag.name}</strong>
                      <small>{noteTagCounts.get(tag.id) || 0} {t('notes', '条笔记')}</small>
                    </span>
                  </button>
                  <span className="count-pill">{noteTagCounts.get(tag.id) || 0}</span>
                </article>
              ))}
            </div>
          )}
        </>
      )}
      {editingNote && (
        <NoteDetailDrawer
          note={editingNote}
          tags={tags}
          notebooks={notebooks}
          selectedNotebookIds={noteLinks.filter((link) => link.noteId === editingNote.id).map((link) => link.notebookId)}
          onClose={() => setEditingNote(null)}
          onChanged={async () => {
            setEditingNote(null)
            await loadReviewData()
          }}
        />
      )}
      {editingNotebook && (
        <NotebookVisualEditor
          notebook={editingNotebook}
          noteCount={notebookCounts.get(editingNotebook.id) || 0}
          onClose={() => setEditingNotebook(null)}
          onSaved={async () => {
            setEditingNotebook(null)
            await loadReviewData()
          }}
          onDeleted={async () => {
            if (selectedNotebookId === editingNotebook.id) setSelectedNotebookId(null)
            setEditingNotebook(null)
            await loadReviewData()
          }}
        />
      )}
      {isExportConfirmOpen && (
        <NotesExportConfirmationDrawer
          noteCount={filteredNotes.length}
          scopeLabel={exportScopeLabel}
          onClose={() => setIsExportConfirmOpen(false)}
          onConfirm={() => {
            setIsExportConfirmOpen(false)
            void exportCurrentNotes()
          }}
        />
      )}
    </section>
  )
}

function NotesExportConfirmationDrawer({
  noteCount,
  scopeLabel,
  onClose,
  onConfirm,
}: {
  noteCount: number
  scopeLabel: string
  onClose: () => void
  onConfirm: () => void
}) {
  const t = useUiText()
  return (
    <aside className="drawer-backdrop">
      <section className="note-drawer notes-export-confirmation" aria-label={t('Confirm notes export', '确认导出笔记')}>
        <header className="drawer-header">
          <div>
            <span className="drawer-handle" />
            <strong>{t('Export notes?', '导出笔记？')}</strong>
          </div>
          <button className="icon-button" onClick={onClose} aria-label={t('Close', '关闭')}><X /></button>
        </header>
        <div className="notes-export-summary">
          <span><Download /></span>
          <div>
            <strong>{scopeLabel}</strong>
            <p>{noteCount} {t('notes will be exported as a Markdown file.', '条笔记将导出为 Markdown 文件。')}</p>
          </div>
        </div>
        <p className="hint">{t('The export includes excerpts, your notes, source articles, tags, and notebook information.', '导出会包含摘录、笔记内容、来源文章、标签和笔记本信息。')}</p>
        <div className="drawer-action-row">
          <button className="secondary-button" onClick={onClose}>{t('Cancel', '取消')}</button>
          <button className="primary-button" onClick={onConfirm}><Download />{t('Export Markdown', '导出 Markdown')}</button>
        </div>
      </section>
    </aside>
  )
}

function NotebookVisualEditor({
  notebook,
  noteCount,
  onClose,
  onSaved,
  onDeleted,
}: {
  notebook: Notebook
  noteCount: number
  onClose: () => void
  onSaved: () => void
  onDeleted: () => void
}) {
  const t = useUiText()
  const [name, setName] = useState(notebookDisplayName(notebook, t))
  const [description, setDescription] = useState(notebookDisplayDescription(notebook, t) || '')
  const [icon, setIcon] = useState<NotebookIconId>(notebookIconOption(notebook.icon).id)
  const [initials, setInitials] = useState(notebook.initials || '')
  const [colorHex, setColorHex] = useState(notebook.colorHex)
  const [isPinned, setIsPinned] = useState(notebook.isPinned)
  const [error, setError] = useState('')
  const previewNotebook: Notebook = {
    ...notebook,
    name: name.trim() || notebook.name,
    description: description.trim(),
    icon,
    initials: normalizeNotebookInitials(initials) || undefined,
    colorHex,
    isPinned,
  }

  async function save() {
    const trimmedName = name.trim()
    if (!trimmedName) {
      setError(t('Notebook name is required.', '请输入笔记本名称。'))
      return
    }
    await db.notebooks.update(notebook.id, {
      name: trimmedName,
      description: description.trim() || undefined,
      icon,
      initials: normalizeNotebookInitials(initials) || undefined,
      colorHex,
      isPinned,
      updatedAt: nowIso(),
    })
    onSaved()
  }

  async function remove() {
    if (!window.confirm(`${t('Delete notebook', '删除笔记本')} "${notebookDisplayName(notebook, t)}"? ${t('Notes will remain in All Notes.', '笔记会保留在全部笔记中。')}`)) return
    const timestamp = nowIso()
    await db.transaction('rw', db.notebooks, db.noteNotebooks, async () => {
      await db.notebooks.update(notebook.id, { deletedAt: timestamp, updatedAt: timestamp })
      await db.noteNotebooks.where('notebookId').equals(notebook.id).delete()
    })
    onDeleted()
  }

  return (
    <aside className="drawer-backdrop">
      <section className="note-drawer notebook-visual-editor" aria-label={t('Notebook visual editor', '笔记本视觉编辑器')}>
        <header className="drawer-header">
          <div>
            <span className="drawer-handle" />
            <strong>{t('Customize Notebook', '自定义笔记本')}</strong>
          </div>
          <button className="icon-button" onClick={onClose} aria-label={t('Close', '关闭')}><X /></button>
        </header>

        <div className="notebook-editor-preview">
          <span className="notebook-spine" style={{ background: colorHex }} />
          <NotebookSignal notebook={previewNotebook} />
          <div>
            <strong>{name.trim() || notebookDisplayName(notebook, t)}</strong>
            <span>{description.trim() || t('No description', '暂无描述')}</span>
            <small>{noteCount} {t('notes', '条笔记')} · {t(notebookIconOption(icon).label[0], notebookIconOption(icon).label[1])}</small>
          </div>
        </div>

        <div className="notebook-editor-fields">
          <label>
            <span>{t('Name', '名称')}</span>
            <input value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <label>
            <span>{t('Description', '描述')}</span>
            <textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={3} />
          </label>
          <label>
            <span>{t('Initials', '缩写')}</span>
            <input value={initials} maxLength={3} onChange={(event) => setInitials(normalizeNotebookInitials(event.target.value))} />
          </label>
          <label>
            <span>{t('Custom color', '自定义颜色')}</span>
            <input type="color" value={colorHex} onChange={(event) => setColorHex(event.target.value)} />
          </label>
        </div>

        <div className="notebook-icon-grid" role="list" aria-label={t('Notebook icon presets', '笔记本图标预设')}>
          {notebookIconCatalog.map((option) => {
            const Icon = option.icon
            return (
              <button className={icon === option.id ? 'active' : ''} key={option.id} onClick={() => setIcon(option.id)} type="button">
                <Icon />
                <span>{t(option.label[0], option.label[1])}</span>
              </button>
            )
          })}
        </div>

        <div className="notebook-color-row" aria-label={t('Notebook color presets', '笔记本颜色预设')}>
          {notebookColorPresets.map((color) => (
            <button className={colorHex === color ? 'active' : ''} key={color} onClick={() => setColorHex(color)} type="button" aria-label={`${t('Notebook color', '笔记本颜色')} ${color}`}>
              <span style={{ background: color }} />
            </button>
          ))}
        </div>

        <label className="check-row">
          <input type="checkbox" checked={isPinned} onChange={(event) => setIsPinned(event.target.checked)} />
          <span>{t('Pin notebook', '置顶笔记本')}</span>
        </label>

        {error && <p className="drawer-error">{error}</p>}
        <div className="notebook-editor-actions">
          <button className="primary-button" onClick={save}>{t('Save notebook', '保存笔记本')}</button>
          <button className="danger-action-button" onClick={remove}>{t('Delete', '删除')}</button>
        </div>
      </section>
    </aside>
  )
}

function NoteCard({
  note,
  article,
  notebooks,
  tags,
  onOpen,
  onOpenArticle,
  onFilterNotebook,
  onFilterTag,
}: {
  note: Note
  article?: Article
  notebooks: Notebook[]
  tags: Tag[]
  onOpen: () => void
  onOpenArticle?: () => void
  onFilterNotebook: (notebookId: string) => void
  onFilterTag: (tagId: string) => void
}) {
  const t = useUiText()
  return (
    <article className={note.isFavorite ? 'note-card favorite' : 'note-card'}>
      <p>{note.selectedText}</p>
      {note.userNote && <span>{note.userNote}</span>}
      <div className="note-source-row">
        <small>{article ? article.title : note.articleId ? t('Source article unavailable', '来源文章不可用') : t('Standalone note', '独立笔记')}</small>
        {notebooks.length > 0 && (
          <div className="note-notebook-row">
            {notebooks.map((notebook) => (
              <button className="notebook-chip small" key={notebook.id} onClick={() => onFilterNotebook(notebook.id)}>
                <NotebookSignal notebook={notebook} compact />
                {notebookDisplayName(notebook, t)}
              </button>
            ))}
          </div>
        )}
        <div className="note-source-actions">
          {onOpenArticle && <button onClick={onOpenArticle}>{t('Open in article', '在文章中打开')}</button>}
          <button onClick={onOpen}>{t('Edit note', '编辑笔记')}</button>
        </div>
      </div>
      <div className="note-card-footer">
        {note.isFavorite && <span className="status-chip favorite-chip">{t('Favorite', '收藏')}</span>}
        {note.originalStatus !== 'available' && <span className="status-chip">{noteOriginalStatusLabel(note.originalStatus, t)}</span>}
        {tags.map((tag) => (
          <button className="tag-chip filter-chip" key={tag.id} onClick={() => onFilterTag(tag.id)}>
            <span style={{ background: tag.colorHex }} />
            {tag.name}
          </button>
        ))}
      </div>
    </article>
  )
}

function NoteDetailDrawer({
  note,
  tags,
  notebooks,
  selectedNotebookIds,
  onClose,
  onChanged,
}: {
  note: Note
  tags: Tag[]
  notebooks: Notebook[]
  selectedNotebookIds: string[]
  onClose: () => void
  onChanged: () => void
}) {
  const t = useUiText()
  const [userNote, setUserNote] = useState(note.userNote || '')
  const [selectedTags, setSelectedTags] = useState(() => new Set(note.tagIds))
  const [selectedNotebooks, setSelectedNotebooks] = useState(() => new Set(selectedNotebookIds))
  const [isFavorite, setIsFavorite] = useState(note.isFavorite)
  const [availableTags, setAvailableTags] = useState(tags)
  const [newNoteTagName, setNewNoteTagName] = useState('')
  const [newNoteTagColor, setNewNoteTagColor] = useState('#6D7F5F')
  const [expanded, setExpanded] = useState(false)
  const sortedInitialTags = [...note.tagIds].sort().join(',')
  const sortedInitialNotebooks = [...selectedNotebookIds].sort().join(',')
  const isDirty = userNote !== (note.userNote || '') ||
    isFavorite !== note.isFavorite ||
    [...selectedTags].sort().join(',') !== sortedInitialTags ||
    [...selectedNotebooks].sort().join(',') !== sortedInitialNotebooks

  function closeDrawer() {
    if (!isDirty || window.confirm(t('Discard unsaved note changes?', '放弃未保存的笔记更改？'))) onClose()
  }

  function toggleTag(tagId: string) {
    setSelectedTags((current) => {
      const next = new Set(current)
      if (next.has(tagId)) {
        next.delete(tagId)
      } else {
        next.add(tagId)
      }
      return next
    })
  }

  function toggleNotebook(notebookId: string) {
    setSelectedNotebooks((current) => {
      const next = new Set(current)
      if (next.has(notebookId)) {
        next.delete(notebookId)
      } else {
        next.add(notebookId)
      }
      return next
    })
  }

  async function createNoteTag() {
    const name = newNoteTagName.trim()
    const colorHex = normalizeHexColor(newNoteTagColor)
    if (!name || !colorHex) return
    const timestamp = nowIso()
    const tag: Tag = { id: createId('tag'), type: 'note', name, colorHex, createdAt: timestamp, updatedAt: timestamp }
    await db.tags.add(tag)
    setAvailableTags((current) => [...current, tag].sort((a, b) => a.name.localeCompare(b.name)))
    setSelectedTags((current) => new Set([...current, tag.id]))
    setNewNoteTagName('')
  }

  async function save() {
    const timestamp = nowIso()
    await db.transaction('rw', db.notes, db.noteNotebooks, async () => {
      await db.notes.update(note.id, {
        userNote: userNote.trim(),
        tagIds: Array.from(selectedTags),
        isFavorite,
        updatedAt: timestamp,
      })
      await db.noteNotebooks.where('noteId').equals(note.id).delete()
      const notebookIds = Array.from(selectedNotebooks)
      if (notebookIds.length) {
        await db.noteNotebooks.bulkAdd(notebookIds.map((notebookId) => ({
          id: createId('note_notebook'),
          noteId: note.id,
          notebookId,
          createdAt: timestamp,
        })))
      }
    })
    onChanged()
  }

  async function remove() {
    if (!window.confirm(t('Delete this note?', '删除此笔记？'))) return
    const timestamp = nowIso()
    await db.transaction('rw', db.notes, db.noteNotebooks, async () => {
      await db.notes.update(note.id, {
        deletedAt: timestamp,
        updatedAt: timestamp,
      })
      await db.noteNotebooks.where('noteId').equals(note.id).delete()
    })
    onChanged()
  }

  return (
    <aside className="drawer-backdrop">
      <section className={expanded ? 'note-drawer expanded note-manager-drawer' : 'note-drawer note-manager-drawer'} aria-label={t('Note and notebook manager drawer', '笔记与笔记本管理抽屉')}>
        <header className="drawer-header">
          <div>
            <span className="drawer-handle" />
            <strong>{t('Note & Notebook Manager', '笔记与笔记本管理')}</strong>
          </div>
          <div className="drawer-header-actions">
            <button className="icon-button" onClick={() => setExpanded((value) => !value)} aria-label={expanded ? t('Collapse drawer', '收起抽屉') : t('Expand drawer', '展开抽屉')}>{expanded ? <Minimize2 /> : <Maximize2 />}</button>
            <button className="icon-button" onClick={closeDrawer} aria-label={t('Close', '关闭')}><X /></button>
          </div>
        </header>

        <blockquote>{note.selectedText}</blockquote>

        <section className="drawer-metadata-panel note-manager-metadata" aria-label={t('Note metadata', '笔记元数据')}>
          <div><strong>{t('Original', '原文')}</strong><span>{noteOriginalStatusLabel(note.originalStatus, t)}</span></div>
          <div><strong>{t('Notebooks', '笔记本')}</strong><span>{selectedNotebooks.size}</span></div>
          <div><strong>{t('Note tags', '笔记标签')}</strong><span>{selectedTags.size}</span></div>
          <div><strong>{t('Favorite', '收藏')}</strong><span>{isFavorite ? t('Yes', '是') : t('No', '否')}</span></div>
          <div><strong>{t('Created', '创建')}</strong><span>{formatShortDateTime(note.createdAt)}</span></div>
          <div><strong>{t('Updated', '更新')}</strong><span>{formatShortDateTime(note.updatedAt)}</span></div>
        </section>

        <label className="drawer-field">
          <span>{t('Long note', '长笔记')}</span>
          <textarea className="long-note-editor" value={userNote} onChange={(event) => setUserNote(event.target.value)} rows={expanded ? 10 : 6} />
        </label>

        <label className="check-row">
          <input type="checkbox" checked={isFavorite} onChange={(event) => setIsFavorite(event.target.checked)} />
          <span>{t('Favorite note', '收藏笔记')}</span>
        </label>

        <section className="drawer-linked-panel note-manager-section" aria-label={t('Notebook membership', '笔记本归属')}>
          <div className="section-title">{t('Manage notebooks', '管理笔记本')}</div>
          {notebooks.length === 0 ? (
            <p className="hint">{t('Create notebooks from the Notebooks tab.', '请在笔记本页面创建笔记本。')}</p>
          ) : (
            <div className="notebook-picker">
              {notebooks.map((notebook) => (
                <button
                  className={selectedNotebooks.has(notebook.id) ? 'notebook-chip active' : 'notebook-chip'}
                  key={notebook.id}
                  onClick={() => toggleNotebook(notebook.id)}
                >
                  <NotebookSignal notebook={notebook} compact />
                  {notebookDisplayName(notebook, t)}
                </button>
              ))}
            </div>
          )}
          <p className="hint">{t('Deselect every notebook to keep this note only in All Notes.', '取消所有笔记本后，此笔记只保留在“全部笔记”中。')}</p>
        </section>

        <section className="drawer-linked-panel note-manager-section" aria-label={t('Note tag management', '笔记标签管理')}>
          <div className="section-title">{t('Note tags', '笔记标签')}</div>
          <div className="tag-inline-create-row note-tag-create-row">
            <input aria-label={t('New note tag name', '新笔记标签名称')} placeholder={t('New note tag', '新笔记标签')} value={newNoteTagName} onChange={(event) => setNewNoteTagName(event.target.value)} />
            <ColorHexField label={t('New note tag color', '新笔记标签颜色')} value={newNoteTagColor} onChange={setNewNoteTagColor} />
            <button className="mini-icon-button" aria-label={t('Add note tag', '添加笔记标签')} onClick={() => void createNoteTag()}><Plus /></button>
          </div>
          {availableTags.length === 0 ? (
            <p className="hint">{t('Create the first note tag above.', '请在上方创建第一个笔记标签。')}</p>
          ) : (
            <div className="tag-select-list">
              {availableTags.map((tag) => (
                <label className="tag-select-row" key={tag.id}>
                  <input type="checkbox" checked={selectedTags.has(tag.id)} onChange={() => toggleTag(tag.id)} />
                  <TagChip tag={tag} />
                </label>
              ))}
            </div>
          )}
        </section>

        <div className="note-manager-actions">
          <button className="primary-button" disabled={!isDirty} onClick={save}>{t('Save note', '保存笔记')}</button>
          <button className="secondary-button" disabled={!isDirty} onClick={closeDrawer}>{t('Close without saving', '不保存关闭')}</button>
          <button className="danger-action-button" onClick={remove}>{t('Delete', '删除')}</button>
        </div>
      </section>
    </aside>
  )
}

function SettingsView({
  onLanguageChanged,
  onSettingsChanged,
}: {
  onLanguageChanged: (language: AppSettings['language']) => void
  onSettingsChanged: (settings: AppSettings) => void
}) {
  const t = useUiText()
  const [settingsPage, setSettingsPage] = useState<SettingsPage>('home')
  const [settings, setSettings] = useState<AppSettings | undefined>()
  const [restoreStatus, setRestoreStatus] = useState('')
  const [backupStatus, setBackupStatus] = useState('')
  const [savedSettingsSnapshot, setSavedSettingsSnapshot] = useState<AppSettings | undefined>()
  const [pendingRestore, setPendingRestore] = useState<{ fileName: string; payload: BackupPayload; preview: RestorePreview; applySettings: boolean } | null>(null)
  const [restoreConfirmationOpen, setRestoreConfirmationOpen] = useState(false)
  const [isRestoring, setIsRestoring] = useState(false)
  const [lastRestoreResult, setLastRestoreResult] = useState<RestoreResult | null>(null)
  const [backupRecords, setBackupRecords] = useState<BackupRecord[]>([])
  const [exportRecords, setExportRecords] = useState<ExportRecord[]>([])
  const [storageSummary, setStorageSummary] = useState<StorageSummary | undefined>()
  const [tagRecords, setTagRecords] = useState<Tag[]>([])
  const [folderRecords, setFolderRecords] = useState<Folder[]>([])
  const [newTagName, setNewTagName] = useState('')
  const [newTagType, setNewTagType] = useState<Tag['type']>('article')
  const [newTagColor, setNewTagColor] = useState('#6D7F5F')
  const [newFolderName, setNewFolderName] = useState('')
  const [newFolderColor, setNewFolderColor] = useState('#D9BEB9')
  const [newFolderCoverStyle, setNewFolderCoverStyle] = useState<NonNullable<Folder['coverStyle']>>('spine')
  const [savedThemes, setSavedThemes] = useState<SavedTheme[]>([])
  const [newThemeName, setNewThemeName] = useState('')
  const [newHighlightName, setNewHighlightName] = useState('')
  const [newHighlightHex, setNewHighlightHex] = useState('#E8D79D')
  const [newUnderlineName, setNewUnderlineName] = useState('')
  const [newUnderlineHex, setNewUnderlineHex] = useState('#6D7F5F')

  async function loadBackupRecords() {
    const records = await db.backupRecords.orderBy('createdAt').reverse().limit(5).toArray()
    setBackupRecords(records)
  }

  async function loadExportRecords() {
    const records = await db.exportRecords.orderBy('createdAt').reverse().limit(5).toArray()
    setExportRecords(records)
  }

  async function loadStorageSummary() {
    const [articles, paragraphs, notes, annotations, notebooks, folders, tags, audioAssets, backupRows, exportRows] = await Promise.all([
      db.articles.toArray(),
      db.paragraphs.toArray(),
      db.notes.toArray(),
      db.annotations.toArray(),
      db.notebooks.toArray(),
      db.folders.toArray(),
      db.tags.toArray(),
      db.audioAssets.toArray(),
      db.backupRecords.toArray(),
      db.exportRecords.toArray(),
    ])
    setStorageSummary({
      articles: articles.filter((item) => !item.deletedAt).length,
      paragraphs: paragraphs.filter((item) => !item.deletedAt).length,
      notes: notes.filter((item) => !item.deletedAt).length,
      annotations: annotations.filter((item) => !item.deletedAt).length,
      notebooks: notebooks.filter((item) => !item.deletedAt).length,
      folders: folders.filter((item) => !item.deletedAt).length,
      tags: tags.filter((item) => !item.deletedAt).length,
      audioAssets: audioAssets.filter((item) => !item.deletedAt).length,
      backupRecords: backupRows.length,
      exportRecords: exportRows.length,
    })
  }

  const loadSettings = useCallback(async () => {
    const current = await db.settings.get('default')
    setSettings(current)
    setSavedSettingsSnapshot(current)
    if (current) onSettingsChanged(current)
  }, [onSettingsChanged])

  useEffect(() => {
    void loadSettings()
    void loadBackupRecords()
    void loadExportRecords()
    void loadStorageSummary()
    void loadTags()
    void loadFolders()
  }, [loadSettings])

  const hasUnsavedSettings = useMemo(() => {
    if (!settings || !savedSettingsSnapshot) return false
    return JSON.stringify(settings) !== JSON.stringify(savedSettingsSnapshot)
  }, [settings, savedSettingsSnapshot])

  async function updateSetting<K extends keyof AppSettings>(key: K, value: AppSettings[K]) {
    if (!settings) return
    const languageChanged = key === 'language'
    const nextLanguage = languageChanged ? value as AppSettings['language'] : settings.language
    const next = {
      ...settings,
      [key]: value,
      interfaceFontFamily: languageChanged ? defaultInterfaceFontForLanguage(nextLanguage) : settings.interfaceFontFamily,
      updatedAt: nowIso(),
    }
    setSettings(next)
    onSettingsChanged(next)
    if (languageChanged) onLanguageChanged(nextLanguage)
  }

  async function saveSettingsChanges() {
    if (!settings) return
    const next = { ...settings, updatedAt: nowIso() }
    setSettings(next)
    setSavedSettingsSnapshot(next)
    onSettingsChanged(next)
    onLanguageChanged(next.language)
    await db.settings.put(next)
  }

  function resetSettingsChanges() {
    if (!savedSettingsSnapshot) return
    setSettings(savedSettingsSnapshot)
    onSettingsChanged(savedSettingsSnapshot)
    onLanguageChanged(savedSettingsSnapshot.language)
  }

  function renderSettingsSaveBar() {
    return (
      <div className="settings-save-bar">
        <span>{hasUnsavedSettings ? t('Previewing changes. Save before refreshing.', '正在预览修改，刷新前请先保存。') : t('All changes saved', '所有修改已保存')}</span>
        <div>
          <button className="secondary-button" disabled={!hasUnsavedSettings} onClick={resetSettingsChanges}>{t('Revert', '还原')}</button>
          <button className="primary-button" disabled={!hasUnsavedSettings} onClick={() => void saveSettingsChanges()}>{t('Save settings', '保存设置')}</button>
        </div>
      </div>
    )
  }

  async function applyThemePreset(themeName: string) {
    if (!settings) return
    const preset = themePresets.find((item) => item.themeName === themeName)
    if (!preset) return
    const next = { ...settings, ...preset, updatedAt: nowIso() }
    setSettings(next)
    onSettingsChanged(next)
  }

  async function loadTags() {
    const rows = await db.tags.orderBy('name').toArray()
    setTagRecords(rows.filter((tag) => !tag.deletedAt))
  }

  async function createTag() {
    const name = newTagName.trim()
    const colorHex = normalizeHexColor(newTagColor)
    if (!name || !colorHex) return
    const timestamp = nowIso()
    await db.tags.add({
      id: createId('tag'),
      type: newTagType,
      name,
      colorHex,
      createdAt: timestamp,
      updatedAt: timestamp,
    })
    setNewTagName('')
    await loadTags()
  }

  async function updateTag(tag: Tag, patch: Partial<Pick<Tag, 'name' | 'colorHex'>>) {
    await db.tags.update(tag.id, {
      ...patch,
      updatedAt: nowIso(),
    })
    await loadTags()
  }

  async function deleteTag(tag: Tag) {
    if (!window.confirm(`${t('Delete tag', '删除标签')} "${tag.name}"? ${t('It will be removed from articles and notes.', '它将从文章和笔记中移除。')}`)) return
    const timestamp = nowIso()
    const [articles, notes] = await Promise.all([db.articles.toArray(), db.notes.toArray()])
    await db.transaction('rw', db.tags, db.articles, db.notes, async () => {
      await db.tags.update(tag.id, { deletedAt: timestamp, updatedAt: timestamp })
      await Promise.all([
        ...articles
          .filter((article) => article.tagIds.includes(tag.id))
          .map((article) => db.articles.update(article.id, {
            tagIds: article.tagIds.filter((tagId) => tagId !== tag.id),
            updatedAt: timestamp,
          })),
        ...notes
          .filter((note) => note.tagIds.includes(tag.id))
          .map((note) => db.notes.update(note.id, {
            tagIds: note.tagIds.filter((tagId) => tagId !== tag.id),
            updatedAt: timestamp,
          })),
      ])
    })
    await loadTags()
  }

  async function loadFolders() {
    const rows = await db.folders.orderBy('name').toArray()
    setFolderRecords(rows.filter((folder) => !folder.deletedAt))
  }

  async function createFolder() {
    const name = newFolderName.trim()
    if (!name) return
    const timestamp = nowIso()
    await db.folders.add({
      id: createId('folder'),
      name,
      colorHex: newFolderColor,
      coverStyle: newFolderCoverStyle,
      createdAt: timestamp,
      updatedAt: timestamp,
    })
    setNewFolderName('')
    setNewFolderColor('#D9BEB9')
    setNewFolderCoverStyle('spine')
    await loadFolders()
  }

  async function updateFolder(folder: Folder, patch: Partial<Pick<Folder, 'name' | 'colorHex' | 'coverStyle'>>) {
    if (folder.id === 'folder_unfiled') return
    const trimmedName = patch.name?.trim()
    if (patch.name !== undefined && !trimmedName) return
    await db.folders.update(folder.id, {
      ...patch,
      ...(patch.name !== undefined ? { name: trimmedName } : {}),
      updatedAt: nowIso(),
    })
    await loadFolders()
  }

  async function deleteFolder(folder: Folder) {
    if (folder.id === 'folder_unfiled') return
    if (!window.confirm(`${t('Delete folder', '删除文件夹')} "${folder.name}"? ${t('Articles will move back to Unfiled.', '文章将移回未分类。')}`)) return
    const timestamp = nowIso()
    const articles = await db.articles.where('folderId').equals(folder.id).toArray()
    await db.transaction('rw', db.folders, db.articles, async () => {
      await db.folders.update(folder.id, { deletedAt: timestamp, updatedAt: timestamp })
      await Promise.all(
        articles
          .filter((article) => !article.deletedAt)
          .map((article) => db.articles.update(article.id, { folderId: 'folder_unfiled', updatedAt: timestamp })),
      )
    })
    await loadFolders()
  }

  async function loadSavedThemes() { setSavedThemes(await db.savedThemes.orderBy('updatedAt').reverse().toArray()) }

  async function saveCurrentTheme() { if (!settings || !newThemeName.trim()) return; const timestamp = nowIso(); await db.savedThemes.add({ id: createId('theme'), name: newThemeName.trim(), readingBackgroundColor: settings.readingBackgroundColor, readerTextColor: settings.readerTextColor, accentColor: settings.accentColor, createdAt: timestamp, updatedAt: timestamp }); setNewThemeName(''); await loadSavedThemes() }

  async function applySavedTheme(theme: SavedTheme) { if (!settings) return; const next = { ...settings, themeName: theme.name, readingBackgroundColor: theme.readingBackgroundColor, readerTextColor: theme.readerTextColor, accentColor: theme.accentColor, updatedAt: nowIso() }; setSettings(next); onSettingsChanged(next) }

  async function renameSavedTheme(theme: SavedTheme) {
    const name = window.prompt('Theme name', theme.name)?.trim()
    if (!name || name === theme.name) return
    await db.savedThemes.update(theme.id, { name, updatedAt: nowIso() })
    if (settings?.themeName === theme.name) await updateSetting('themeName', name)
    await loadSavedThemes()
  }

  async function deleteSavedTheme(theme: SavedTheme) {
    if (settings?.themeName === theme.name) return
    await db.savedThemes.delete(theme.id)
    await loadSavedThemes()
  }

  async function downloadBackup() {
    try {
      const result = await exportLocalBackup()
      if (result.json) {
        downloadTextFile(result.fileName, result.json, 'application/json')
      }
      setBackupStatus(`${t('Exported', '已导出')} ${result.fileName}: ${formatBackupSummary(result.summary, t)}.`)
      await loadBackupRecords()
      await loadStorageSummary()
    } catch (error) {
      setBackupStatus(error instanceof Error ? error.message : 'Backup export failed.')
    }
  }

  async function addAnnotationColor(kind: 'highlight' | 'underline') {
    if (!settings) return
    const name = (kind === 'highlight' ? newHighlightName : newUnderlineName).trim()
    const hex = normalizeHexColor(kind === 'highlight' ? newHighlightHex : newUnderlineHex)
    if (!name || !hex) return
    const key = kind === 'highlight' ? 'highlightColors' : 'underlineColors'
    const colors = annotationStyleSettings(settings)[key]
    await updateSetting(key, [...colors, { id: createId(`${kind}_color`), name, hex }])
    if (kind === 'highlight') setNewHighlightName('')
    else setNewUnderlineName('')
  }

  async function updateAnnotationColor(kind: 'highlight' | 'underline', id: string, patch: { name?: string; hex?: string }) {
    if (!settings) return
    const key = kind === 'highlight' ? 'highlightColors' : 'underlineColors'
    const colors = annotationStyleSettings(settings)[key]
    await updateSetting(key, colors.map((color) => color.id === id ? { ...color, ...patch } : color))
  }

  async function deleteAnnotationColor(kind: 'highlight' | 'underline', id: string) {
    if (!settings) return
    const key = kind === 'highlight' ? 'highlightColors' : 'underlineColors'
    const defaultKey = kind === 'highlight' ? 'defaultHighlightColorId' : 'defaultUnderlineColorId'
    const colors = annotationStyleSettings(settings)[key]
    if (colors.length <= 1) return
    const next = colors.filter((color) => color.id !== id)
    const nextSettings = {
      ...settings,
      [key]: next,
      [defaultKey]: settings[defaultKey] === id ? next[0].id : settings[defaultKey],
      updatedAt: nowIso(),
    }
    setSettings(nextSettings)
    onSettingsChanged(nextSettings)
  }

  async function restoreBackup(file: File | undefined) {
    if (!file) return
    try {
      const payload = parseBackupJson(await file.text())
      const preview = await previewRestoreFromBackupPayload(payload)
      setLastRestoreResult(null)
      setPendingRestore({
        fileName: file.name,
        payload,
        preview,
        applySettings: preview.willOverwriteSettings,
      })
      setRestoreStatus(`${t('Ready to restore', '已准备恢复')} ${file.name}. ${t('Review the changes before importing.', '请先检查变更，再导入。')}`)
    } catch (error) {
      setRestoreStatus(error instanceof Error ? error.message : t('Restore failed.', '恢复失败。'))
      setPendingRestore(null)
    }
  }

  async function confirmRestoreBackup() {
    if (!pendingRestore || isRestoring) return
    setIsRestoring(true)
    try {
      const result = await restoreFromBackupPayload(pendingRestore.payload, { applySettings: pendingRestore.applySettings })
      setLastRestoreResult(result)
      setRestoreStatus(formatRestoreResult(result, t))
      setRestoreConfirmationOpen(false)
      setPendingRestore(null)
      await loadSettings()
      await loadBackupRecords()
      await loadExportRecords()
      await loadStorageSummary()
      await loadTags()
      await loadFolders()
    } catch (error) {
      setRestoreStatus(error instanceof Error ? error.message : t('Restore failed.', '恢复失败。'))
    } finally {
      setIsRestoring(false)
    }
  }

  const settingsGroups: Array<{
    page: SettingsPage
    icon: React.ReactNode
    title: string
    detail: string
    stat?: string
  }> = [
    {
      page: 'appearance',
      icon: <Settings />,
      title: t('Appearance', '外观'),
      detail: settings
        ? `${settings.themeName} · ${interfaceFontOptions.find((item) => item.value === settings.interfaceFontFamily) ? interfaceFontLabel(interfaceFontOptions.find((item) => item.value === settings.interfaceFontFamily)!, t) : t('Custom interface font', '自定义界面字体')}`
        : t('Theme, colors, and app interface font', '主题、颜色和 App 界面字体'),
    },
    { page: 'typography', icon: <BookOpen />, title: t('Typography', '排版'), detail: t('Article text fonts, body size, line height, and paragraph spacing', '文章字体、字号、行高和段落间距') },
    { page: 'reading', icon: <Highlighter />, title: t('Reading & Annotations', '阅读与标注'), detail: t('Chinese notes, highlight colors, underline styles', '中文注释、高亮颜色和下划线样式') },
    { page: 'audio', icon: <Headphones />, title: t('Audio', '音频'), detail: t('Default playback speed and audio storage behavior', '默认播放速度和音频存储行为'), stat: settings ? `${settings.defaultPlaybackSpeed}x` : undefined },
    { page: 'backup', icon: <Archive />, title: t('Backup & Restore', '备份与恢复'), detail: t('Local JSON backup, restore preview, and recent backups', '本地 JSON 备份、恢复预览和最近备份'), stat: storageSummary ? String(storageSummary.backupRecords) : undefined },
    { page: 'export', icon: <Save />, title: t('Export', '导出'), detail: t('Markdown export location and recent exports', 'Markdown 导出位置和最近导出'), stat: storageSummary ? String(storageSummary.exportRecords) : undefined },
    { page: 'tags', icon: <Tags />, title: t('Tags', '标签'), detail: t('Manage article tags and note tags separately', '分别管理文章标签和笔记标签'), stat: storageSummary ? String(storageSummary.tags) : undefined },
    { page: 'folders', icon: <FolderIcon />, title: t('Folders', '文件夹'), detail: t('Manage article folders and Unfiled behavior', '管理文章文件夹和未分类规则'), stat: storageSummary ? String(storageSummary.folders) : undefined },
    { page: 'storage', icon: <HardDrive />, title: t('Storage', '存储'), detail: t('Local database, app-private audio, backup paths', '本地数据库、应用音频和备份路径') },
    { page: 'language', icon: <Languages />, title: t('Language', '语言'), detail: settings?.language === 'zh-CN' ? '简体中文' : 'English' },
    { page: 'data', icon: <HardDrive />, title: t('Data & Privacy', '数据与隐私'), detail: t('Offline-first data ownership and network use', '离线优先的数据归属和网络使用') },
    { page: 'account', icon: <Home />, title: t('Account', '账户'), detail: t('Local mode now, OneDrive later', '当前本地模式，稍后接入 OneDrive') },
    { page: 'about', icon: <Settings />, title: t('About', '关于'), detail: 'LinguaNote Reader MVP 0.1' },
  ]

  function renderSettingsHeader(title: string, eyebrow?: string) {
    return (
      <header className="page-header settings-page-header">
        <div>
          <p className="eyebrow">{eyebrow || t('Settings', '设置')}</p>
          <h1>{title}</h1>
        </div>
        {settingsPage !== 'home' && (
          <button className="icon-button" aria-label={t('Back to settings', '返回设置')} onClick={() => setSettingsPage('home')}>
            <ChevronLeft />
          </button>
        )}
      </header>
    )
  }

  function renderSettingsHome() {
    return (
      <section>
        {renderSettingsHeader(t('Settings', '设置'), t('Local first', '本地优先'))}
        {storageSummary && (
          <section className="settings-overview-band">
            <div><strong>{storageSummary.articles}</strong><span>{t('Articles', '文章')}</span></div>
            <div><strong>{storageSummary.notes}</strong><span>{t('Notes', '笔记')}</span></div>
            <div><strong>{storageSummary.audioAssets}</strong><span>{t('Audio', '音频')}</span></div>
          </section>
        )}
        <section className="settings-home-list" aria-label={t('Settings groups', '设置分组')}>
          {settingsGroups.map((group) => (
            <button className="settings-home-item" key={group.page} onClick={() => setSettingsPage(group.page)}>
              <span className="settings-home-icon">{group.icon}</span>
              <span className="settings-home-copy">
                <strong>{group.title}</strong>
                <span>{group.detail}</span>
              </span>
              {group.stat && <span className="settings-home-stat">{group.stat}</span>}
              <ChevronLeft className="settings-home-chevron" />
            </button>
          ))}
        </section>
      </section>
    )
  }

  function renderInfoList(title: string, icon: React.ReactNode, children: React.ReactNode) {
    return (
      <section className="settings-detail-panel settings-info-panel">
        <div className="section-heading">{icon}<h2>{title}</h2></div>
        <div className="settings-info-list">{children}</div>
      </section>
    )
  }

  function renderAppearancePage() {
    if (!settings) return null
    const visibleInterfaceFontOptions = interfaceFontOptionsForLanguage(settings.language)
    const selectedInterfaceFont = visibleInterfaceFontOptions.some((item) => item.value === settings.interfaceFontFamily)
      ? settings.interfaceFontFamily
      : 'custom'
    return (
      <section>
        {renderSettingsHeader(t('Appearance', '外观'))}
        <section className="settings-detail-panel">
          <div className="section-heading"><Settings /><h2>{t('Theme', '主题')}</h2></div>
          <label className="setting-row">
            <span>{t('Theme preset', '主题预设')}</span>
            <select value={themePresets.some((item) => item.themeName === settings.themeName) ? settings.themeName : 'Custom'} onChange={(event) => applyThemePreset(event.target.value)}>
              {themePresets.map((preset) => <option key={preset.themeName} value={preset.themeName}>{preset.themeName}</option>)}
              <option value="Custom" disabled>{t('Custom current theme', '当前自定义主题')}</option>
            </select>
          </label>
          <label className="setting-row">
            <span>{t('Theme name', '主题名称')}</span>
            <input value={settings.themeName} onChange={(event) => updateSetting('themeName', event.target.value)} />
          </label>
          <div className="theme-save-row">
            <input aria-label="New custom theme name" placeholder={t('Save current colors as theme', '保存当前颜色为主题')} value={newThemeName} onChange={(event) => setNewThemeName(event.target.value)} />
            <button className="mini-icon-button" aria-label={t('Save custom theme', '保存自定义主题')} onClick={saveCurrentTheme}><Plus /></button>
          </div>
          {savedThemes.length > 0 && (
            <div className="theme-record-list">
              {savedThemes.map((theme) => (
                <article key={theme.id}>
                  <button onClick={() => applySavedTheme(theme)}><span style={{ background: theme.accentColor }} />{theme.name}</button>
                  <button className="mini-icon-button" aria-label={`Rename theme ${theme.name}`} onClick={() => renameSavedTheme(theme)}><Pencil /></button>
                  <button className="mini-icon-button danger-mini-button" aria-label={`Delete theme ${theme.name}`} disabled={settings.themeName === theme.name} onClick={() => deleteSavedTheme(theme)}><Trash2 /></button>
                </article>
              ))}
            </div>
          )}
          <div className="color-grid">
            <ColorHexField label={t('Paper', '纸张背景')} value={settings.readingBackgroundColor} onChange={(value) => void updateSetting('readingBackgroundColor', value)} />
            <ColorHexField label={t('Text', '文字')} value={settings.readerTextColor} onChange={(value) => void updateSetting('readerTextColor', value)} />
            <ColorHexField label={t('Accent', '强调色')} value={settings.accentColor} onChange={(value) => void updateSetting('accentColor', value)} />
          </div>
        </section>
        <section className="settings-detail-panel">
          <div className="section-heading"><Languages /><h2>{t('Interface Font', '界面字体')}</h2></div>
          <label className="setting-row">
            <span>{t('App system font', 'App 系统字体')}</span>
            <select value={selectedInterfaceFont} onChange={(event) => event.target.value !== 'custom' && updateSetting('interfaceFontFamily', event.target.value)}>
              {visibleInterfaceFontOptions.map((option) => (
                <option key={option.value} value={option.value}>{interfaceFontLabel(option, t)}</option>
              ))}
              <option value="custom" disabled>{t('Custom current font', '当前自定义字体')}</option>
            </select>
          </label>
          <div className="interface-font-preview" style={{ fontFamily: settings.interfaceFontFamily }}>
            <strong>LinguaNote Reader</strong>
            <span>{t('Settings · Notes · Export', '设置 · 笔记 · 导出')}</span>
            <p>{t('Quiet notes, gentle reading, well-kept margins.', '界面字体预览：文章、笔记、设置、导出。')}</p>
            <p>{t('Notebook · Annotation · Archive', '手账感 · 书报感 · 轻柔留白')}</p>
          </div>
          <p className="hint">{t('This controls navigation, settings, buttons, lists, and other app UI text. Article typography stays in the Typography page.', '这里控制导航、设置、按钮、列表等 App 界面文字。文章正文的排版保持在排版页设置。')}</p>
        </section>
        {renderSettingsSaveBar()}
      </section>
    )
  }

  function renderTypographyPage() {
    if (!settings) return null
    return (
      <section>
        {renderSettingsHeader(t('Typography', '排版'))}
        <section className="settings-detail-panel">
          <div className="section-heading"><BookOpen /><h2>{t('Article Typography', '文章排版')}</h2></div>
          <label className="setting-row">
            <span>{t('English font', '英文字体')}</span>
            <select value={settings.englishFontFamily} onChange={(event) => updateSetting('englishFontFamily', event.target.value)}>
              <option value={'Georgia, Times New Roman, serif'}>Georgia</option>
              <option value={'Times New Roman, Times, serif'}>Times New Roman</option>
              <option value={'Arial, Helvetica, sans-serif'}>Arial</option>
              <option value={'system-ui, sans-serif'}>System Sans</option>
            </select>
          </label>
          <label className="setting-row">
            <span>{t('Chinese note font', '中文注释字体')}</span>
            <select value={settings.chineseFontFamily} onChange={(event) => updateSetting('chineseFontFamily', event.target.value)}>
              <option value={'system-ui, sans-serif'}>System Sans</option>
              <option value={'Microsoft YaHei, system-ui, sans-serif'}>Microsoft YaHei</option>
              <option value={'SimSun, serif'}>SimSun</option>
              <option value={'Noto Sans CJK SC, system-ui, sans-serif'}>Noto Sans CJK</option>
              <option value={'"Kaiti SC", "STKaiti", KaiTi, "LXGW WenKai", serif'}>{t('Handwritten Kaiti', '手写楷体')}</option>
            </select>
          </label>
          <label className="setting-row"><span>{t('Body size', '正文字号')} <strong>{settings.bodyFontSize}px</strong></span><input type="range" min="16" max="24" step="1" value={settings.bodyFontSize} onChange={(event) => updateSetting('bodyFontSize', Number(event.target.value))} /></label>
          <label className="setting-row"><span>{t('Line height', '行高')} <strong>{settings.lineHeight.toFixed(2)}</strong></span><input type="range" min="1.4" max="2" step="0.05" value={settings.lineHeight} onChange={(event) => updateSetting('lineHeight', Number(event.target.value))} /></label>
          <label className="setting-row"><span>{t('Paragraph gap', '段落间距')} <strong>{settings.paragraphSpacing}px</strong></span><input type="range" min="14" max="36" step="1" value={settings.paragraphSpacing} onChange={(event) => updateSetting('paragraphSpacing', Number(event.target.value))} /></label>
        </section>
        {renderSettingsSaveBar()}
      </section>
    )
  }

  function renderReadingPage() {
    if (!settings) return null
    const annotationStyles = annotationStyleSettings(settings)
    const renderColors = (kind: 'highlight' | 'underline') => {
      const colors = kind === 'highlight' ? annotationStyles.highlightColors : annotationStyles.underlineColors
      const defaultId = kind === 'highlight' ? settings.defaultHighlightColorId : settings.defaultUnderlineColorId
      return <div className="annotation-style-list">{colors.map((color) => (
        <article key={color.id}>
          <input aria-label={`${color.name} name`} value={color.name} onChange={(event) => void updateAnnotationColor(kind, color.id, { name: event.target.value })} />
          <ColorHexField label={color.name} value={color.hex} onChange={(value) => void updateAnnotationColor(kind, color.id, { hex: value })} />
          <button className={defaultId === color.id ? 'tool-chip active' : 'tool-chip'} onClick={() => void updateSetting(kind === 'highlight' ? 'defaultHighlightColorId' : 'defaultUnderlineColorId', color.id)}>{defaultId === color.id ? t('Default', '默认') : t('Set default', '设为默认')}</button>
          <button className="mini-icon-button danger-mini-button" aria-label={`${t('Delete', '删除')} ${color.name}`} disabled={colors.length === 1} onClick={() => void deleteAnnotationColor(kind, color.id)}><Trash2 /></button>
        </article>
      ))}</div>
    }

    return (
      <section>
        {renderSettingsHeader(t('Reading & Annotations', '阅读与标注'))}
        <section className="settings-detail-panel annotation-style-manager">
          <div className="section-heading"><Highlighter /><h2>{t('Annotation styles', '标注样式')}</h2></div>
          <label className="toggle-row"><span>{t('Show Chinese notes by default', '默认显示中文注释')}</span><input type="checkbox" checked={settings.defaultChineseNoteVisible} onChange={(event) => updateSetting('defaultChineseNoteVisible', event.target.checked)} /></label>
          <label className="setting-row"><span>{t('Highlight opacity', '高亮透明度')}</span><input type="range" min="0.2" max="0.9" step="0.05" value={annotationStyles.highlightOpacity} onChange={(event) => void updateSetting('highlightOpacity', Number(event.target.value))} /><strong>{Math.round(annotationStyles.highlightOpacity * 100)}%</strong></label>
          <label className="setting-row"><span>{t('Underline thickness', '下划线粗细')}</span><input type="range" min="1" max="5" step="1" value={annotationStyles.underlineThickness} onChange={(event) => void updateSetting('underlineThickness', Number(event.target.value))} /><strong>{annotationStyles.underlineThickness}px</strong></label>
          <h3>{t('Highlight colors', '高亮颜色')}</h3>
          {renderColors('highlight')}
          <div className="annotation-color-create"><input placeholder={t('Color name', '颜色名称')} value={newHighlightName} onChange={(event) => setNewHighlightName(event.target.value)} /><ColorHexField label={t('Highlight color', '高亮颜色')} value={newHighlightHex} onChange={setNewHighlightHex} /><button className="mini-icon-button" aria-label={t('Add highlight color', '添加高亮颜色')} onClick={() => void addAnnotationColor('highlight')}><Plus /></button></div>
          <h3>{t('Underline colors', '下划线颜色')}</h3>
          {renderColors('underline')}
          <div className="annotation-color-create"><input placeholder={t('Color name', '颜色名称')} value={newUnderlineName} onChange={(event) => setNewUnderlineName(event.target.value)} /><ColorHexField label={t('Underline color', '下划线颜色')} value={newUnderlineHex} onChange={setNewUnderlineHex} /><button className="mini-icon-button" aria-label={t('Add underline color', '添加下划线颜色')} onClick={() => void addAnnotationColor('underline')}><Plus /></button></div>
        </section>
        {renderSettingsSaveBar()}
      </section>
    )
  }

  function renderAudioPage() {
    if (!settings) return null
    return (
      <section>
        {renderSettingsHeader(t('Audio', '音频'))}
        <section className="settings-detail-panel">
          <div className="section-heading"><Headphones /><h2>{t('Playback', '播放')}</h2></div>
          <label className="setting-row">
            <span>{t('Default audio speed', '默认音频速度')}</span>
            <select value={settings.defaultPlaybackSpeed} onChange={(event) => updateSetting('defaultPlaybackSpeed', Number(event.target.value) as AppSettings['defaultPlaybackSpeed'])}>
              <option value={1}>1x</option>
              <option value={1.25}>1.25x</option>
              <option value={1.5}>1.5x</option>
              <option value={2}>2x</option>
            </select>
          </label>
        </section>
        {renderSettingsSaveBar()}
        {renderInfoList(t('Audio storage', '音频存储'), <HardDrive />, (
          <>
            <article><strong>{t('Imported audio', '导入的音频')}</strong><span>{t('Copied into app-controlled local storage for offline playback.', '复制到应用管理的本地存储，可离线播放。')}</span></article>
            <article><strong>{t('Backup behavior', '备份行为')}</strong><span>{t('Backups include audio metadata but not audio file binaries.', '备份包含音频元数据，但不包含音频文件本体。')}</span></article>
          </>
        ))}
      </section>
    )
  }

  function renderBackupPage() {
    return (
      <section>
        {renderSettingsHeader(t('Backup & Restore', '备份与恢复'))}
        <section className="settings-detail-panel">
          <div className="section-heading"><Archive /><h2>{t('Local backup', '本地备份')}</h2></div>
          <div className="settings-list">
            <button onClick={downloadBackup}><Archive /><span>{t('Export local JSON backup', '导出本地 JSON 备份')}</span></button>
            <label className="file-action">
              <Archive />
              <span>{t('Restore local JSON backup', '恢复本地 JSON 备份')}</span>
              <input type="file" accept="application/json,.json" onChange={(event) => { const file = event.target.files?.[0]; event.currentTarget.value = ''; void restoreBackup(file) }} />
            </label>
          </div>
          {backupStatus && <p className="hint restore-status">{backupStatus}</p>}
          {restoreStatus && <p className="hint restore-status">{restoreStatus}</p>}
        </section>
        {pendingRestore && (
          <section className="restore-preview">
            <div className="section-heading"><Archive /><h2>{t('Restore Preview', '恢复预览')}</h2></div>
            <div className="restore-preview-summary">
              <strong>{pendingRestore.fileName}</strong>
              <span>{t('Exported', '已导出')} {new Date(pendingRestore.payload.exportedAt).toLocaleString()}</span>
              <p>{formatBackupSummary(pendingRestore.payload.summary, t)}</p>
            </div>
            <div className="restore-conflict-list" aria-label={t('Restore changes', '恢复变更')}>
              <p><strong>{t('Add', '新增')}</strong><span>{t(`${pendingRestore.preview.imported.articles} articles, ${pendingRestore.preview.imported.paragraphs} paragraphs, ${pendingRestore.preview.imported.notes} notes, ${pendingRestore.preview.imported.annotations} marks, and ${pendingRestore.preview.imported.audioAssets} audio records.`, `${pendingRestore.preview.imported.articles} 篇文章、${pendingRestore.preview.imported.paragraphs} 个段落、${pendingRestore.preview.imported.notes} 条笔记、${pendingRestore.preview.imported.annotations} 个标注和 ${pendingRestore.preview.imported.audioAssets} 条音频记录。`)}</span></p>
              <p><strong>{t('Add', '新增')}</strong><span>{t(`${pendingRestore.preview.imported.notebooks} notebooks, ${pendingRestore.preview.imported.folders} folders, and ${pendingRestore.preview.imported.articleTags + pendingRestore.preview.imported.noteTags} tags.`, `${pendingRestore.preview.imported.notebooks} 个笔记本、${pendingRestore.preview.imported.folders} 个文件夹和 ${pendingRestore.preview.imported.articleTags + pendingRestore.preview.imported.noteTags} 个标签。`)}</span></p>
              {pendingRestore.preview.skipped.articles > 0 && <p><strong>{t('Skip', '跳过')}</strong><span>{t(`${pendingRestore.preview.skipped.articles} duplicate article${pendingRestore.preview.skipped.articles === 1 ? '' : 's'} and their linked content.`, `${pendingRestore.preview.skipped.articles} 篇重复文章及其关联内容。`)}</span></p>}
              {pendingRestore.preview.skipped.notebooks + pendingRestore.preview.skipped.folders + pendingRestore.preview.skipped.tags > 0 && <p><strong>{t('Skip', '跳过')}</strong><span>{t(`${pendingRestore.preview.skipped.notebooks} notebooks, ${pendingRestore.preview.skipped.folders} folders, and ${pendingRestore.preview.skipped.tags} tags already stored on this device.`, `${pendingRestore.preview.skipped.notebooks} 个笔记本、${pendingRestore.preview.skipped.folders} 个文件夹和 ${pendingRestore.preview.skipped.tags} 个本机已有标签。`)}</span></p>}
              {pendingRestore.preview.renamedArticleCopies > 0 && <p><strong>{t('Rename', '重命名')}</strong><span>{t(`${pendingRestore.preview.renamedArticleCopies} same-title article${pendingRestore.preview.renamedArticleCopies === 1 ? '' : 's'} with (Imported).`, `${pendingRestore.preview.renamedArticleCopies} 篇同名文章会添加“(Imported)”后缀。`)}</span></p>}
              {pendingRestore.preview.imported.audioAssets > 0 && <p><strong>{t('Audio', '音频')}</strong><span>{t('Audio metadata will be restored, but audio files are not included in local backups and must be re-imported.', '会恢复音频 metadata，但本地备份不包含音频文件，需要重新导入后才能播放。')}</span></p>}
            </div>
            <RestorePreviewDetails preview={pendingRestore.preview} />
            {pendingRestore.preview.willOverwriteSettings ? (
              <label className="toggle-row"><span>{t('Replace appearance and language settings', '替换外观和语言设置')}</span><input type="checkbox" checked={pendingRestore.applySettings} onChange={(event) => setPendingRestore({ ...pendingRestore, applySettings: event.target.checked })} /></label>
            ) : (
              <p className="hint">{t('This backup does not include appearance or language settings.', '此备份不包含外观或语言设置。')}</p>
            )}
            <div className="restore-preview-actions">
              <button className="secondary-button" onClick={() => setPendingRestore(null)}>{t('Cancel', '取消')}</button>
              <button className="primary-button" onClick={confirmRestoreBackup}>{t('Import backup', '导入备份')}</button>
            </div>
          </section>
        )}
        {restoreConfirmationOpen && pendingRestore && (
          <RestoreConfirmationDrawer fileName={pendingRestore.fileName} preview={pendingRestore.preview} applySettings={pendingRestore.applySettings} isRestoring={isRestoring} onClose={() => !isRestoring && setRestoreConfirmationOpen(false)} onConfirm={confirmRestoreBackup} />
        )}
        {lastRestoreResult && <RestoreResultDetails result={lastRestoreResult} />}
        <section className="backup-history">
          <h2>{t('Recent Backups', '最近备份')}</h2>
          {backupRecords.length === 0 ? <p className="hint">{t('No backup records yet.', '还没有备份记录。')}</p> : (
            <div className="backup-record-list">
              {backupRecords.map((record) => <article className="backup-record" key={record.id}><div><strong>{record.fileName}</strong><span>{new Date(record.createdAt).toLocaleString()}</span></div><p>{formatBackupSummary(record.summary, t)}</p></article>)}
            </div>
          )}
        </section>
      </section>
    )
  }

  function renderExportPage() {
    return (
      <section>
        {renderSettingsHeader(t('Export', '导出'))}
        {renderInfoList(t('Markdown export', 'Markdown 导出'), <Save />, (
          <>
            <article><strong>{t('Local path', '本地路径')}</strong><span>Documents/LinguaNote Reader/Exports/</span></article>
            <article><strong>{t('OneDrive export', 'OneDrive 导出')}</strong><span>{t('Available after OneDrive is connected.', '连接 OneDrive 后可用。')}</span></article>
          </>
        ))}
        <section className="backup-history">
          <h2>{t('Recent Exports', '最近导出')}</h2>
          {exportRecords.length === 0 ? <p className="hint">{t('No export records yet.', '还没有导出记录。')}</p> : (
            <div className="backup-record-list">
              {exportRecords.map((record) => <article className="backup-record" key={record.id}><div><strong>{record.fileName}</strong><span>{new Date(record.createdAt).toLocaleString()}</span></div><p>{formatExportKind(record.kind, t)} - {formatRecordStatus(record.status, t)}</p></article>)}
            </div>
          )}
        </section>
      </section>
    )
  }

  function renderTagsPage() {
    return (
      <section>
        {renderSettingsHeader(t('Tags', '标签'))}
        <section className="tag-manager">
          <div className="section-heading"><Tags /><h2>{t('Tags', '标签')}</h2></div>
          <div className="tag-create-row">
            <input aria-label={t('New tag name', '新标签名称')} placeholder={t('New tag', '新标签')} value={newTagName} onChange={(event) => setNewTagName(event.target.value)} />
            <select aria-label={t('New tag type', '新标签类型')} value={newTagType} onChange={(event) => setNewTagType(event.target.value as Tag['type'])}><option value="article">{t('Article', '文章')}</option><option value="note">{t('Note', '笔记')}</option></select>
            <ColorHexField label={t('New tag color', '新标签颜色')} value={newTagColor} onChange={setNewTagColor} />
            <button className="mini-icon-button" aria-label={t('Add tag', '添加标签')} onClick={createTag}><Plus /></button>
          </div>
          {tagRecords.length === 0 ? <p className="hint">{t('No tags yet.', '还没有标签。')}</p> : (
            <div className="tag-record-list">
              {tagRecords.map((tag) => <article className="tag-record" key={tag.id}><input aria-label={`${tag.name} ${t('name', '名称')}`} value={tag.name} onChange={(event) => updateTag(tag, { name: event.target.value })} /><select aria-label={`${tag.name} ${t('type', '类型')}`} value={tag.type} disabled><option value="article">{t('Article', '文章')}</option><option value="note">{t('Note', '笔记')}</option></select><ColorHexField label={`${tag.name} ${t('color', '颜色')}`} value={tag.colorHex} onChange={(value) => updateTag(tag, { colorHex: value })} /><button className="mini-icon-button danger-mini-button" aria-label={`${t('Delete', '删除')} ${tag.name}`} onClick={() => deleteTag(tag)}><Trash2 /></button></article>)}
            </div>
          )}
        </section>
      </section>
    )
  }

  function renderFoldersPage() {
    return (
      <section>
        {renderSettingsHeader(t('Folders', '文件夹'))}
        <section className="folder-manager">
          <div className="section-heading"><FolderIcon /><h2>{t('Folders', '文件夹')}</h2></div>
          <div className="folder-create-row settings-folder-create">
            <input aria-label={t('New folder name', '新文件夹名称')} placeholder={t('New folder', '新文件夹')} value={newFolderName} onChange={(event) => setNewFolderName(event.target.value)} />
            <button className="mini-icon-button" aria-label={t('Add folder', '添加文件夹')} onClick={createFolder}><Plus /></button>
          </div>
          <div className="folder-cover-editor settings-folder-cover-editor">
            <div className={`folder-cover-preview cover-${newFolderCoverStyle}`} style={{ '--folder-color': newFolderColor } as CSSProperties}>
              <span>{newFolderName.trim() || t('New folder', '新文件夹')}</span>
              <strong>{t('Folder cover', '文件夹封面')}</strong>
            </div>
            <ColorHexField label={t('Cover color', '封面颜色')} value={newFolderColor} onChange={setNewFolderColor} />
            <div className="folder-cover-style-row" aria-label={t('Cover style', '封面样式')}>
              {folderCoverStyles.map((style) => (
                <button className={newFolderCoverStyle === style.id ? 'active' : ''} key={style.id} onClick={() => setNewFolderCoverStyle(style.id)}>
                  {t(style.label[0], style.label[1])}
                </button>
              ))}
            </div>
            <div className="folder-color-row" aria-label={t('Cover color presets', '封面颜色预设')}>
              {folderColorPresets.map((color) => (
                <button className={newFolderColor === color ? 'active' : ''} key={color} style={{ background: color }} onClick={() => setNewFolderColor(color)} aria-label={color} />
              ))}
            </div>
          </div>
          <div className="folder-record-list settings-folder-list">
            {folderRecords.map((folder) => (
              <article className="folder-record settings-folder-record" key={folder.id}>
                <div className={`folder-cover-preview compact cover-${folderDisplayCoverStyle(folder)}`} style={{ '--folder-color': folderDisplayColor(folder) } as CSSProperties}>
                  <span>{folderDisplayName(folder, t)}</span>
                </div>
                <div className="settings-folder-record-fields">
                  <input aria-label={`${folderDisplayName(folder, t)} ${t('folder name', '文件夹名称')}`} defaultValue={folderDisplayName(folder, t)} disabled={folder.id === 'folder_unfiled'} onBlur={(event) => updateFolder(folder, { name: event.target.value })} />
                  {folder.id === 'folder_unfiled' ? (
                    <p className="hint">{t('System folder. Articles without a folder live here.', '系统文件夹。未放入文件夹的文章会在这里。')}</p>
                  ) : (
                    <>
                      <ColorHexField label={`${folderDisplayName(folder, t)} ${t('cover color', '封面颜色')}`} value={folderDisplayColor(folder)} onChange={(value) => updateFolder(folder, { colorHex: value })} />
                      <div className="folder-cover-style-row" aria-label={`${folderDisplayName(folder, t)} ${t('cover style', '封面样式')}`}>
                        {folderCoverStyles.map((style) => (
                          <button className={folderDisplayCoverStyle(folder) === style.id ? 'active' : ''} key={style.id} onClick={() => updateFolder(folder, { coverStyle: style.id })}>
                            {t(style.label[0], style.label[1])}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
                <button className="mini-icon-button danger-mini-button" aria-label={`${t('Delete folder', '删除文件夹')} ${folderDisplayName(folder, t)}`} disabled={folder.id === 'folder_unfiled'} onClick={() => deleteFolder(folder)}><Trash2 /></button>
              </article>
            ))}
          </div>
        </section>
      </section>
    )
  }

  function renderStoragePage() {
    return (
      <section>
        {renderSettingsHeader(t('Storage', '存储'))}
        <section className="settings-detail-panel">
          <div className="section-heading"><HardDrive /><h2>{t('Storage', '存储')}</h2></div>
          <div className="storage-path-list">
            <article><strong>{t('Local database', '本地数据库')}</strong><span>{t('IndexedDB inside the Android WebView app storage.', 'Android WebView 应用存储中的 IndexedDB。')}</span></article>
            <article><strong>{t('Imported audio', '导入的音频')}</strong><span>{t('Copied into app-controlled local storage for offline playback.', '复制到应用管理的本地存储，可离线播放。')}</span></article>
            <article><strong>{t('JSON backups', 'JSON 备份')}</strong><span>Documents/LinguaNote Reader/Backups/</span></article>
            <article><strong>{t('Markdown exports', 'Markdown 导出')}</strong><span>Documents/LinguaNote Reader/Exports/</span></article>
            <article><strong>{t('OneDrive backups', 'OneDrive 备份')}</strong><span>{t('/Apps/LinguaNote Reader/Backups/ after OneDrive is connected.', '连接 OneDrive 后位于 /Apps/LinguaNote Reader/Backups/。')}</span></article>
          </div>
          {storageSummary && (
            <div className="storage-stat-grid">
              <div><strong>{storageSummary.articles}</strong><span>{t('Articles', '文章')}</span></div>
              <div><strong>{storageSummary.paragraphs}</strong><span>{t('Paragraphs', '段落')}</span></div>
              <div><strong>{storageSummary.notes}</strong><span>{t('Notes', '笔记')}</span></div>
              <div><strong>{storageSummary.annotations}</strong><span>{t('Marks', '标注')}</span></div>
              <div><strong>{storageSummary.audioAssets}</strong><span>{t('Audio', '音频')}</span></div>
              <div><strong>{storageSummary.backupRecords}</strong><span>{t('Backups', '备份')}</span></div>
            </div>
          )}
          <p className="hint">{t('Backups include audio metadata but not audio file binaries. Microsoft tokens are never included in local JSON backups.', '备份包含音频元数据，但不包含音频文件本体。本地 JSON 备份永远不会包含 Microsoft token。')}</p>
        </section>
      </section>
    )
  }

  function renderLanguagePage() {
    if (!settings) return null
    return (
      <section>
        {renderSettingsHeader(t('Language', '语言'))}
        <section className="settings-detail-panel">
          <div className="section-heading"><Languages /><h2>{t('Language', '语言')}</h2></div>
          <label className="setting-row">
            <span>{t('Interface language', '界面语言')}</span>
            <select value={settings.language} onChange={(event) => updateSetting('language', event.target.value as AppSettings['language'])}>
              <option value="en">{t('English', '英文')}</option>
              <option value="zh-CN">{t('Simplified Chinese', '简体中文')}</option>
            </select>
          </label>
          <p className="hint">{t('This setting is stored in local backups.', '此设置会保存在本地备份中。')}</p>
        </section>
        {renderSettingsSaveBar()}
      </section>
    )
  }

  function renderDataPage() {
    return (
      <section>
        {renderSettingsHeader(t('Data & Privacy', '数据与隐私'))}
        {renderInfoList(t('Data & Privacy', '数据与隐私'), <HardDrive />, (
          <>
            <article><strong>{t('Stored on this device', '存储在此设备')}</strong><span>{t('Articles, paragraphs, notes, annotations, settings, and reading progress are stored locally in IndexedDB.', '文章、段落、笔记、标注、设置和阅读进度均本地存储在 IndexedDB 中。')}</span></article>
            <article><strong>{t('Audio privacy', '音频隐私')}</strong><span>{t('Imported audio is copied into app-controlled storage. Local and cloud backups include metadata, not audio files.', '导入音频会复制到应用管理的存储。本地与云端备份仅包含元数据，不包含音频文件。')}</span></article>
            <article><strong>{t('Network use', '网络使用')}</strong><span>{t('Core reading and note workflows work offline. Network is only needed for future OneDrive actions.', '核心阅读和笔记功能可离线使用。网络仅用于未来 OneDrive 操作。')}</span></article>
          </>
        ))}
      </section>
    )
  }

  function renderAccountPage() {
    return (
      <section>
        {renderSettingsHeader(t('Account', '账户'))}
        {renderInfoList(t('Account', '账户'), <Home />, (
          <>
            <article><strong>{t('Local mode', '本地模式')}</strong><span>{t('No account or sign-in is required to use LinguaNote Reader.', '使用 LinguaNote Reader 无需账户或登录。')}</span></article>
            <article><strong>{t('OneDrive', 'OneDrive')}</strong><span>{t('Not connected. OneDrive will only be used for manual backup, restore, and export after it is connected.', '尚未连接。连接后 OneDrive 仅用于手动备份、恢复和导出。')}</span></article>
          </>
        ))}
      </section>
    )
  }

  function renderAboutPage() {
    return (
      <section>
        {renderSettingsHeader(t('About', '关于'))}
        {renderInfoList(t('About & Version', '关于与版本'), <Settings />, (
          <>
            <article><strong>LinguaNote Reader</strong><span>{t('MVP 0.1 - Android-first offline reading notebook.', 'MVP 0.1 - Android 优先的离线阅读笔记本。')}</span></article>
            <article><strong>{t('Runtime', '运行环境')}</strong><span>{t('React, Capacitor Android, IndexedDB, and app-private audio storage.', 'React、Capacitor Android、IndexedDB 与应用私有音频存储。')}</span></article>
          </>
        ))}
      </section>
    )
  }

  if (settingsPage === 'home') return renderSettingsHome()
  if (settingsPage === 'appearance') return renderAppearancePage()
  if (settingsPage === 'typography') return renderTypographyPage()
  if (settingsPage === 'reading') return renderReadingPage()
  if (settingsPage === 'audio') return renderAudioPage()
  if (settingsPage === 'backup') return renderBackupPage()
  if (settingsPage === 'export') return renderExportPage()
  if (settingsPage === 'tags') return renderTagsPage()
  if (settingsPage === 'folders') return renderFoldersPage()
  if (settingsPage === 'storage') return renderStoragePage()
  if (settingsPage === 'language') return renderLanguagePage()
  if (settingsPage === 'data') return renderDataPage()
  if (settingsPage === 'account') return renderAccountPage()
  if (settingsPage === 'about') return renderAboutPage()

  return (
    <section>
      <header className="page-header">
        <div>
          <p className="eyebrow">{t('Local first', '本地优先')}</p>
          <h1>{t('Settings', '设置')}</h1>
        </div>
      </header>
      <section className="appearance-panel settings-info-panel">
        <div className="section-heading"><Home /><h2>{t('Account', '账户')}</h2></div>
        <div className="settings-info-list">
          <article><strong>{t('Local mode', '本地模式')}</strong><span>{t('No account or sign-in is required to use LinguaNote Reader.', '使用 LinguaNote Reader 无需账户或登录。')}</span></article>
          <article><strong>{t('OneDrive', 'OneDrive')}</strong><span>{t('Not connected. OneDrive will only be used for manual backup, restore, and export after it is connected.', '尚未连接。连接后 OneDrive 仅用于手动备份、恢复和导出。')}</span></article>
        </div>
      </section>
      <section className="appearance-panel settings-info-panel">
        <div className="section-heading"><HardDrive /><h2>{t('Data & Privacy', '数据与隐私')}</h2></div>
        <div className="settings-info-list">
          <article><strong>{t('Stored on this device', '存储在此设备')}</strong><span>{t('Articles, paragraphs, notes, annotations, settings, and reading progress are stored locally in IndexedDB.', '文章、段落、笔记、标注、设置和阅读进度均本地存储在 IndexedDB 中。')}</span></article>
          <article><strong>{t('Audio privacy', '音频隐私')}</strong><span>{t('Imported audio is copied into app-controlled storage. Local and cloud backups include metadata, not audio files.', '导入音频会复制到应用管理的存储。本地与云端备份仅包含元数据，不包含音频文件。')}</span></article>
          <article><strong>{t('Network use', '网络使用')}</strong><span>{t('Core reading and note workflows work offline. Network is only needed for future OneDrive actions.', '核心阅读和笔记功能可离线使用。网络仅用于未来的 OneDrive 操作。')}</span></article>
        </div>
      </section>
      <section className="appearance-panel settings-info-panel">
        <div className="section-heading"><Settings /><h2>{t('About & Version', '关于与版本')}</h2></div>
        <div className="settings-info-list">
          <article><strong>LinguaNote Reader</strong><span>{t('MVP 0.1 · Android-first offline reading notebook.', 'MVP 0.1 · Android 优先的离线阅读笔记本。')}</span></article>
          <article><strong>{t('Runtime', '运行环境')}</strong><span>{t('React, Capacitor Android, IndexedDB, and app-private audio storage.', 'React、Capacitor Android、IndexedDB 与应用私有音频存储。')}</span></article>
        </div>
      </section>
      {settings && (
        <section className="appearance-panel">
          <div className="section-heading">
            <Settings />
            <h2>{t('Appearance & Typography', '外观与排版')}</h2>
          </div>
          <label className="setting-row">
            <span>{t('Theme preset', '主题预设')}</span>
            <select value={themePresets.some((item) => item.themeName === settings.themeName) ? settings.themeName : 'Custom'} onChange={(event) => applyThemePreset(event.target.value)}>
              {themePresets.map((preset) => <option key={preset.themeName} value={preset.themeName}>{preset.themeName}</option>)}
              <option value="Custom" disabled>{t('Custom current theme', '当前自定义主题')}</option>
            </select>
          </label>
          <label className="setting-row">
            <span>{t('Theme name', '主题名称')}</span>
            <input value={settings.themeName} onChange={(event) => updateSetting('themeName', event.target.value)} />
          </label>
          <div className="theme-save-row"><input aria-label={t('New custom theme name', '新自定义主题名称')} placeholder={t('Save current colors as theme', '将当前颜色保存为主题')} value={newThemeName} onChange={(event) => setNewThemeName(event.target.value)} /><button className="mini-icon-button" aria-label={t('Save custom theme', '保存自定义主题')} onClick={saveCurrentTheme}><Plus /></button></div>{savedThemes.length > 0 && <div className="theme-record-list">{savedThemes.map((theme) => <article key={theme.id}><button onClick={() => applySavedTheme(theme)}><span style={{ background: theme.accentColor }} />{theme.name}</button><button className="mini-icon-button" aria-label={`${t('Rename theme', '重命名主题')} ${theme.name}`} onClick={() => renameSavedTheme(theme)}><Pencil /></button><button className="mini-icon-button danger-mini-button" aria-label={`${t('Delete theme', '删除主题')} ${theme.name}`} disabled={settings.themeName === theme.name} onClick={() => deleteSavedTheme(theme)}><Trash2 /></button></article>)}</div>}<div className="color-grid">
            <label>
              <span>{t('Paper', '纸张背景')}</span>
              <input type="color" value={settings.readingBackgroundColor} onChange={(event) => updateSetting('readingBackgroundColor', event.target.value)} />
            </label>
            <label>
              <span>{t('Text', '文字')}</span>
              <input type="color" value={settings.readerTextColor} onChange={(event) => updateSetting('readerTextColor', event.target.value)} />
            </label>
            <label>
              <span>{t('Accent', '强调色')}</span>
              <input type="color" value={settings.accentColor} onChange={(event) => updateSetting('accentColor', event.target.value)} />
            </label>
          </div>
          <label className="setting-row">
            <span>{t('English font', '英文正文字体')}</span>
            <select value={settings.englishFontFamily} onChange={(event) => updateSetting('englishFontFamily', event.target.value)}>
              <option value={'Georgia, Times New Roman, serif'}>Georgia</option>
              <option value={'Times New Roman, Times, serif'}>Times New Roman</option>
              <option value={'Arial, Helvetica, sans-serif'}>Arial</option>
              <option value={'system-ui, sans-serif'}>System Sans</option>
            </select>
          </label>
          <label className="setting-row">
            <span>{t('Chinese note font', '中文注释字体')}</span>
            <select value={settings.chineseFontFamily} onChange={(event) => updateSetting('chineseFontFamily', event.target.value)}>
              <option value={'system-ui, sans-serif'}>System Sans</option>
              <option value={'Microsoft YaHei, system-ui, sans-serif'}>Microsoft YaHei</option>
              <option value={'SimSun, serif'}>SimSun</option>
              <option value={'Noto Sans CJK SC, system-ui, sans-serif'}>Noto Sans CJK</option>
              <option value={'"Kaiti SC", "STKaiti", KaiTi, "LXGW WenKai", serif'}>{t('Handwritten Kaiti', '手写楷体')}</option>
            </select>
          </label>
          <label className="setting-row">
            <span>{t('Body size', '正文字号')} <strong>{settings.bodyFontSize}px</strong></span>
            <input type="range" min="16" max="24" step="1" value={settings.bodyFontSize} onChange={(event) => updateSetting('bodyFontSize', Number(event.target.value))} />
          </label>
          <label className="setting-row">
            <span>{t('Line height', '行高')} <strong>{settings.lineHeight.toFixed(2)}</strong></span>
            <input type="range" min="1.4" max="2" step="0.05" value={settings.lineHeight} onChange={(event) => updateSetting('lineHeight', Number(event.target.value))} />
          </label>
          <label className="setting-row">
            <span>{t('Paragraph gap', '段落间距')} <strong>{settings.paragraphSpacing}px</strong></span>
            <input type="range" min="14" max="36" step="1" value={settings.paragraphSpacing} onChange={(event) => updateSetting('paragraphSpacing', Number(event.target.value))} />
          </label>
          <label className="toggle-row">
            <span>{t('Show Chinese notes by default', '默认显示中文注释')}</span>
            <input type="checkbox" checked={settings.defaultChineseNoteVisible} onChange={(event) => updateSetting('defaultChineseNoteVisible', event.target.checked)} />
          </label>
          <label className="setting-row">
            <span>{t('Default audio speed', '默认音频速度')}</span>
            <select
              value={settings.defaultPlaybackSpeed}
              onChange={(event) => updateSetting('defaultPlaybackSpeed', Number(event.target.value) as AppSettings['defaultPlaybackSpeed'])}
            >
              <option value={1}>1x</option>
              <option value={1.25}>1.25x</option>
              <option value={1.5}>1.5x</option>
              <option value={2}>2x</option>
            </select>
          </label>
        </section>
      )}
      {settings && (() => {
        const annotationStyles = annotationStyleSettings(settings)
        const renderColors = (kind: 'highlight' | 'underline') => {
          const colors = kind === 'highlight' ? annotationStyles.highlightColors : annotationStyles.underlineColors
          const defaultId = kind === 'highlight' ? settings.defaultHighlightColorId : settings.defaultUnderlineColorId
          return <div className="annotation-style-list">{colors.map((color) => (
            <article key={color.id}>
              <input aria-label={`${color.name} name`} value={color.name} onChange={(event) => void updateAnnotationColor(kind, color.id, { name: event.target.value })} />
              <input aria-label={`${color.name} color`} type="color" value={color.hex} onChange={(event) => void updateAnnotationColor(kind, color.id, { hex: event.target.value })} />
              <button className={defaultId === color.id ? 'tool-chip active' : 'tool-chip'} onClick={() => void updateSetting(kind === 'highlight' ? 'defaultHighlightColorId' : 'defaultUnderlineColorId', color.id)}>{defaultId === color.id ? t('Default', '默认') : t('Set default', '设为默认')}</button>
              <button className="mini-icon-button danger-mini-button" aria-label={`${t('Delete', '删除')} ${color.name}`} disabled={colors.length === 1} onClick={() => void deleteAnnotationColor(kind, color.id)}><Trash2 /></button>
            </article>
          ))}</div>
        }
        return <section className="appearance-panel annotation-style-manager">
          <div className="section-heading"><Highlighter /><h2>{t('Annotation styles', '标注样式')}</h2></div>
          <label className="setting-row"><span>{t('Highlight opacity', '高亮透明度')}</span><input type="range" min="0.2" max="0.9" step="0.05" value={annotationStyles.highlightOpacity} onChange={(event) => void updateSetting('highlightOpacity', Number(event.target.value))} /><strong>{Math.round(annotationStyles.highlightOpacity * 100)}%</strong></label>
          <label className="setting-row"><span>{t('Underline thickness', '下划线粗细')}</span><input type="range" min="1" max="5" step="1" value={annotationStyles.underlineThickness} onChange={(event) => void updateSetting('underlineThickness', Number(event.target.value))} /><strong>{annotationStyles.underlineThickness}px</strong></label>
          <h3>{t('Highlight colors', '高亮颜色')}</h3>
          {renderColors('highlight')}
          <div className="annotation-color-create"><input placeholder={t('Color name', '颜色名称')} value={newHighlightName} onChange={(event) => setNewHighlightName(event.target.value)} /><input aria-label={t('Highlight color', '高亮颜色')} type="color" value={newHighlightHex} onChange={(event) => setNewHighlightHex(event.target.value)} /><button className="mini-icon-button" aria-label={t('Add highlight color', '添加高亮颜色')} onClick={() => void addAnnotationColor('highlight')}><Plus /></button></div>
          <h3>{t('Underline colors', '下划线颜色')}</h3>
          {renderColors('underline')}
          <div className="annotation-color-create"><input placeholder={t('Color name', '颜色名称')} value={newUnderlineName} onChange={(event) => setNewUnderlineName(event.target.value)} /><input aria-label={t('Underline color', '下划线颜色')} type="color" value={newUnderlineHex} onChange={(event) => setNewUnderlineHex(event.target.value)} /><button className="mini-icon-button" aria-label={t('Add underline color', '添加下划线颜色')} onClick={() => void addAnnotationColor('underline')}><Plus /></button></div>
        </section>
      })()}
      {settings && (
        <section className="appearance-panel">
          <div className="section-heading">
            <Languages />
            <h2>{t('Language', '语言')}</h2>
          </div>
          <label className="setting-row">
            <span>{t('Interface language', '界面语言')}</span>
            <select value={settings.language} onChange={(event) => updateSetting('language', event.target.value as AppSettings['language'])}>
              <option value="en">{t('English', '英文')}</option>
              <option value="zh-CN">{t('Simplified Chinese', '简体中文')}</option>
            </select>
          </label>
          <p className="hint">{t('This setting is stored in local backups.', '此设置会保存在本地备份中。')}</p>
        </section>
      )}
      <section className="appearance-panel">
        <div className="section-heading">
          <HardDrive />
            <h2>{t('Storage', '存储')}</h2>
        </div>
        <div className="storage-path-list">
          <article><strong>{t('Local database', '本地数据库')}</strong><span>{t('IndexedDB inside the Android WebView app storage.', 'Android WebView 应用存储中的 IndexedDB。')}</span></article>
          <article><strong>{t('Imported audio', '导入的音频')}</strong><span>{t('Copied into app-controlled local storage for offline playback.', '复制到应用管理的本地存储，可离线播放。')}</span></article>
          <article><strong>{t('JSON backups', 'JSON 备份')}</strong><span>Documents/LinguaNote Reader/Backups/</span></article>
          <article><strong>{t('Markdown exports', 'Markdown 导出')}</strong><span>Documents/LinguaNote Reader/Exports/</span></article>
          <article><strong>{t('OneDrive backups', 'OneDrive 备份')}</strong><span>{t('/Apps/LinguaNote Reader/Backups/ after OneDrive is connected.', '连接 OneDrive 后位于 /Apps/LinguaNote Reader/Backups/。')}</span></article>
        </div>
        {storageSummary && (
          <div className="storage-stat-grid">
            <div><strong>{storageSummary.articles}</strong><span>{t('Articles', '文章')}</span></div>
            <div><strong>{storageSummary.paragraphs}</strong><span>{t('Paragraphs', '段落')}</span></div>
            <div><strong>{storageSummary.notes}</strong><span>{t('Notes', '笔记')}</span></div>
            <div><strong>{storageSummary.annotations}</strong><span>{t('Marks', '标注')}</span></div>
            <div><strong>{storageSummary.audioAssets}</strong><span>{t('Audio', '音频')}</span></div>
            <div><strong>{storageSummary.backupRecords}</strong><span>{t('Backups', '备份')}</span></div>
          </div>
        )}
          <p className="hint">{t('Backups include audio metadata but not audio file binaries. Microsoft tokens are never included in local JSON backups.', '备份包含音频元数据，但不包含音频文件本体。本地 JSON 备份永远不会包含 Microsoft token。')}</p>
      </section>
      <section className="tag-manager">
        <div className="section-heading">
          <Tags />
          <h2>{t('Tags', '标签')}</h2>
        </div>
        <div className="tag-create-row">
          <input aria-label={t('New tag name', '新标签名称')} placeholder={t('New tag', '新标签')} value={newTagName} onChange={(event) => setNewTagName(event.target.value)} />
          <select aria-label={t('New tag type', '新标签类型')} value={newTagType} onChange={(event) => setNewTagType(event.target.value as Tag['type'])}>
            <option value="article">{t('Article', '文章')}</option>
            <option value="note">{t('Note', '笔记')}</option>
          </select>
          <input aria-label={t('New tag color', '新标签颜色')} type="color" value={newTagColor} onChange={(event) => setNewTagColor(event.target.value)} />
          <button className="mini-icon-button" aria-label={t('Add tag', '添加标签')} onClick={createTag}><Plus /></button>
        </div>
        {tagRecords.length === 0 ? (
          <p className="hint">{t('No tags yet.', '还没有标签。')}</p>
        ) : (
          <div className="tag-record-list">
            {tagRecords.map((tag) => (
              <article className="tag-record" key={tag.id}>
                <input aria-label={`${tag.name} ${t('name', '名称')}`} value={tag.name} onChange={(event) => updateTag(tag, { name: event.target.value })} />
                <select aria-label={`${tag.name} ${t('type', '类型')}`} value={tag.type} disabled>
                  <option value="article">{t('Article', '文章')}</option>
                  <option value="note">{t('Note', '笔记')}</option>
                </select>
                <input aria-label={`${tag.name} ${t('color', '颜色')}`} type="color" value={tag.colorHex} onChange={(event) => updateTag(tag, { colorHex: event.target.value })} />
                <button className="mini-icon-button danger-mini-button" aria-label={`${t('Delete', '删除')} ${tag.name}`} onClick={() => deleteTag(tag)}><Trash2 /></button>
              </article>
            ))}
          </div>
        )}
      </section>
      <section className="folder-manager">
        <div className="section-heading">
          <FolderIcon />
          <h2>{t('Folders', '文件夹')}</h2>
        </div>
        <div className="folder-create-row">
          <input aria-label={t('New folder name', '新文件夹名称')} placeholder={t('New folder', '新文件夹')} value={newFolderName} onChange={(event) => setNewFolderName(event.target.value)} />
          <button className="mini-icon-button" aria-label={t('Add folder', '添加文件夹')} onClick={createFolder}><Plus /></button>
        </div>
        <div className="folder-record-list">
          {folderRecords.map((folder) => (
            <article className="folder-record" key={folder.id}>
              <FolderIcon />
              <input
                aria-label={`${folder.name} folder name`}
                defaultValue={folder.name}
                disabled={folder.id === 'folder_unfiled'}
                onBlur={(event) => updateFolder(folder, { name: event.target.value })}
              />
              <button
                className="mini-icon-button danger-mini-button"
                aria-label={`Delete folder ${folder.name}`}
                disabled={folder.id === 'folder_unfiled'}
                onClick={() => deleteFolder(folder)}
              >
                <Trash2 />
              </button>
            </article>
          ))}
        </div>
      </section>
      <div className="settings-list">
        <button onClick={downloadBackup}><Archive /><span>{t('Export local JSON backup', '导出本地 JSON 备份')}</span></button>
        <label className="file-action">
          <Archive />
          <span>{t('Restore local JSON backup', '恢复本地 JSON 备份')}</span>
          <input type="file" accept="application/json,.json" onChange={(event) => { const file = event.target.files?.[0]; event.currentTarget.value = ""; void restoreBackup(file) }} />
        </label>
      </div>
      {pendingRestore && (
        <section className="restore-preview">
          <div className="section-heading">
            <Archive />
            <h2>{t('Restore Preview', '恢复预览')}</h2>
          </div>
          <div className="restore-preview-summary">
            <strong>{pendingRestore.fileName}</strong>
            <span>{t('Exported', '已导出')} {new Date(pendingRestore.payload.exportedAt).toLocaleString()}</span>
            <p>{formatBackupSummary(pendingRestore.payload.summary, t)}</p>
          </div>
          <div className="restore-conflict-list" aria-label={t('Restore changes', '恢复变更')}>
            <p><strong>{t('Add', '新增')}</strong><span>{t(`${pendingRestore.preview.imported.articles} articles, ${pendingRestore.preview.imported.paragraphs} paragraphs, ${pendingRestore.preview.imported.notes} notes, ${pendingRestore.preview.imported.annotations} marks, and ${pendingRestore.preview.imported.audioAssets} audio records.`, `${pendingRestore.preview.imported.articles} 篇文章、${pendingRestore.preview.imported.paragraphs} 个段落、${pendingRestore.preview.imported.notes} 条笔记、${pendingRestore.preview.imported.annotations} 个标注和 ${pendingRestore.preview.imported.audioAssets} 条音频记录。`)}</span></p>
            <p><strong>{t('Add', '新增')}</strong><span>{t(`${pendingRestore.preview.imported.notebooks} notebooks, ${pendingRestore.preview.imported.folders} folders, and ${pendingRestore.preview.imported.articleTags + pendingRestore.preview.imported.noteTags} tags.`, `${pendingRestore.preview.imported.notebooks} 个笔记本、${pendingRestore.preview.imported.folders} 个文件夹和 ${pendingRestore.preview.imported.articleTags + pendingRestore.preview.imported.noteTags} 个标签。`)}</span></p>
            {pendingRestore.preview.skipped.articles > 0 && <p><strong>{t('Skip', '跳过')}</strong><span>{t(`${pendingRestore.preview.skipped.articles} duplicate article${pendingRestore.preview.skipped.articles === 1 ? '' : 's'} and their linked content.`, `${pendingRestore.preview.skipped.articles} 篇重复文章及其关联内容。`)}</span></p>}
            {pendingRestore.preview.skipped.notebooks + pendingRestore.preview.skipped.folders + pendingRestore.preview.skipped.tags > 0 && <p><strong>{t('Skip', '跳过')}</strong><span>{t(`${pendingRestore.preview.skipped.notebooks} notebooks, ${pendingRestore.preview.skipped.folders} folders, and ${pendingRestore.preview.skipped.tags} tags already stored on this device.`, `${pendingRestore.preview.skipped.notebooks} 个笔记本、${pendingRestore.preview.skipped.folders} 个文件夹和 ${pendingRestore.preview.skipped.tags} 个本机已有标签。`)}</span></p>}
            {pendingRestore.preview.renamedArticleCopies > 0 && <p><strong>{t('Rename', '重命名')}</strong><span>{t(`${pendingRestore.preview.renamedArticleCopies} same-title article${pendingRestore.preview.renamedArticleCopies === 1 ? '' : 's'} with (Imported).`, `${pendingRestore.preview.renamedArticleCopies} 篇同名文章会添加“(Imported)”后缀。`)}</span></p>}
            {pendingRestore.preview.imported.audioAssets > 0 && <p><strong>{t('Audio', '音频')}</strong><span>{t('Audio metadata will be restored, but audio files are not included in local backups and must be re-imported.', '会恢复音频 metadata，但本地备份不包含音频文件，需要重新导入后才能播放。')}</span></p>}
          </div>
          {pendingRestore.preview.willOverwriteSettings ? (
            <label className="toggle-row">
              <span>{t('Replace appearance and language settings', '替换外观和语言设置')}</span>
              <input
                type="checkbox"
                checked={pendingRestore.applySettings}
                onChange={(event) => setPendingRestore({ ...pendingRestore, applySettings: event.target.checked })}
              />
            </label>
          ) : (
            <p className="hint">{t('This backup does not include appearance or language settings.', '此备份不包含外观或语言设置。')}</p>
          )}
          <div className="restore-preview-actions">
            <button className="secondary-button" onClick={() => setPendingRestore(null)}>{t('Cancel', '取消')}</button>
            <button className="primary-button" onClick={confirmRestoreBackup}>{t('Import backup', '导入备份')}</button>
          </div>
        </section>
      )}
      {restoreConfirmationOpen && pendingRestore && (
        <RestoreConfirmationDrawer
          fileName={pendingRestore.fileName}
          preview={pendingRestore.preview}
          applySettings={pendingRestore.applySettings}
          isRestoring={isRestoring}
          onClose={() => !isRestoring && setRestoreConfirmationOpen(false)}
          onConfirm={confirmRestoreBackup}
        />
      )}      {backupStatus && <p className="hint restore-status">{backupStatus}</p>}
      {restoreStatus && <p className="hint restore-status">{restoreStatus}</p>}
      <section className="backup-history">
        <h2>{t('Recent Exports', '最近导出')}</h2>
        {exportRecords.length === 0 ? (
          <p className="hint">{t('No export records yet.', '还没有导出记录。')}</p>
        ) : (
          <div className="backup-record-list">
            {exportRecords.map((record) => (
              <article className="backup-record" key={record.id}>
                <div>
                  <strong>{record.fileName}</strong>
                  <span>{new Date(record.createdAt).toLocaleString()}</span>
                </div>
                <p>{formatExportKind(record.kind, t)} · {formatRecordStatus(record.status, t)}</p>
              </article>
            ))}
          </div>
        )}
      </section>
      <section className="backup-history">
        <h2>{t('Recent Backups', '最近备份')}</h2>
        {backupRecords.length === 0 ? (
          <p className="hint">{t('No backup records yet.', '还没有备份记录。')}</p>
        ) : (
          <div className="backup-record-list">
            {backupRecords.map((record) => (
              <article className="backup-record" key={record.id}>
                <div>
                  <strong>{record.fileName}</strong>
                  <span>{new Date(record.createdAt).toLocaleString()}</span>
                </div>
                <p>{formatBackupSummary(record.summary, t)}</p>
              </article>
            ))}
          </div>
        )}
      </section>
    </section>
  )
}

function RestoreConfirmationDrawer({
  fileName,
  preview,
  applySettings,
  isRestoring,
  onClose,
  onConfirm,
}: {
  fileName: string
  preview: RestorePreview
  applySettings: boolean
  isRestoring: boolean
  onClose: () => void
  onConfirm: () => void
}) {
  const t = useUiText()
  const skippedCount = preview.skipped.articles + preview.skipped.notebooks + preview.skipped.folders + preview.skipped.tags

  return (
    <aside className="drawer-backdrop">
      <section className="note-drawer restore-confirmation-drawer" aria-label={t('Confirm backup restore', '确认恢复备份')}>
        <header className="drawer-header">
          <div>
            <span className="drawer-handle" />
            <strong>{t('Import backup?', '导入备份？')}</strong>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close" disabled={isRestoring}><X /></button>
        </header>
        <p className="restore-confirmation-file">{fileName}</p>
        <div className="restore-confirmation-summary">
          <p><strong>{preview.imported.articles}</strong><span>{t('articles will be added', '篇文章将被添加')}</span></p>
          <p><strong>{preview.imported.notes}</strong><span>{t('notes will be added', '条笔记将被添加')}</span></p>
          <p><strong>{skippedCount}</strong><span>{t('existing items will be skipped', '个已有项目将被跳过')}</span></p>
        </div>
        <p className="hint">{t('This imports a separate copy of eligible content. Existing articles are never overwritten.', '符合条件的内容会作为独立副本导入，不会覆盖已有文章。')}</p>
        {preview.imported.audioAssets > 0 && <p className="drawer-error">{t('Audio metadata will be restored, but audio files are not included in local backups. Re-import audio files before playback.', '会恢复音频 metadata，但本地备份不包含音频文件。播放前请重新导入音频文件。')}</p>}
        {applySettings && <p className="drawer-error">{t('Appearance and language settings will be replaced.', '外观和语言设置将被替换。')}</p>}
        <div className="restore-preview-actions">
          <button className="secondary-button" onClick={onClose} disabled={isRestoring}>{t('Go back', '返回')}</button>
          <button className="primary-button" onClick={onConfirm} disabled={isRestoring}>{isRestoring ? t('Importing...', '正在导入...') : t('Confirm import', '确认导入')}</button>
        </div>
      </section>
    </aside>
  )
}

function RestorePreviewDetails({ preview }: { preview: RestorePreview }) {
  const t = useUiText()
  const importedArticles = preview.details.importedArticles.slice(0, 6)
  const skippedArticles = preview.details.skippedArticles.slice(0, 6)
  const audioItems = preview.details.audioNeedsReimport.slice(0, 6)

  return (
    <section className="restore-detail-card">
      <div className="restore-detail-header">
        <strong>{t('Restore detail', '恢复详情')}</strong>
        <span>{t('Preview generated from this backup and current local library.', '根据此备份和当前本地书库生成的预览。')}</span>
      </div>
      {importedArticles.length > 0 && (
        <div className="restore-detail-group">
          <h3>{t('Will import', '将导入')}</h3>
          {importedArticles.map((article) => (
            <p key={`${article.title}-${article.paragraphs}`}>
              <strong>{article.willRename ? `${article.title} (Imported)` : article.title}</strong>
              <span>{t(`${article.paragraphs} paragraphs, ${article.notes} notes, ${article.annotations} annotations`, `${article.paragraphs} 个段落、${article.notes} 条笔记、${article.annotations} 个标注`)}</span>
            </p>
          ))}
        </div>
      )}
      {(skippedArticles.length > 0 || preview.details.skippedCollections.length > 0) && (
        <div className="restore-detail-group">
          <h3>{t('Conflicts and skipped items', '冲突与跳过项')}</h3>
          {skippedArticles.map((article) => (
            <p key={article.title}>
              <strong>{article.title}</strong>
              <span>{t('Skipped because the same content already exists on this device.', '因本机已有相同内容而跳过。')}</span>
            </p>
          ))}
          {preview.details.skippedCollections.map((item) => (
            <p key={`${item.label}-${item.reason}`}>
              <strong>{item.label}</strong>
              <span>{item.reason === 'already_exists' ? t(`${item.count} already exist locally.`, `${item.count} 个本机已存在。`) : t(`${item.count} skipped because the parent article or note was not imported.`, `${item.count} 个因父级文章或笔记未导入而跳过。`)}</span>
            </p>
          ))}
        </div>
      )}
      {audioItems.length > 0 && (
        <div className="restore-detail-group">
          <h3>{t('Audio files', '音频文件')}</h3>
          {audioItems.map((item) => (
            <p key={`${item.articleTitle}-${item.label}`}>
              <strong>{item.label}</strong>
              <span>{t(`Metadata only. Re-import audio for "${item.articleTitle}" before playback.`, `仅恢复 metadata。播放「${item.articleTitle}」前需重新导入音频。`)}</span>
            </p>
          ))}
        </div>
      )}
      <RestoreLogList logs={preview.details.logs} />
    </section>
  )
}

function RestoreResultDetails({ result }: { result: RestoreResult }) {
  const t = useUiText()
  const importedArticles = result.details.importedArticles.slice(0, 8)

  return (
    <section className="restore-preview restore-result-detail">
      <div className="section-heading"><Archive /><h2>{t('Restore Result', '恢复结果')}</h2></div>
      <div className="restore-confirmation-summary">
        <p><strong>{result.imported.articles}</strong><span>{t('articles imported', '篇文章已导入')}</span></p>
        <p><strong>{result.imported.notes}</strong><span>{t('notes imported', '条笔记已导入')}</span></p>
        <p><strong>{result.skippedArticles}</strong><span>{t('duplicates skipped', '篇重复文章已跳过')}</span></p>
      </div>
      {importedArticles.length > 0 && (
        <div className="restore-detail-group">
          <h3>{t('Imported articles', '已导入文章')}</h3>
          {importedArticles.map((article) => (
            <p key={article.title}>
              <strong>{article.title}</strong>
              <span>{t(`${article.paragraphs} paragraphs, ${article.notes} notes, ${article.annotations} annotations, ${article.audioAssets} audio records`, `${article.paragraphs} 个段落、${article.notes} 条笔记、${article.annotations} 个标注、${article.audioAssets} 条音频记录`)}</span>
            </p>
          ))}
        </div>
      )}
      {result.details.skippedArticles.length > 0 && (
        <div className="restore-detail-group">
          <h3>{t('Skipped duplicates', '已跳过重复项')}</h3>
          {result.details.skippedArticles.slice(0, 8).map((article) => (
            <p key={article.title}><strong>{article.title}</strong><span>{t('Same content hash already existed locally.', '本机已有相同 contentHash。')}</span></p>
          ))}
        </div>
      )}
      {result.details.audioNeedsReimport.length > 0 && (
        <div className="restore-detail-group">
          <h3>{t('Audio needs re-import', '音频需重新导入')}</h3>
          {result.details.audioNeedsReimport.slice(0, 8).map((item) => (
            <p key={`${item.articleTitle}-${item.label}`}><strong>{item.label}</strong><span>{item.articleTitle}</span></p>
          ))}
        </div>
      )}
      {result.details.failedItems.length > 0 && (
        <div className="restore-detail-group restore-failed-group">
          <h3>{t('Failed items', '失败项')}</h3>
          {result.details.failedItems.map((item) => <p key={item.label}><strong>{item.label}</strong><span>{item.reason}</span></p>)}
        </div>
      )}
      <RestoreLogList logs={result.details.logs} />
    </section>
  )
}

function RestoreLogList({ logs }: { logs: string[] }) {
  const t = useUiText()
  if (logs.length === 0) return null
  return (
    <div className="restore-log-list">
      <h3>{t('Restore log', '恢复日志')}</h3>
      {logs.map((entry) => <p key={entry}>{entry}</p>)}
    </div>
  )
}

function formatBackupSummary(summary: BackupSummary, t: UiText) {
  return t(
    `${summary.articles} articles, ${summary.notes} notes, ${summary.annotations} annotations, ${summary.audioAssets} audio files`,
    `${summary.articles} 篇文章、${summary.notes} 条笔记、${summary.annotations} 个标注、${summary.audioAssets} 条音频记录`,
  )
}

function formatRestoreResult(result: RestoreResult, t: UiText) {
  return t(
    `Imported ${result.imported.articles} articles, ${result.imported.notes} notes, ${result.imported.audioAssets} audio files; skipped ${result.skippedArticles} duplicates.`,
    `已导入 ${result.imported.articles} 篇文章、${result.imported.notes} 条笔记、${result.imported.audioAssets} 条音频记录；已跳过 ${result.skippedArticles} 篇重复文章。`,
  )
}

function formatExportKind(kind: ExportRecord['kind'], t: UiText) {
  if (kind === 'article_markdown') return t('Article Markdown', '文章 Markdown')
  if (kind === 'notebook_markdown') return t('Notebook Markdown', '笔记本 Markdown')
  return t('Full JSON', '完整 JSON')
}

function formatRecordStatus(status: ExportRecord['status'] | BackupRecord['status'], t: UiText) {
  return status === 'success' ? t('success', '成功') : t('failed', '失败')
}

export default App



















