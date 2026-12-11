import {BATTLE_MAPS} from './data/design/battle-maps.mjs';

export const SCENARIOS=[{id:'custom-battle',name:'自由对战',campaign:true,custom:true,kind:'野战',seed:521306,limit:480,waves:[],goal:'击溃敌军；日暮按剩余兵力比例判定胜负。'}];

export function savedBattleScenario(testScenario){
 if(!testScenario)return undefined;
 const scenario=SCENARIOS.find(item=>item.id===testScenario.id);
 if(!scenario)return undefined;
 const draft=testScenario.customBattle,map=draft?.mapData||BATTLE_MAPS[draft?.mapId];
 return map?{...scenario,name:map.name}:scenario;
}
