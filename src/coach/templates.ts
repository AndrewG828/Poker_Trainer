/**
 * All reasons in order of claims: broken rules and close decisions, sizes, then
 * the reasons of each situation from price to blockers, and at the end the bare
 * result. The first one that applies is the one the player reads.
 */
import { BETTING } from './reasons/betting';
import { FACING } from './reasons/facing';
import { PLAIN } from './reasons/plain';
import { PREFLOP } from './reasons/preflop';
import { RULES } from './reasons/rules';
import { SIZES } from './reasons/sizes';
import type { Template } from './reasons/template';

export type { Template, Topic } from './reasons/template';

export const TEMPLATES: readonly Template[] = [...RULES, ...SIZES, ...PREFLOP, ...FACING, ...BETTING, ...PLAIN];
