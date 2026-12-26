export const DEFAULT_NAMING = '{title} ({year})'

const VIDEO = /\.(mkv|mp4|m4v|avi|mov|wmv|mpg|mpeg|ts|m2ts|webm|flv|ogv|iso|divx)$/i
export const isVideo = (file: string): boolean => VIDEO.test(file)
export const stripExtension = (file: string): string => file.replace(VIDEO, '')

/** Reduces a title to its letters and digits, so punctuation, accents and case never block a match. */
export function normaliseTitle(title: string): string {
  return title
    .replace(/&/g, 'and')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '')
}

export type NameParser = (fileName: string) => { title: string; year: number | null } | null

/**
 * Compiles a naming pattern such as "{title} ({year})". Extra text after the
 * pattern (quality, edition) is ignored. Returns null when {title} is missing.
 */
export function compileNaming(pattern: string): NameParser | null {
  const parts = pattern.trim().split(/(\{title\}|\{year\})/i)
  const count = (token: string): number => parts.filter((p) => p.toLowerCase() === token).length
  if (count('{title}') !== 1 || count('{year}') > 1) return null
  const hasYear = count('{year}') === 1
  const yearFirst = hasYear && pattern.toLowerCase().indexOf('{year}') < pattern.toLowerCase().indexOf('{title}')
  const body = parts
    .map((part) => {
      if (part.toLowerCase() === '{title}') return hasYear && !yearFirst ? '(?<title>.+?)' : '(?<title>.+)'
      if (part.toLowerCase() === '{year}') return '(?<year>(?:18|19|20)\\d{2})'
      return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')
    })
    .join('')
  const tail = hasYear && !yearFirst ? '(?:[^\\p{L}\\p{N}].*)?' : ''
  const regex = new RegExp(`^${body}${tail}$`, 'iu')
  return (fileName) => {
    const groups = regex.exec(stripExtension(fileName).trim())?.groups
    return groups ? { title: groups.title, year: groups.year ? Number(groups.year) : null } : null
  }
}
