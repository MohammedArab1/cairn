import type { Db } from './sqlite'
import { parseJson } from './json'
import type { Profile, ProfileBackground, ProfileGoal, ProfilePatch } from './types'

interface ProfileRow {
  name: string | null
  preferences: string
  goals: string
  background: string
  updated_at: string
}

export function getProfile(db: Db): Profile {
  const row = db.prepare('SELECT * FROM profile WHERE id = 1').get() as ProfileRow | undefined

  if (!row) {
    return {
      name: null,
      preferences: {},
      goals: [],
      background: [],
      updatedAt: new Date(0).toISOString()
    }
  }

  return {
    name: row.name,
    preferences: parseJson<Record<string, unknown>>(row.preferences, {}),
    goals: parseJson<ProfileGoal[]>(row.goals, []),
    background: parseJson<ProfileBackground[]>(row.background, []),
    updatedAt: row.updated_at
  }
}

export function updateProfile(db: Db, patch: ProfilePatch): Profile {
  const current = getProfile(db)
  const next: Profile = {
    name: patch.name !== undefined ? patch.name : current.name,
    preferences: patch.preferences ?? current.preferences,
    goals: patch.goals ?? current.goals,
    background: patch.background ?? current.background,
    updatedAt: new Date().toISOString()
  }

  db.prepare(
    `INSERT INTO profile (id, name, preferences, goals, background, updated_at)
     VALUES (1, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name,
       preferences = excluded.preferences,
       goals = excluded.goals,
       background = excluded.background,
       updated_at = excluded.updated_at`
  ).run(
    next.name,
    JSON.stringify(next.preferences),
    JSON.stringify(next.goals),
    JSON.stringify(next.background),
    next.updatedAt
  )

  return next
}
