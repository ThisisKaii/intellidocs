/** Fired on window after a document save succeeds, so open panels (History) can refresh. */
export const DOCUMENT_SAVED_EVENT = 'intellidocs:document-saved'

export interface DocumentSavedDetail {
  documentId: string
}

export function announceDocumentSaved(documentId: string): void {
  window.dispatchEvent(new CustomEvent<DocumentSavedDetail>(DOCUMENT_SAVED_EVENT, { detail: { documentId } }))
}
