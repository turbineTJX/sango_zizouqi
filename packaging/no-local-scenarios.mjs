// Synchronous empty providers for shared simulation/UI code in every release target.
export const SP11_OPENINGS=[],SP11_PEOPLE=[],SP11_EXCLUDED=[],LOCAL_SERIES='';
export const S11_KIN={},S11_OWNERS={},S11_TROOP_ROLES={},S11_TACTICS={};
export const s11Formations=()=>({rows:[],partners:{}});
export const s11Lineups=()=>[];
export const s11TreasureCatalog=base=>base;
export const s11Identity=()=>null,s11Template=()=>null;
export {TACTIC_DESIGNS as COMBAT_TACTICS} from '../data/design/tactics.mjs';
