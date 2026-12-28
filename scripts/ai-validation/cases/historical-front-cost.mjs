import {choices} from './front-pressure.mjs';
import {exercise as edited} from './ruler-traits.mjs';

// Check the old pruning and opportunity-cost controls alongside the new
// checks for edits and personnel continuity in historical campaigns.
export async function exercise({source,save}){
 return {...await choices({source}),...await edited({source,save})};
}
