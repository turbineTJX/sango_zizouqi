import {STRATEGY_PROFILES,HAN_LOYALISTS,HAN_REBELS} from './data/design/officer-strategy.mjs';
import {REVOLT_RULES} from './data/design/talent-loyalty.mjs';

// A draft, an officer in the catalogue and a world snapshot all give the
// same result. Never inspect a live faction, a random roll or the editor.
export function strategyTraits(u){
 if(u?.strategyTraits)return {...u.strategyTraits};
 const id=u?.id,profile=STRATEGY_PROFILES[id];
 if(profile){
  const [initiative,han,attachment]=profile;
  return {initiative,han,attachment};
 }
 const boldness=[50,20,43,68,88][u?.personality||0];
 const ambition=REVOLT_RULES.ambition[id]??50;
 const initiative=Math.min(100,Math.round(.55*boldness+.3*ambition+.15*(u?.leadership??50)));
 const attachment=[50,10,30,50,75,95][u?.righteousness||0];
 const han=HAN_LOYALISTS.has(id)?90:HAN_REBELS.has(id)?10:50;
 return {initiative,han,attachment};
}

// A local commission can be attractive either as a chance to lead or as
// service to the dynasty. Bad relations with the court still matter.
export function acceptsCommand(traits,loyalty){
 return loyalty>=60&&.55*traits.initiative+.3*traits.han+.15*loyalty>=40;
}

export function personalTies(traits,tie){
 return Math.round((traits.attachment-50)*Math.max(-40,Math.min(40,tie-50))/200)||0;
}

export function politicalFit(person,patron){
 // A neutral attitude (50) neither confers a bonus nor blocks service.
 return Math.round((person.han-50)*(patron.han-50)/250)||0;
}

// Compare the officer with the actual person on each side. Neutral ties
// and a neutral stance on the Han contribute nothing.
export function serviceAffinity(person,patron,tie){
 return .7*(tie-50)+personalTies(person,tie)+politicalFit(person,patron);
}
