import type { AnnotationColor, AppSettings } from './types'

export const defaultHighlightColors: AnnotationColor[] = [
  { id: 'highlight_quiet_gold', name: 'Quiet Gold', hex: '#E8D79D' },
  { id: 'highlight_sage', name: 'Sage', hex: '#BFD0B4' },
  { id: 'highlight_mist_blue', name: 'Mist Blue', hex: '#B9C8D8' },
]

export const defaultUnderlineColors: AnnotationColor[] = [
  { id: 'underline_sage', name: 'Sage', hex: '#6D7F5F' },
  { id: 'underline_ink_blue', name: 'Ink Blue', hex: '#58758F' },
  { id: 'underline_terracotta', name: 'Terracotta', hex: '#B85C38' },
]

export function annotationStyleSettings(settings?: AppSettings) {
  const highlightColors = settings?.highlightColors?.length ? settings.highlightColors : defaultHighlightColors
  const underlineColors = settings?.underlineColors?.length ? settings.underlineColors : defaultUnderlineColors
  const defaultHighlight = highlightColors.find((color) => color.id === settings?.defaultHighlightColorId) || highlightColors[0]
  const defaultUnderline = underlineColors.find((color) => color.id === settings?.defaultUnderlineColorId) || underlineColors[0]
  return {
    highlightColors,
    underlineColors,
    defaultHighlight,
    defaultUnderline,
    highlightOpacity: settings?.highlightOpacity ?? 0.58,
    underlineThickness: settings?.underlineThickness ?? 2,
  }
}
