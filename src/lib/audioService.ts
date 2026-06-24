import { Capacitor } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { createId, db, nowIso } from './db'
import { audioPathForSlug, slugFromTitle, storedAudioFileName } from './slug'
import type { Article, AudioAsset } from './types'

const supportedAudioTypes = new Set(['audio/mpeg', 'audio/mp4', 'audio/wav', 'audio/ogg', 'audio/x-m4a'])
const supportedExtensions = ['.mp3', '.m4a', '.wav', '.ogg', '.aac']

function hasSupportedExtension(fileName: string) {
  const lower = fileName.toLowerCase()
  return supportedExtensions.some((extension) => lower.endsWith(extension))
}

function readFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

function dataUrlToBase64(dataUrl: string) {
  return dataUrl.split(',')[1] || ''
}

async function deleteStoredAudioFile(asset: AudioAsset) {
  if (!Capacitor.isNativePlatform()) return
  const path = asset.filePath || (asset.storedFileName ? `audio/${asset.storedFileName}` : '')
  if (!path) return
  await Filesystem.deleteFile({
    path,
    directory: Directory.Data,
  }).catch(() => undefined)
}

export function validateAudioFile(file: File) {
  if (!supportedAudioTypes.has(file.type) && !hasSupportedExtension(file.name)) {
    throw new Error('Supported audio formats: mp3, m4a, wav, ogg.')
  }
}

export async function saveAudioAsset(input: {
  article: Article
  paragraphId?: string
  paragraphIndex?: number
  kind: 'full_article' | 'paragraph'
  file: File
  note?: string
}) {
  validateAudioFile(input.file)
  const timestamp = nowIso()
  const id = createId('audio')
  const slug = input.article.slug || slugFromTitle(input.article.title)
  if (!input.article.slug) {
    await db.articles.update(input.article.id, { slug, updatedAt: timestamp })
  }
  const storedFileName = storedAudioFileName({
    kind: input.kind,
    paragraphIndex: input.paragraphIndex,
    originalFileName: input.file.name,
  })
  const filePath = audioPathForSlug(slug, storedFileName)
  const dataUrl = await readFileAsDataUrl(input.file)
  let localUri = dataUrl

  if (Capacitor.isNativePlatform()) {
    await Filesystem.writeFile({
      path: filePath,
      data: dataUrlToBase64(dataUrl),
      directory: Directory.Data,
      recursive: true,
    })
    const uri = await Filesystem.getUri({ path: filePath, directory: Directory.Data })
    localUri = uri.uri
  }

  const asset: AudioAsset = {
    id,
    articleId: input.article.id,
    paragraphId: input.paragraphId,
    paragraphIndex: input.paragraphIndex,
    kind: input.kind,
    audioType: input.kind === 'full_article' ? 'full' : 'paragraph',
    originalFileName: input.file.name,
    storedFileName,
    filePath,
    localUri,
    mimeType: input.file.type || 'audio/mpeg',
    size: input.file.size,
    note: input.note?.trim(),
    createdAt: timestamp,
    updatedAt: timestamp,
  }

  const existing = await db.audioAssets
    .where('articleId')
    .equals(input.article.id)
    .toArray()
  const replacedAssets = existing.filter((item) => !item.deletedAt && item.kind === input.kind && item.paragraphId === input.paragraphId)
  await Promise.all(replacedAssets.map(deleteStoredAudioFile))

  await db.transaction('rw', db.audioAssets, async () => {
    await Promise.all(replacedAssets.map((item) => db.audioAssets.update(item.id, { deletedAt: timestamp, updatedAt: timestamp })))
    await db.audioAssets.add(asset)
  })

  return asset
}

export async function updateAudioNote(audioId: string, note: string) {
  await db.audioAssets.update(audioId, {
    note: note.trim(),
    updatedAt: nowIso(),
  })
}

export async function deleteAudioAsset(audioId: string) {
  const timestamp = nowIso()
  const asset = await db.audioAssets.get(audioId)
  if (!asset) return

  await deleteStoredAudioFile(asset)

  await db.audioAssets.update(audioId, {
    deletedAt: timestamp,
    updatedAt: timestamp,
  })
}

export async function deleteAudioAssetsForArticle(articleId: string, timestamp = nowIso()) {
  const assets = await db.audioAssets.where('articleId').equals(articleId).toArray()
  const activeAssets = assets.filter((asset) => !asset.deletedAt)
  await Promise.all(activeAssets.map(deleteStoredAudioFile))
  await Promise.all(activeAssets.map((asset) => db.audioAssets.update(asset.id, { deletedAt: timestamp, updatedAt: timestamp })))
}

export async function deleteAudioAssetsForParagraph(paragraphId: string, timestamp = nowIso()) {
  const assets = await db.audioAssets.where('paragraphId').equals(paragraphId).toArray()
  const activeAssets = assets.filter((asset) => !asset.deletedAt)
  await Promise.all(activeAssets.map(deleteStoredAudioFile))
  await Promise.all(activeAssets.map((asset) => db.audioAssets.update(asset.id, { deletedAt: timestamp, updatedAt: timestamp })))
}
