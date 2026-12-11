import type {
  GoalArea,
  GoalIntakeRequest,
  GoalIntakeResult,
  GoalMapRequest,
  GoalMapResult,
  IntakeResult,
  PlanRequest,
  PlanResult,
  ProfileProposal
} from '../../shared/learning'
import { slugify } from '../../shared/slug'

export function mockIntake(topic: string): IntakeResult {
  const title = topic.trim().slice(0, 100) || 'A new topic'

  return {
    topicTitle: title,
    destinationOptions: [
      {
        id: 'd1',
        label: 'Follow a discussion without getting lost',
        impliedDepth: 'overview'
      },
      {
        id: 'd2',
        label: 'Explain the main positions and their evidence',
        impliedDepth: 'working'
      },
      {
        id: 'd3',
        label: 'Read the primary sources critically',
        impliedDepth: 'deep'
      }
    ],
    questions: [
      {
        id: 'q1',
        text: 'Why does this matter to you?',
        options: ['It comes up socially', 'Study or work', 'Personal interest']
      },
      {
        id: 'q2',
        text: 'How much time do you have?',
        options: ['About 15 minutes', 'About an hour', 'Several sessions']
      },
      {
        id: 'q3',
        text: 'How much do you already know?',
        options: ['Almost nothing', 'Heard the basics', 'Read about it']
      }
    ],
    assumptions: `Assuming a conversational overview of “${title}” and about 30 minutes.`
  }
}

export function mockPlan(input: PlanRequest): PlanResult {
  const base = slugify(input.intake.topicTitle) || 'topic'
  const ids = {
    foundations: `${base}.foundations`,
    terms: `${base}.key-terms`,
    positions: `${base}.main-positions`,
    evidence: `${base}.evidence`,
    explain: `${base}.explain`
  }

  return {
    steps: [
      {
        title: 'The shape of the question',
        capability: {
          id: ids.foundations,
          label: 'Can state the central question in your own words',
          prereqs: [],
          related: []
        },
        test: {
          kind: 'free-response',
          prompt:
            'In three sentences, say what this topic is really asking and why people disagree about it.',
          rubric: [
            'States the central question without jargon',
            'Names the source of the disagreement',
            'Does not add unsupported detail'
          ]
        }
      },
      {
        title: 'The vocabulary',
        capability: {
          id: ids.terms,
          label: 'Can define the terms the discussion depends on',
          prereqs: [ids.foundations],
          related: []
        },
        test: {
          kind: 'free-response',
          prompt: 'Define the three or four terms that the discussion cannot proceed without.',
          rubric: ['Each definition is accurate', 'No term is confused with a near neighbour']
        }
      },
      {
        title: 'The main positions',
        capability: {
          id: ids.positions,
          label: 'Can explain the main positions and who holds them',
          prereqs: [ids.terms],
          related: []
        },
        test: {
          kind: 'free-response',
          prompt: 'Name each main position, give one reason for it, and say who tends to hold it.',
          rubric: [
            'At least two positions distinguished',
            'A reason given for each',
            'No position strawmanned'
          ]
        }
      },
      {
        title: 'Evidence and its limits',
        capability: {
          id: ids.evidence,
          label: 'Can say what each position rests on and where it is weak',
          prereqs: [ids.positions],
          related: []
        },
        test: {
          kind: 'free-response',
          prompt: 'For each position, name its strongest evidence and its weakest point.',
          rubric: [
            'Evidence described accurately',
            'At least one real weakness per position',
            'Distinguishes evidence from interpretation'
          ]
        }
      },
      {
        title: 'Explain it to someone else',
        capability: {
          id: ids.explain,
          label: 'Can explain the topic without notes and answer a follow-up',
          prereqs: [ids.evidence],
          related: []
        },
        test: {
          kind: 'free-response',
          prompt:
            'Explain the topic in about 150 words without notes. Then answer one follow-up question.',
          rubric: [
            'Explanation is coherent without notes',
            'Follow-up answered directly',
            'No major position omitted'
          ]
        }
      }
    ]
  }
}

