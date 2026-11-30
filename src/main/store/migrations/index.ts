import { migration001 } from './001-init'
import { migration002 } from './002-topic-brief'
import type { Migration } from '../migrate'

export const migrations: Migration[] = [migration001, migration002]
