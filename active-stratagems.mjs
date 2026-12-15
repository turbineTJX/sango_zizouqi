import {STRATAGEM_DESIGNS} from './data/design/stratagems.mjs';
import {STRATAGEM_IDS} from './data/design/assignments.mjs';

// The same command list is used by the campaign, custom battles and previews.
export const STRATAGEM_POOL=Object.freeze([...STRATAGEM_IDS]);
export const STRATAGEMS=Object.fromEntries(STRATAGEM_POOL.map(id=>[id,structuredClone(STRATAGEM_DESIGNS[id])]));
