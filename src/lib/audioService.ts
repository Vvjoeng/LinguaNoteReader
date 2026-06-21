import { Capacitor } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { createId, db, nowIso } from './db'
import type { AudioAsset } from './types'

const supportedAudioTypes = new Set(['audio/mpeg', 'audio/mp4', 'audio/wav', 'audio/ogg', 'audio/x-m4a'])
const supportedExtensions = ['.mp3', '.m4a', '.wav', '.ogg']

function hasSupportedExtension(fileName: string) {
  const lower = fileName.toLowerCase()
  return supportedExtensions.some((extension) => lower.endsWith(extension))
}

function safeFileName(fileName: string) {
  return fileName
    .split('')
    .map((char) => (char.charCodeAt(0) < 32 || '<>:"/\\|?*'.includes(char) ? '_' : char))
    .join('')
    .replace(/\s+/g, '_')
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
  if (!Capacitor.isNativePlatform() || !asset.storedFileName) return
  await Filesystem.deleteFile({
    path: `audio/${asset.storedFileName}`,
    directory: Directory.Data,
  }).catch(() => undefined)
}

export function validateAudioFile(file: File) {
  if (!supportedAudioTypes.has(file.type) && !hasSupportedExtension(file.name)) {
    throw new Error('Supported audio formats: mp3, m4a, wav, ogg.')
  }
}

export async function saveAudioAsset(input: {
  articleId: string
  paragraphId?: string
  kind: 'full_article' | 'paragraph'
  file: File
  note?: string
}) {
  validateAudioFile(input.file)
  const timestamp = nowIso()
  const id = createId('audio')
  const storedFileName = `${id}_${safeFileName(input.file.name)}`
  const dataUrl = await readFileAsDataUrl(input.file)
  let localUri = dataUrl

  if (Capacitor.isNativePlatform()) {
    const path = `audio/${storedFileName}`
    await Filesystem.writeFile({
      path,
      data: dataUrlToBase64(dataUrl),
      directory: Directory.Data,
      recursive: true,
    })
    const uri = await Filesystem.getUri({ path, directory: Directory.Data })
    localUri = uri.uri
  }

  const asset: AudioAsset = {
    id,
    articleId: input.articleId,
    paragraphId: input.paragraphId,
    kind: input.kind,
    originalFileName: input.file.name,
    storedFileName,
    localUri,
    mimeType: input.file.type || 'audio/mpeg',
    note: input.note?.trim(),
    createdAt: timestamp,
    updatedAt: timestamp,
  }

  const existing = await db.audioAssets
    .where('articleId')
    .equals(input.articleId)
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
