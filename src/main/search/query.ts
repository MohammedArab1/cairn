import { distinctiveTerms, toKeywords, tokenize } from './text'
import type { SearchAction, SearchContext, SearchRequest } from './types'

interface RequestOptions {
  anchor?: string
  mustMatchTerms?: string[]
  alternates?: string[]
  minSources?: number
  relevanceContext?: string
}

function request(
  action: SearchAction,
  query: string,
  keywords: string,
  options: RequestOptions = {}
): SearchRequest | null {
  const cleanQuery = query.replace(/\s+/g, ' ').trim()
  if (cleanQuery.length < 2) return null

  const cleanAnchor = (options.anchor ?? cleanQuery).replace(/\s+/g, ' ').trim()
  const alternates = [
    ...new Set(
      (options.alternates ?? [])
        .map((alternate) => alternate.replace(/\s+/g, ' ').trim())
        .filter((alternate) => alternate.length >= 2 && alternate !== cleanQuery)
    )
  ]

  return {
    action,
    query: cleanQuery,
    keywords: toKeywords(keywords) || toKeywords(cleanQuery),
    anchor: cleanAnchor,
    mustMatchTerms: options.mustMatchTerms ?? [],
    alternates,
    minSources: options.minSources ?? 1,
    relevanceContext: options.relevanceContext,
    maxPerSource: 2,
    maxSources: 6
  }
}

export function buildSearchRequest(
  action: SearchAction,
  context: SearchContext
): SearchRequest | null {
  const goal = context.goal?.trim() ?? ''
  const area = context.area?.trim() ?? ''
  const step = context.step?.trim() ?? ''
  const question = context.question?.trim() ?? ''
  const topic = context.topic?.trim() ?? ''
  const discussion = context.discussion?.trim() ?? ''
  const relevanceContext = [
    goal ? `Goal: ${goal}` : '',
    topic ? `Topic: ${topic}` : '',
    area ? `Area: ${area}` : '',
    step ? `Step: ${step}` : '',
    question ? `Question: ${question}` : '',
    discussion ? `Discussion: ${discussion}` : ''
  ]
    .filter(Boolean)
    .join('\n')

  switch (action) {
    case 'goal-intake': {
      return request(action, goal, `${goal} skills competencies what to learn`, {
        anchor: goal,
        mustMatchTerms: distinctiveTerms(goal),
        relevanceContext
      })
    }
    case 'goal-map': {
      return request(
        action,
        `${goal} competency framework`,
        `${goal} skills competencies curriculum`,
        { anchor: goal, mustMatchTerms: distinctiveTerms(goal), relevanceContext }
      )
    }
    case 'goal-plan': {
      const terms = distinctiveTerms(`${goal} ${area}`)
      return request(
        action,
        `${area} ${goal} learning path`,
        `${area} ${goal} learning path tutorial documentation`,
        { anchor: area || goal, mustMatchTerms: terms, relevanceContext }
      )
    }
    case 'teach': {
      const primary = question || topic || [area, step].filter(Boolean).join(' ')
      if (!primary) return null

      const contextTerms = distinctiveTerms(
        [goal, topic, area, step, discussion, question].filter(Boolean).join(' ')
      )
      const primaryTerms = new Set(tokenize(primary, 40))
      const extraTerms = contextTerms
        .filter((term) => !primaryTerms.has(term))
        .slice(0, 4)
      const alternate = extraTerms.length > 0 ? [primary, ...extraTerms].join(' ') : ''

      return request(
        action,
        primary,
        [goal, topic, area, step, discussion, question, 'explained documentation']
          .filter(Boolean)
          .join(' '),
        {
          anchor: question || topic || area || step,
          mustMatchTerms: contextTerms,
          alternates: alternate ? [alternate] : [],
          minSources: 2,
          relevanceContext
        }
      )
    }
    case 'quick': {
      return request(action, question, question, {
        mustMatchTerms: distinctiveTerms(question),
        relevanceContext
      })
    }
    case 'quick-capture': {
      return request(action, question, question, {
        mustMatchTerms: distinctiveTerms(question),
        relevanceContext
      })
    }
    case 'writeback': {
      return request(
        action,
        `${topic} ${step} next topics`,
        `${topic} ${step} next topics`,
        {
          anchor: topic || step,
          mustMatchTerms: distinctiveTerms(`${topic} ${step}`),
          relevanceContext
        }
      )
    }
    case 'diagnose': {
      const focus = area || topic
      return request(
        action,
        `${focus} scenario interview question`,
        `${focus} scenario interview question`,
        { anchor: focus, mustMatchTerms: distinctiveTerms(focus), relevanceContext }
      )
    }
    default:
      return null
  }
}
