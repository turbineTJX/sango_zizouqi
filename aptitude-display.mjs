import {troopIcon} from './ui-icons.mjs';
import {APTITUDE_LABELS} from './data/design/troops.mjs';
import {BASE_TROOPS} from './troop-equipment.mjs';
import {TROOP_DESIGNS} from './data/design/troops.mjs';
import {troopAptitude,hasEquipmentAptitude} from './tactic-learning.mjs';
import {EQUIPMENT_APTITUDES} from './officer-library-data.mjs';

export const APTITUDE_COLUMNS=BASE_TROOPS.map(id=>[id,TROOP_DESIGNS[id].name]);
export const ALL_APTITUDES=[...APTITUDE_COLUMNS,...EQUIPMENT_APTITUDES];
export const aptitudeColumns=u=>ALL_APTITUDES.filter(([key])=>!TROOP_DESIGNS[key].equipmentSlot||hasEquipmentAptitude(u,key));
export const aptitudeGrade=rank=>APTITUDE_LABELS[rank]??'—';
export function aptitudesMarkup(u){
 return `<div class="catalog-aptitudes" aria-label="兵种适性">${aptitudeColumns(u).map(([id,label])=>`<span data-aptitude-family="${id}">${troopIcon(id,label)}<b>${aptitudeGrade(troopAptitude(u,id))}</b></span>`).join('')}</div>`;
}
