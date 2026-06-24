export function normalizeSlug(input: string) {
  return input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 48)
    .replace(/-+$/g, '')
}

export function slugFromTitle(title: string) {
  const words = normalizeSlug(title).split('-').filter(Boolean)
  return words.slice(0, 4).join('-') || 'untitled-article'
}

export function uniqueSlug(baseSlug: string, existingSlugs: Iterable<string>) {
  const base = normalizeSlug(baseSlug) || 'untitled-article'
  const existing = new Set(Array.from(existingSlugs).map((slug) => slug.toLowerCase()))
  if (!existing.has(base)) return base
  let suffix = 2
  while (existing.has(`${base}-${suffix}`)) suffix += 1
  return `${base}-${suffix}`
}

export function audioFolderForSlug(slug: string) {
  return `audios/${slug}`
}

export function audioPathForSlug(slug: string, storedFileName: string) {
  return `${audioFolderForSlug(slug)}/${storedFileName}`
}

export function extensionFromFileName(fileName: string) {
  const match = fileName.toLowerCase().match(/\.([a-z0-9]+)$/)
  return match?.[1] || 'mp3'
}

export function storedAudioFileName(input: { kind: 'full_article' | 'paragraph'; paragraphIndex?: number; originalFileName: string }) {
  const extension = extensionFromFileName(input.originalFileName)
  if (input.kind === 'full_article') return `full.${extension}`
  const index = Math.max(1, input.paragraphIndex || 1)
  return `p${String(index).padStart(2, '0')}.${extension}`
}
