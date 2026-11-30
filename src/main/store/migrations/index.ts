import { migration001 } from './001-init'
import type { Migration } from '../migrate'

export const migrations: Migration[] = [migration001]