export function mockProfileProposal(): ProfileProposal {
  return {
    summary:
      'A software engineer who works mostly in TypeScript and wants to get better at systems design.',
    background: [
      'Software engineer',
      'Works with TypeScript and React',
      'Has built and shipped web applications'
    ],
    goals: ['Get better at systems design', 'Understand the trade-offs between services'],
    areas: [
      {
        title: 'TypeScript',
        capabilities: [
          {
            label: 'Can explain how TypeScript narrows a union type',
            claim: 'pass',
            evidence: 'Said they use TypeScript every day',
            prereqs: []
          },
          {
            label: 'Can configure strict compiler settings',
            claim: 'partial',
            evidence: 'Mentioned they still copy most tsconfig settings',
            prereqs: ['Can explain how TypeScript narrows a union type']
          },
          {
            label: 'Can explain variance in generic types',
            claim: 'fail',
            evidence: 'Said generics still confuse them',
            prereqs: []
          }
        ]
      },
      {
        title: 'Systems design',
        capabilities: [
          {
            label: 'Can explain the trade-offs of a queue between services',
            claim: 'pass',
            evidence: 'Works on service-to-service architecture',
            prereqs: []
          },
          {
            label: 'Can design a schema for a multi-tenant application',
            claim: 'partial',
            evidence: 'Has not owned the tenancy decisions',
            prereqs: []
          }
        ]
      }
    ]
  }
}

function area(
  id: string,
  title: string,
  why: string,
  targetLevel: 'aware' | 'working' | 'deep',
  currentLevel: 'none' | 'aware' | 'working' | 'deep',
  priority: 'low' | 'medium' | 'high'
): {
  id: string
  title: string
  why: string
  targetLevel: 'aware' | 'working' | 'deep'
  currentLevel: 'none' | 'aware' | 'working' | 'deep'
  priority: 'low' | 'medium' | 'high'
} {
  return { id, title, why, targetLevel, currentLevel, priority }
}

export function mockGoalIntake(input: GoalIntakeRequest): GoalIntakeResult {
  const goal = input.goal.toLowerCase()

  if (goal.includes('crypto')) {
    return {
      goalTitle: 'Web cryptography, working knowledge',
      scope: 'focused',
      questions: [
        {
          id: 'q1',
          text: 'Which of these have you implemented or studied?',
          kind: 'multi',
          options: [
            'Password hashing',
            'Sessions or JWTs',
            'TLS configuration',
            'Symmetric encryption',
            'Asymmetric encryption',
            'Something else'
          ]
        },
        {
          id: 'q2',
          text: 'What do you want to be able to do?',
          kind: 'multi',
          options: [
            'Build a secure login',
            'Review a security design',
            'Understand an existing system',
            'Prepare for interviews',
            'Something else'
          ]
        },
        {
          id: 'q3',
          text: 'Where do you feel least confident?',
          kind: 'multi',
          options: [
            'Password storage',
            'Tokens and sessions',
            'Key management',
            'Common attacks',
            'Something else'
          ]
        },
        {
          id: 'q4',
          text: 'How much time can you give this each week?',
          kind: 'single',
          options: ['1–2 hours', '3–5 hours', '5–10 hours', '10+ hours']
        }
      ],
      assumptions:
        'Assuming working knowledge for web developers, not cryptographic theory. Correct the map if you want more depth.'
    }
  }

  if (goal.includes('web') || goal.includes('developer') || goal.includes('software')) {
    return {
      goalTitle: 'Senior web developer: architecture and judgment',
      scope: 'broad',
      questions: [
        {
          id: 'q1',
          text: 'Which of these have you built or worked on?',
          kind: 'multi',
          options: [
            'SPA',
            'Server-rendered app',
            'REST API',
            'GraphQL API',
            'Background jobs',
            'Real-time features'
          ]
        },
        {
          id: 'q2',
          text: 'What does “better” mean for you?',
          kind: 'multi',
          options: [
            'A promotion',
            'A new job',
            'Better decisions',
            'Lead a team',
            'A specific project',
            'Deeper understanding'
          ]
        },
        {
          id: 'q3',
          text: 'Where do you feel least confident?',
          kind: 'multi',
          options: [
            'Choosing a pattern',
            'Data modeling',
            'Scaling',
            'Testing',
            'Security',
            'Explaining trade-offs'
          ]
        },
        {
          id: 'q4',
          text: 'How much time can you give this each week?',
          kind: 'single',
          options: ['1–2 hours', '3–5 hours', '5–10 hours', '10+ hours']
        }
      ],
      assumptions:
        'Assuming you already have working knowledge of REST APIs, databases, and testing from 4.5 years of practice. I added technical leadership because senior roles require it, even though it is easy to overlook. Correct the map.'
    }
  }

  return {
    goalTitle: input.goal.slice(0, 120),
    scope: 'focused',
    questions: [
      {
        id: 'q1',
        text: 'What have you already done with this?',
        kind: 'multi',
        options: ['Nothing yet', 'Read about it', 'Used it once', 'Use it regularly', 'Something else']
      },
      {
        id: 'q2',
        text: 'What do you want to be able to do?',
        kind: 'multi',
        options: [
          'Understand the basics',
          'Use it in a project',
          'Explain it to someone else',
          'Make decisions with it',
          'Something else'
        ]
      },
      {
        id: 'q3',
        text: 'Where do you feel least confident?',
        kind: 'multi',
        options: ['The core ideas', 'Applying it', 'The trade-offs', 'Explaining it', 'Something else']
      },
      {
        id: 'q4',
        text: 'How much time can you give this each week?',
        kind: 'single',
        options: ['1–2 hours', '3–5 hours', '5–10 hours', '10+ hours']
      }
    ],
    assumptions:
      'Assuming a focused goal with working depth. Correct the levels or add areas that matter to you.'
  }
}

