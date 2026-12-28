import {STRATEGIC_PLANNING_RULES as R} from '../data/design/strategic-planning-rules.mjs';
import {recoveryAdvantageRequirement} from '../strategic-recovery.mjs';
import {temperamentAdvantage} from '../strategic-temperament.mjs';

// A failed route cannot earn fundedOperationAdvantage or pass admission.
// The planner still distinguishes weakness (add troops) from every other
// rejection (seek assembly). Bound both the actual and repaired ledgers by
// no relief and saturated relief, with and without the lord's tolerance.
// At an ambiguous margin keep the full loss and recovery calculation.
export function blockedOperation({supply,fieldPower,defense,intelligence,day},ratio,tolerance){
 if(supply.feasible)return null;
 const requirement=(feasible,coverage)=>recoveryAdvantageRequirement(ratio,{feasible,currentCoverage:coverage,projectedCoverage:coverage},intelligence,day);
 const best=requirement(true,Infinity),strict=requirement(false,0);
 if(fieldPower<=defense*Math.min(best,temperamentAdvantage(best,tolerance)))return 'weak';
 if(fieldPower>defense*Math.max(strict,temperamentAdvantage(strict,tolerance)))return 'carry';
 return null;
}

// A completed, solvent recovery ledger is a budget for attrition. The existing
// combat estimate already includes stale reports, relief and emergency muster;
// avoid charging the same uncertainty again as an unconditional force ratio.
// This only changes risk appetite, never the predictor or action admission.
export function fundedOperationAdvantage(base,{facts,recovery,prediction}){
 if(!facts.intelligence.known||!recovery.feasible||recovery.currentCoverage<=0||!facts.supply.feasible||!facts.sourcesSupplied
  ||prediction.estimatedLosses/Math.max(1,facts.men)>R.temperament.maximumLossShare)return base;
 return Math.min(base,Math.max(R.recovery.minimumAdvantage,base-R.recovery.maximumAdvantageRelief));
}
