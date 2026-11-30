import { migration001 } from './001-init'
import { migration002 } from './002-topic-brief'
import { migration003 } from './003-metric-rating-note'
import type { Migration } from '../migrate'

export const migrations: Migration[] = [migration001, migration002, migration003]