export function mockGoalMap(input: GoalMapRequest): GoalMapResult {
  const goal = input.goal.toLowerCase()
  const base = slugify(input.goal).slice(0, 40).replace(/[-.]+$/, '') || 'goal'

  if (goal.includes('crypto')) {
    return {
      goalTitle: 'Web cryptography, working knowledge',
      scope: 'focused',
      areas: [
        area(
          `${base}.hashing`,
          'Hashing and password storage',
          'Most real web security problems start with how passwords and secrets are stored.',
          'working',
          'none',
          'high'
        ),
        area(
          `${base}.encryption`,
          'Symmetric and asymmetric encryption',
          'You need to know what each one protects and when to use it.',
          'working',
          'none',
          'high'
        ),
        area(
          `${base}.tls`,
          'TLS and HTTPS',
          'This is the baseline for every production web app.',
          'aware',
          'aware',
          'medium'
        ),
        area(
          `${base}.sessions`,
          'Sessions, cookies, and JWTs',
          'This is where most authentication bugs live.',
          'working',
          'none',
          'high'
        ),
        area(
          `${base}.keys`,
          'Key management and secrets',
          'A correct algorithm with a leaked key is still broken.',
          'working',
          'none',
          'medium'
        ),
        area(
          `${base}.attacks`,
          'Common attacks and failure modes',
          'You need to recognize the attacks before you can defend against them.',
          'working',
          'none',
          'high'
        )
      ],
      assumptions:
        'Assuming a web developer who wants working knowledge, not cryptographic theory. Correct the map if you want more depth in any area.'
    }
  }

  if (goal.includes('web') || goal.includes('developer') || goal.includes('software')) {
    return {
      goalTitle: 'Senior web developer: architecture and judgment',
      scope: 'broad',
      areas: [
        area(
          `${base}.architecture`,
          'Architecture patterns and trade-offs',
          'A senior developer chooses a structure and can defend why it fits the problem.',
          'deep',
          'aware',
          'high'
        ),
        area(
          `${base}.systems`,
          'System design fundamentals',
          'Scale, reliability, consistency, and latency decide most architecture choices.',
          'deep',
          'working',
          'high'
        ),
        area(
          `${base}.data`,
          'Data modeling and persistence',
          'Bad data boundaries are expensive to undo later.',
          'working',
          'working',
          'medium'
        ),
        area(
          `${base}.api`,
          'API and integration design',
          'Contracts, versioning, idempotency, and errors are part of the architecture.',
          'working',
          'working',
          'medium'
        ),
        area(
          `${base}.testing`,
          'Testing and quality engineering',
          'Senior work is judged by what stays correct as the system changes.',
          'working',
          'aware',
          'high'
        ),
        area(
          `${base}.security`,
          'Security',
          'A design that is not safe is not finished.',
          'working',
          'none',
          'medium'
        ),
        area(
          `${base}.operations`,
          'Performance, deployment, and observability',
          'Architecture must survive production, not just the diagram.',
          'working',
          'aware',
          'medium'
        ),
        area(
          `${base}.leadership`,
          'Technical leadership and communication',
          'Senior roles require writing decisions down and bringing the team with you.',
          'working',
          'none',
          'high'
        )
      ],
      assumptions:
        'Assuming you already have working knowledge of REST APIs, databases, and testing from 4.5 years of practice. I added technical leadership because senior roles require it, even though it is easy to overlook. Correct the map.'
    }
  }

  return {
    goalTitle: input.goal.slice(0, 120),
    scope: 'focused',
    areas: [
      area(
        `${base}.foundations`,
        'Foundations',
        'The base ideas the goal depends on.',
        'working',
        'none',
        'high'
      ),
      area(
        `${base}.practice`,
        'Applied practice',
        'Being able to use the ideas in a real situation.',
        'working',
        'none',
        'high'
      ),
      area(
        `${base}.judgment`,
        'Trade-offs and judgment',
        'Knowing when to use what, and what it costs.',
        'working',
        'none',
        'medium'
      ),
      area(
        `${base}.communication`,
        'Explaining it to others',
        'Being able to defend the choice in plain language.',
        'aware',
        'none',
        'medium'
      )
    ],
    assumptions:
      'Assuming a focused goal with working depth. Correct the levels or add areas that matter to you.'
  }
}

