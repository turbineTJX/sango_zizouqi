import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {STRATEGY_PROFILES} from './data/design/officer-strategy.mjs';

// Source disposition and righteousness supply defaults only. A manual
// profile is complete, so editing one axis cannot move the other two.
export function strategyTraits(u){
 if(u?.strategyTraits)return {...u.strategyTraits};
 const profile=STRATEGY_PROFILES[u?.id];
 if(profile){
  const [temperament,initiative,attachment]=profile;
  return {temperament,initiative,attachment};
 }
 const temperament=[50,32,15,50,90][u?.personality||0];
 // Courage does not imply impatience. Use command experience as a modest
 // proxy for initiative only when a historical or edited profile is absent.
 const initiative=Math.round(35+.30*(u?.leadership??50));
 const attachment=[50,10,30,50,75,95][u?.righteousness||0];
 return {temperament,initiative,attachment};
}

// Existing administration and voice-independent AI policies use four styles.
export function actionStyle(u){
 if(!u)return undefined;
 const t=strategyTraits(u.strategyTraits?u:OFFICER_BY_ID[u.id]??u).temperament;
 return t<20?2:t<40?1:t<80?3:4;
}

// A commission appeals to officers who want responsibility or value service.
export function acceptsCommand(traits,loyalty){
 return loyalty>=60&&.55*traits.initiative+.3*traits.attachment+.15*loyalty>=40;
}

export function personalTies(traits,tie){
 return Math.round((traits.attachment-50)*Math.max(-40,Math.min(40,tie-50))/200)||0;
}

// Shared attachment matters more to long-term service than a shared drive
// to expand. Temperament controls reactions, not a political alignment.
export function serviceAffinity(person,patron,tie){
 const ties=(person.attachment-50)*(patron.attachment-50)/250;
 const goals=(person.initiative-50)*(patron.initiative-50)/1400;
 return .7*(tie-50)+personalTies(person,tie)+Math.round(ties+goals);
}
