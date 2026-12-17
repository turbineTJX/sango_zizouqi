import './library-statuses.mjs';
import '../../engine.mjs';
// Explicit non-shipping input for isolated effect tests. Import before the
// other fixtures in an isolated test file. Gameplay and roster tests use the
// shipped data, never this fixture. No effects or saved outcomes are mocked.
import {STRATAGEM_IDS,OFFICER_ASSIGNMENTS} from '../../data/design/assignments.mjs';
import {STRATAGEM_DESIGNS} from '../../data/design/stratagems.mjs';
const providers={
  "fortify":["shao","person-368","person-637","person-567","person-180","person-289","person-424","person-456","person-556"],
  "heal":["person-668","person-255","person-263","person-443","person-35"],
  "cleanse":["person-290","person-294","person-462","person-502","person-20","person-152","person-670"],
  "invincible":["person-636","person-578","person-304","person-436","person-569"],
  "ambush":["person-61","person-557","person-447","person-54","person-146","person-553","person-110","person-239","person-475"],
  "disrupt":["person-558","tian","person-642","person-55"],
  "ward":["person-226","person-601","ju","person-520","person-167","person-478"],
  "cao-wuchao":["cao","person-420"],
  "zhou-redcliffs":["person-246","person-603","person-190","person-605"],
  "zhuge-eight":["person-290","person-281"],
  "reinforce":["jia","person-371","person-482","person-441","person-147"],
  "refresh":["yu","person-529","person-22","person-411","person-107","person-438"],
  "storm":["person-404"],
  "swift":["person-366","person-137","person-102","person-181","person-518"],
  "blockade":["person-264","person-662"],
  "all-out":["person-170","person-489","person-126"],
  "hold-relief":["person-68","person-69","person-247","person-155","person-547"],
  "focused-plan":["person-228","person-269","person-283"],
  "seize-opening":["person-93","person-295","person-455"],
  "morale-bulwark":["jin","person-610","person-659"],
  "selfless-guard":["person-337","person-487","person-163"]
};
STRATAGEM_IDS.splice(0,STRATAGEM_IDS.length,...Object.keys(providers));
for(const d of Object.values(OFFICER_ASSIGNMENTS))d.stratagems=[];
for(const [key,ids] of Object.entries(providers)){
 STRATAGEM_DESIGNS[key].roster=ids;
 for(const id of ids)OFFICER_ASSIGNMENTS[id].stratagems.push(key);
}

import {STRATAGEMS} from '../../stratagems.mjs';
for(const key of Object.keys(STRATAGEMS))if(!providers[key])delete STRATAGEMS[key];
for(const key of Object.keys(providers))STRATAGEMS[key]=structuredClone(STRATAGEM_DESIGNS[key]);
