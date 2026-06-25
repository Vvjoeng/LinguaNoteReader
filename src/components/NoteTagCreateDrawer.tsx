import { type CSSProperties } from 'react'
import { X } from 'lucide-react'
import { ColorHexField, normalizeHexColor } from './ColorHexField'

type UiText = (english: string, chinese: string) => string

export function NoteTagCreateDrawer({
  name,
  color,
  presets,
  t,
  onNameChange,
  onColorChange,
  onClose,
  onCreate,
}: {
  name: string
  color: string
  presets: readonly string[]
  t: UiText
  onNameChange: (value: string) => void
  onColorChange: (value: string) => void
  onClose: () => void
  onCreate: () => void
}) {
  const normalizedColor = normalizeHexColor(color) || '#C9DCCF'
  return (
    <aside className="drawer-backdrop">
      <section className="note-drawer folder-manager-drawer note-tag-create-drawer" aria-label={t('Create note tag', '新建笔记标签')}>
        <header className="drawer-header">
          <div>
            <span className="drawer-handle" />
            <strong>{t('Create note tag', '新建笔记标签')}</strong>
            <p>{t('Create a tag for collecting vocabulary, grammar, listening notes, or reading themes.', '创建标签，用来整理词汇、语法、听力笔记或阅读主题。')}</p>
          </div>
          <button className="icon-button" onClick={onClose} aria-label={t('Close', '关闭')}><X /></button>
        </header>
        <div className="folder-create-row library-folder-create">
          <input
            aria-label={t('New note tag name', '新笔记标签名称')}
            placeholder={t('New note tag', '新笔记标签')}
            value={name}
            onChange={(event) => onNameChange(event.target.value)}
          />
        </div>
        <div className="folder-visual-editor">
          <div className="folder-editor-preview note-tag-create-preview" style={{ '--tag-color': normalizedColor } as CSSProperties}>
            <span className="note-tag-shelf-dot" />
            <div>
              <span>{name.trim() || t('New note tag', '新笔记标签')}</span>
              <strong>{t('Tag', '标签')}</strong>
            </div>
          </div>
          <section className="folder-editor-panel">
            <div className="folder-editor-section-title">
              <strong>{t('Tag color', '标签颜色')}</strong>
            </div>
            <div className="folder-editor-color-board">
              <ColorHexField label={t('Tag color', '标签颜色')} value={color} onChange={onColorChange} />
            </div>
            <div className="folder-color-row folder-editor-color-row" aria-label={t('Tag color presets', '标签颜色预设')}>
              {presets.map((preset) => (
                <button className={normalizedColor === preset ? 'active' : ''} key={preset} style={{ background: preset }} onClick={() => onColorChange(preset)} aria-label={preset} />
              ))}
            </div>
          </section>
        </div>
        <div className="folder-manager-actions">
          <button className="folder-manager-cancel-button" onClick={onClose}>{t('Cancel', '取消')}</button>
          <button className="folder-manager-confirm-button" disabled={!name.trim() || !normalizeHexColor(color)} onClick={onCreate}>{t('Confirm', '确认')}</button>
        </div>
      </section>
    </aside>
  )
}
