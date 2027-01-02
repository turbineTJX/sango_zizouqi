import {tacticCooldown} from './skill-time.mjs';
import {officerTemplate} from './officer-catalog.mjs';
import {describeTacticTempo} from './tactic-tempo.mjs';
import {tacticPowerProfile,tacticPowerDescription} from './tactic-power.mjs';
import {terrainTacticDescription} from './terrain-rules.mjs';

// Design table stores final combat parameters; no hidden second tuning pass.
import {COMBAT_TACTICS as TACTIC_DESIGNS} from './data/design/s11-signatures.mjs';
import {TROOP_TACTIC_POOLS,INTELLECT_TACTIC_POOLS,SUPPORT_TACTIC_POOLS,OFFICER_ASSIGNMENTS} from './data/design/assignments.mjs';
export const TACTICS_BOOK=structuredClone(TACTIC_DESIGNS);
for(const s of Object.values(TACTICS_BOOK)){s.cooldown=tacticCooldown(s);s.tempoDescription=describeTacticTempo(s);s.description=s.description.replace(/。$/,'')+'；'+s.tempoDescription;if(s.geometry)s.description+=`；锁定出手时的覆盖格，短暂蓄势后命中仍在格内的敌军，移出可躲避；自身被控、位移或撤离会中断，已耗次数及战意不返还`;}
for(const [id,s] of Object.entries(TACTICS_BOOK)){s.id=id;s.category ||= 'force';s.terrainDescription=terrainTacticDescription(s);s.power=tacticPowerProfile(s);s.powerDescription=tacticPowerDescription(s);}
export const TROOP_TACTICS=structuredClone(TROOP_TACTIC_POOLS);
export const INTELLECT_TACTICS=structuredClone(INTELLECT_TACTIC_POOLS);
export const SUPPORT_TACTICS=structuredClone(SUPPORT_TACTIC_POOLS);
export const SPECIAL_TACTICS=Object.fromEntries(Object.entries(OFFICER_ASSIGNMENTS).filter(([,a])=>a.specialTactic).map(([id,a])=>[id,a.specialTactic]));
export const specialTacticId=id=>SPECIAL_TACTICS[id]||officerTemplate(id)?.specialTactic;
