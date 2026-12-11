const STOPWORDS = new Set([
  'a',
  'about',
  'above',
  'after',
  'again',
  'against',
  'all',
  'also',
  'an',
  'and',
  'any',
  'are',
  'as',
  'at',
  'be',
  'because',
  'before',
  'below',
  'between',
  'both',
  'but',
  'by',
  'can',
  'did',
  'do',
  'does',
  'each',
  'even',
  'few',
  'for',
  'from',
  'further',
  'had',
  'has',
  'have',
  'here',
  'how',
  'i',
  'in',
  'into',
  'is',
  'it',
  'its',
  'just',
  'me',
  'more',
  'most',
  'my',
  'no',
  'not',
  'now',
  'of',
  'off',
  'on',
  'once',
  'only',
  'or',
  'other',
  'out',
  'over',
  'own',
  'same',
  'should',
  'so',
  'some',
  'such',
  'than',
  'that',
  'the',
  'their',
  'them',
  'then',
  'there',
  'these',
  'they',
  'this',
  'through',
  'to',
  'under',
  'until',
  'up',
  'very',
  'want',
  'was',
  'were',
  'what',
  'when',
  'where',
  'which',
  'while',
  'who',
  'why',
  'will',
  'with',
  'would',
  'you',
  'your'
])

export function stripHtml(input: string): string {
  return input
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

export function truncate(text: string, max = 280): string {
  const clean = text.trim()
  if (clean.length <= max) return clean
  return `${clean.slice(0, Math.max(0, max - 1)).trimEnd()}…`
}

export function toKeywords(input: string, limit = 12): string {
  const words = input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[‘’`]/g, "'")
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9+#.\-\s]/g, ' ')
    .split(/\s+/)
    .map((word) => word.trim())
    .filter((word) => word.length > 1 && !STOPWORDS.has(word))

  return [...new Set(words)].slice(0, limit).join(' ')
}

const GENERIC_TERMS = new Set([
  'academic',
  'analysis',
  'analyze',
  'answer',
  'answers',
  'approach',
  'approaches',
  'argue',
  'argues',
  'argument',
  'article',
  'articles',
  'ask',
  'asks',
  'background',
  'basic',
  'case',
  'cases',
  'chapter',
  'concept',
  'concepts',
  'context',
  'critical',
  'discuss',
  'discussion',
  'example',
  'examples',
  'explain',
  'explained',
  'friend',
  'friends',
  'general',
  'guide',
  'hold',
  'holds',
  'idea',
  'ideas',
  'important',
  'introduction',
  'key',
  'lesson',
  'locate',
  'main',
  'mean',
  'meaning',
  'means',
  'method',
  'methods',
  'modern',
  'overview',
  'paper',
  'papers',
  'practice',
  'problem',
  'question',
  'questions',
  'read',
  'reads',
  'research',
  'say',
  'says',
  'scholar',
  'scholars',
  'scholarship',
  'sentence',
  'sentences',
  'show',
  'shows',
  'step',
  'stop',
  'stops',
  'study',
  'studies',
  'supposed',
  'tell',
  'tells',
  'topic',
  'understand',
  'understanding',
  'work',
  'works'
])

export function tokenize(input: string, limit = 12): string[] {
  return toKeywords(input, limit)
    .split(' ')
    .filter((word) => word.length > 1)
}

export function distinctiveTerms(input: string, limit = 8): string[] {
  return tokenize(input, 40)
    .filter((word) => word.length > 2 && !GENERIC_TERMS.has(word))
    .slice(0, limit)
}

export function overlapCount(text: string, tokens: string[]): number {
  const haystack = text.toLowerCase()
  let matches = 0
  for (const token of tokens) {
    if (haystack.includes(token)) matches += 1
  }
  return matches
}

export function overlapScore(text: string, tokens: string[]): number {
  if (tokens.length === 0) return 0
  return overlapCount(text, tokens) / tokens.length
}

export function normalizeUrl(url: string): string {
  try {
    const parsed = new URL(url)
    parsed.hash = ''
    for (const key of [...parsed.searchParams.keys()]) {
      if (key.startsWith('utm_') || key === 'ref') parsed.searchParams.delete(key)
    }
    return `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}${parsed.search}`.toLowerCase()
  } catch {
    return url.trim().toLowerCase().replace(/\/+$/, '')
  }
}

export function normalizeQuery(input: string): string {
  return input.trim().toLowerCase().replace(/\s+/g, ' ')
}
