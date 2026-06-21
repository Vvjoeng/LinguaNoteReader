import { createId, db, nowIso } from './db'
import type { Annotation, AnnotationType, Note } from './types'

export type AnnotationDraft = {
  articleId: string
  paragraphId: string
  selectedText: string
  startOffset: number
  endOffset: number
  types: AnnotationType[]
  commentText?: string
  colorName?: string
  colorHex?: string
  underlineColorName?: string
  underlineColorHex?: string
  underlineStyle?: 'single' | 'wavy' | 'dotted'
  saveAsNote: boolean
  noteText?: string
  notebookIds: string[]
  noteTagIds?: string[]
}

export type AnnotationUpdate = {
  id: string
  colorName?: string
  colorHex?: string
  underlineStyle?: 'single' | 'wavy' | 'dotted'
  commentText?: string
}

function rangesOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number) {
  return aStart < bEnd && bStart < aEnd
}

export async function saveAnnotationDraft(draft: AnnotationDraft) {
  const timestamp = nowIso()
  const [existing, existingNotes] = await Promise.all([
    db.annotations
    .where('paragraphId')
    .equals(draft.paragraphId)
    .toArray(),
    db.notes.where('paragraphId').equals(draft.paragraphId).toArray(),
  ])
  const annotationsAtLocation = existing.filter((annotation) => !annotation.deletedAt && annotation.startOffset === draft.startOffset && annotation.endOffset === draft.endOffset)
  const existingNote = draft.saveAsNote ? existingNotes.find((note) =>
    !note.deletedAt && (
      (note.startOffset === draft.startOffset && note.endOffset === draft.endOffset) ||
      annotationsAtLocation.some((annotation) => annotation.id === note.annotationId) ||
      (!note.startOffset && !note.endOffset && note.selectedText === draft.selectedText)
    ),
  ) : undefined
  if (existingNote) return { existingNote }

  for (const type of draft.types) {
    const conflicts = existing.some(
      (annotation) =>
        !annotation.deletedAt &&
        annotation.type === type &&
        rangesOverlap(annotation.startOffset, annotation.endOffset, draft.startOffset, draft.endOffset),
    )
    if (conflicts) {
      throw new Error(`This ${type} overlaps an existing ${type} in the same paragraph.`)
    }
  }

  const annotations: Annotation[] = draft.types.map((type) => ({
    id: createId('annotation'),
    articleId: draft.articleId,
    paragraphId: draft.paragraphId,
    type,
    selectedText: draft.selectedText,
    startOffset: draft.startOffset,
    endOffset: draft.endOffset,
    colorName: type === 'highlight' ? draft.colorName || 'Quiet Gold' : type === 'underline' ? draft.underlineColorName || 'Sage' : undefined,
    colorHex: type === 'highlight' ? draft.colorHex || '#E8D79D' : type === 'underline' ? draft.underlineColorHex || '#6D7F5F' : undefined,
    underlineStyle: type === 'underline' ? draft.underlineStyle || 'single' : undefined,
    commentText: type === 'comment' ? draft.commentText?.trim() : undefined,
    createdAt: timestamp,
    updatedAt: timestamp,
  }))

  await db.transaction('rw', db.annotations, db.notes, db.noteNotebooks, async () => {
    if (annotations.length) {
      await db.annotations.bulkAdd(annotations)
    }

    if (draft.saveAsNote) {
      const note: Note = {
        id: createId('note'),
        articleId: draft.articleId,
        paragraphId: draft.paragraphId,
        annotationId: annotations[0]?.id,
        selectedText: draft.selectedText,
        startOffset: draft.startOffset,
        endOffset: draft.endOffset,
        userNote: draft.noteText?.trim() || draft.commentText?.trim(),
        tagIds: draft.noteTagIds || [],
        isFavorite: false,
        originalStatus: 'available',
        createdAt: timestamp,
        updatedAt: timestamp,
      }
      await db.notes.add(note)
      if (draft.notebookIds.length) {
        await db.noteNotebooks.bulkAdd(
          draft.notebookIds.map((notebookId) => ({
            id: createId('note_notebook'),
            noteId: note.id,
            notebookId,
            createdAt: timestamp,
          })),
        )
      }
    }
  })
  return {}
}

export async function updateAnnotation(update: AnnotationUpdate) {
  await db.annotations.update(update.id, {
    colorName: update.colorName,
    colorHex: update.colorHex,
    underlineStyle: update.underlineStyle,
    commentText: update.commentText?.trim(),
    updatedAt: nowIso(),
  })
}

export async function deleteAnnotation(annotationId: string) {
  const timestamp = nowIso()
  await db.transaction('rw', db.annotations, db.notes, db.noteNotebooks, async () => {
    await db.annotations.update(annotationId, {
      deletedAt: timestamp,
      updatedAt: timestamp,
    })
    const linkedNotes = await db.notes.where('annotationId').equals(annotationId).toArray()
    const activeLinkedNotes = linkedNotes.filter((note) => !note.deletedAt)
    await Promise.all(activeLinkedNotes.map((note) =>
      db.notes.update(note.id, {
        deletedAt: timestamp,
        updatedAt: timestamp,
      }),
    ))
    await Promise.all(activeLinkedNotes.map((note) => db.noteNotebooks.where('noteId').equals(note.id).delete()))
  })
}
