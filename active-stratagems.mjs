import {STRATAGEM_DESIGNS} from './data/design/stratagems.mjs';
import {S11_COMMANDS} from './data/design/s11-commands.mjs';

// The live binding follows the officer snapshot, including temporary lobby
// previews and worker restores. Do not add SP11 orders to ordinary campaigns.
const standard=structuredClone(STRATAGEM_DESIGNS);
const sp11={...standard,...structuredClone(S11_COMMANDS)};
export let STRATAGEMS=standard;
export let STRATAGEM_POOL=Object.freeze(Object.keys(standard));
export function selectStratagems(edition){
 const next=edition===2?sp11:standard;
 if(STRATAGEMS===next)return;
 STRATAGEMS=next;
 STRATAGEM_POOL=Object.freeze(Object.keys(next));
}
