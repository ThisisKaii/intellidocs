/**
 * A fixed colour for each person in a document's history, as Google Docs gives every editor
 * one: the same person always gets the same colour, in the list and in the highlighted changes.
 */
const AUTHOR_COLORS = [
  '#1a73e8', // blue
  '#d93025', // red
  '#188038', // green
  '#9334e6', // purple
  '#e37400', // orange
  '#12a4af', // teal
  '#c5221f', // dark red
  '#b06000', // brown
  '#e52592', // pink
] as const

/** The colour of a person, from their user id. */
export function authorColor(userId: string): string {
  let hash = 0
  for (let i = 0; i < userId.length; i += 1) hash = (hash * 31 + userId.charCodeAt(i)) >>> 0
  return AUTHOR_COLORS[hash % AUTHOR_COLORS.length]
}

/** True for a colour this module hands out; anything else is never written into markup. */
export function isAuthorColor(value: string): boolean {
  return (AUTHOR_COLORS as readonly string[]).includes(value)
}
