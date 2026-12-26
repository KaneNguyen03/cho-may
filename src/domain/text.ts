export const closeEnough = 0.5
export const longestQuery = 60

export function tidyQuery(typed: string) {
  return Array.from(typed.replace(/\s+/g, ' ').trim()).slice(0, longestQuery).join('').trim()
}

export function foldQuery(typed: string) {
  return fold(tidyQuery(typed))
}

export function fold(text: string) {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replaceAll('đ', 'd')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

const wordsOf = (folded: string) => folded.split(' ').filter(Boolean)

function trigramsOf(word: string) {
  const padded = `  ${word} `
  const trigrams = []
  for (let at = 0; at + 3 <= padded.length; at++) trigrams.push(padded.slice(at, at + 3))
  return trigrams
}

/**
 * The number pg_trgm's strict_word_similarity(query, text) gives for two folded texts, found the way
 * pg_trgm finds it: https://www.postgresql.org/docs/18/pgtrgm.html
 */
export function wordSimilarity(query: string, text: string) {
  const wanted = new Set(wordsOf(query).flatMap(trigramsOf))
  if (wanted.size === 0) return 0
  const sequence: string[] = []
  const starts = new Set<number>()
  const ends = new Set<number>()
  for (const word of wordsOf(text)) {
    starts.add(sequence.length)
    sequence.push(...trigramsOf(word))
    ends.add(sequence.length - 1)
  }
  const share = (common: number, size: number) => common / (wanted.size + size - common)
  const lastAt = new Map<string, number>()
  let [lower, common, size, best] = [0, 0, 0, 0]
  sequence.forEach((trigram, upper) => {
    if (!lastAt.has(trigram)) {
      size++
      if (wanted.has(trigram)) common++
    }
    lastAt.set(trigram, upper)
    if (!ends.has(upper)) return
    const from = lower
    let current = share(common, size)
    let [commonLeft, sizeLeft] = [common, size]
    for (let at = from; at <= upper; at++) {
      if (starts.has(at) && share(commonLeft, sizeLeft) > current) {
        current = share(commonLeft, sizeLeft)
        ;[lower, common, size] = [at, commonLeft, sizeLeft]
      }
      if (lastAt.get(sequence[at]) === at) {
        sizeLeft--
        if (wanted.has(sequence[at])) commonLeft--
      }
    }
    best = Math.max(best, current)
    for (let at = from; at < lower; at++) if (lastAt.get(sequence[at]) === at) lastAt.delete(sequence[at])
  })
  return best
}
