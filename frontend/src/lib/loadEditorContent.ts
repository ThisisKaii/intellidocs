import type { Editor, JSONContent } from '@tiptap/core'

/**
 * Transaction meta on the transaction that puts a saved document into the editor. Plugins that tidy
 * the document as it is edited (caption numbering) leave a load alone: opening a document must not
 * rewrite it, and their settings for this document (its caption style) may not have arrived yet.
 */
export const DOCUMENT_LOAD_META = 'documentLoad'

/**
 * Put a document into the editor as a load, not an edit. Kept out of the undo history: recorded there,
 * undoing past the first edit steps back to the blank editor, and autosave then stores the empty
 * document over the real one.
 *
 * The editor's saved JSON is loaded in preference to the HTML: it holds every node and attribute
 * exactly, where parsing the HTML back can drift (a table cell's padding once came back as a
 * shorthand the editor dropped). JSON the current schema rejects, such as JSON saved before a node
 * changed shape, is skipped for the HTML, so a document always opens. Returns which form loaded.
 */
export function loadEditorContent(editor: Editor, html: string, json?: JSONContent | null): 'json' | 'html' {
  let content: string | JSONContent = html
  if (json) {
    try {
      editor.schema.nodeFromJSON(json).check()
      content = json
    } catch (error) {
      console.warn('Saved editor JSON does not fit the editor schema; loading the HTML instead.', error)
    }
  }
  editor.chain().setMeta('addToHistory', false).setMeta(DOCUMENT_LOAD_META, true).setContent(content, { emitUpdate: false }).run()
  return content === html ? 'html' : 'json'
}