export function mockGoalPlan(area: GoalArea): PlanResult {
  const prefix = area.id
  const areaSlug = slugify(area.title).replace(/[-.]+$/, '') || 'lesson'
  const base = `${prefix}.${areaSlug}`

  return {
    steps: [
      {
        title: 'Name the forces',
        capability: {
          id: `${base}.forces`,
          label: 'Can name the forces a design decision has to satisfy',
          prereqs: [],
          related: []
        },
        test: {
          kind: 'free-response',
          prompt:
            'Take a system you know. Name the three forces that matter most and say why each one matters.',
          rubric: [
            'Names three concrete forces',
            'Explains why each one matters',
            'Does not jump to a pattern before naming the forces'
          ]
        }
      },
      {
        title: 'Choose and justify',
        capability: {
          id: `${base}.choice`,
          label: 'Can choose the simplest design that fits the forces',
          prereqs: [`${base}.forces`],
          related: []
        },
        test: {
          kind: 'free-response',
          prompt:
            'Given a small team and a growing product, choose an architecture and name the main trade-off you accept.',
          rubric: [
            'Choice fits the named forces',
            'Names one real cost of the choice',
            'Does not claim there is no trade-off'
          ]
        }
      },
      {
        title: 'Name the failure modes',
        capability: {
          id: `${base}.failure`,
          label: 'Can predict how the design fails and what would make you change it',
          prereqs: [`${base}.choice`],
          related: []
        },
        test: {
          kind: 'free-response',
          prompt:
            'Name one failure mode of your design and one signal that would make you change the architecture.',
          rubric: [
            'Failure mode is specific',
            'Signal is observable',
            'Change is proportional to the signal'
          ]
        }
      }
    ]
  }
}
