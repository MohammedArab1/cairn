import type { IntakeResult, PlanRequest, PlanResult } from '../../shared/learning'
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
