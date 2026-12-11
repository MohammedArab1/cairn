import { migration001 } from './001-init'
import { migration002 } from './002-topic-brief'
import { migration003 } from './003-metric-rating-note'
import { migration004 } from './004-goals'
import { migration005 } from './005-mastery'
import { migration006 } from './006-goal-area-position'
import { migration007 } from './007-search-sources'
import type { Migration } from '../migrate'

export const migrations: Migration[] = [
  migration001,
  migration002,
  migration003,
  migration004,
  migration005,
  migration006,
  migration007
]
