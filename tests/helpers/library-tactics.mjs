import './library-statuses.mjs';
import '../../engine.mjs';
// Explicit non-shipping input for isolated effect tests. Import before the
// other fixtures in an isolated test file. Gameplay and roster tests use the
// shipped data, never this fixture. No effects or saved outcomes are mocked.
import {TACTIC_IDS,OFFICER_ASSIGNMENTS,FIXED_ACTIONS,TROOP_TACTIC_REPERTOIRES,TROOP_TACTIC_POOLS,INTELLECT_TACTIC_POOLS,SUPPORT_TACTIC_POOLS} from '../../data/design/assignments.mjs';
import {TACTIC_DESIGNS} from '../../data/design/tactics.mjs';

// One source per power channel and form, for interrupt, geometry, cost,
// target, timing and save validation of actions outside the playable set.
const signatures={
  "jia":"undermine",
  "person-99":"unique-person-99",
  "person-186":"unique-person-186",
  "person-226":"unique-person-226",
  "person-246":"unique-person-246",
  "person-290":"unique-person-290",
  "cao":"unique-cao",
  "person-371":"unique-person-371",
  "person-396":"unique-person-396",
  "person-433":"unique-person-433",
  "liao":"terror",
  "person-516":"unique-person-516",
  "person-558":"unique-person-558",
  "person-603":"unique-person-603",
  "person-636":"unique-person-636",
  "person-661":"unique-person-661"
};
const pools={
  "spear":{"small":["phalanx","ward","cleanse"],"large":["thrust","doubt","relief"]},
  "halberd":{"small":["bulwark","curse","purify"],"large":["cleave","smoke","fortify"]},
  "cavalry":{"small":["gallop","harass","relay"],"large":["rush","lure","regroup"]},
  "archer":{"small":["fire","poisonShot","rally"],"large":["scatter","wildfire","regrowth"]},
  "qingzhou":{"small":["phalanx","ward","bandage"],"large":["qingzhou-fight","doubt","relief"]},
  "baier":{"small":["phalanx","taunt","bodyguard"],"large":["riposte","doubt","baier-guard"]},
  "rattan":{"small":["bulwark","antiMagic","purify"],"large":["rattan-wall","doubt","fortify"]},
  "greatHalberd":{"small":["pierce","bind","bodyguard"],"large":["halberd-shift","smoke","fortify"]},
  "tigerCavalry":{"small":["gallop","disarm","relay"],"large":["tiger-charge","lure","regroup"]},
  "whiteHorse":{"small":["suppress","scout","relay"],"large":["horse-volley","smoke","regroup"]},
  "crossbow":{"small":["pierce","seal","screen"],"large":["repeat","plague","stockpile"]},
  "longbow":{"small":["suppress","extendRange","rally"],"large":["longbow-shot","plague","stockpile"]},
  "ram":{"small":["bulwark","blight","bodyguard"],"large":["ram"]},
  "siege":{"small":["emplace","tremor","screen"],"large":["bombard"]},
  "tower":{"small":["emplace","cutRange","screen"],"large":["siegeVolley"]},
  "ship":{"small":["anchor","mirage","quench"],"large":["broadside","undertow","refit"]},
  "heavyRam":{"small":["bulwark","breakFormation","purify"],"large":["ram"]},
  "mengchong":{"small":["anchor","bind","boarding"],"large":["navalRam","undertow","refit"]},
  "louShip":{"small":["anchor","mirage","boarding"],"large":["broadside","undertow","refit"]},
  "fightingShip":{"small":["anchor","chain","boarding"],"large":["broadside","undertow","refit"]}
};
for(const [id,key] of Object.entries(signatures))OFFICER_ASSIGNMENTS[id].specialTactic=key;
TACTIC_IDS.splice(0,TACTIC_IDS.length,...Object.values(signatures));
for(const [type,entry] of Object.entries(pools)){
 TROOP_TACTIC_REPERTOIRES[type]=entry;
 const {small,large}=entry;
 for(const [i,category] of ['force','intellect','politics'].entries()){
  const matches=id=>TACTIC_DESIGNS[id].category===category;
  const low=small.filter(matches),high=large.length===1?large:large.filter(matches);
  FIXED_ACTIONS[type][category]={low,high};
  [TROOP_TACTIC_POOLS,INTELLECT_TACTIC_POOLS,SUPPORT_TACTIC_POOLS][i][type]=[...small,...large].filter(matches);
 }
 for(const id of [...small,...large])if(!TACTIC_IDS.includes(id))TACTIC_IDS.push(id);
}

import {TROOP_TACTICS,INTELLECT_TACTICS,SUPPORT_TACTICS,SPECIAL_TACTICS} from '../../tactics.mjs';
Object.assign(SPECIAL_TACTICS,signatures);
Object.assign(TROOP_TACTICS,TROOP_TACTIC_POOLS);
Object.assign(INTELLECT_TACTICS,INTELLECT_TACTIC_POOLS);
Object.assign(SUPPORT_TACTICS,SUPPORT_TACTIC_POOLS);
