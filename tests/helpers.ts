import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import type { Db } from '../src/main/store/sqlite'
import { openDatabaseAt } from '../src/main/store/sqlite'
import { addEvidence, addNodes } from '../src/main/store/nodes'
import { updateProfile } from '../src/main/store/profile'
import { createSteps, createTopic } from '../src/main/store/topics'

export const NOW = new Date('2026-11-30T12:00:00.000Z')

export function testDb(): Db {
  return openDatabaseAt(':memory:')
}

export function tempDir(prefix = 'cairn-test-'): string {
  return mkdtempSync(join(tmpdir(), prefix))
}

export function seedDemo(db: Db): void {
  updateProfile(db, {
    name: 'Test learner',
    preferences: { explanationStyle: 'examples-first', correctionTone: 'direct' },
    goals: [{ id: 'g1', text: 'Build a small CLI tool', status: 'active' }],
    background: [{ id: 'b1', text: 'Knows JavaScript', source: 'self' }]
  })

  createTopic(db, {
    slug: 'python',
    title: 'Python basics',
    goal: 'Read and write small scripts',
    destination: 'working understanding',
    depth: 'working',
    sessionMinutes: 30,
    createdAt: NOW.toISOString()
  })

  addNodes(db, [
    {
      id: 'python.loops',
      label: 'Can write a for loop',
      topicSlug: 'python',
      createdAt: NOW.toISOString()
    },
    {
      id: 'python.functions',
      label: 'Can define and call a function',
      topicSlug: 'python',
      createdAt: NOW.toISOString()
    },
    {
      id: 'python.comprehension',
      label: 'Can write a list comprehension',
      topicSlug: 'python',
      prereqs: ['python.loops', 'python.functions'],
      createdAt: NOW.toISOString()
    }
  ])

  createSteps(db, [
    { id: 's1', topicSlug: 'python', position: 0, title: 'Loops', capabilityId: 'python.loops' },
    {
      id: 's2',
      topicSlug: 'python',
      position: 1,
      title: 'Functions',
      capabilityId: 'python.functions'
    },
    {
      id: 's3',
      topicSlug: 'python',
      position: 2,
      title: 'Comprehensions',
      capabilityId: 'python.comprehension'
    }
  ])

  addEvidence(db, {
    nodeId: 'python.loops',
    kind: 'lesson',
    result: 'pass',
    createdAt: NOW.toISOString()
  })
  addEvidence(db, {
    nodeId: 'python.functions',
    kind: 'lesson',
    result: 'pass',
    createdAt: NOW.toISOString()
  })
}
