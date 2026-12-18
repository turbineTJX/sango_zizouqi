// Offline design only. The tiers refer to slots in the two spear branches,
// independent of officer level, personal cast order and upgraded move names.
import {branchIds} from '../tactic-learning.mjs';
import {MOVES,UPGRADES} from '../data/design/battle-branches.mjs';

export function spearMoves(id){
  return branchIds(id,'spear').map(key=>{
    const move=MOVES[key];
    return {key,name:UPGRADES[id]===key?move.advanced:move.name,tier:move.slot%3+1};
  }).sort((a,b)=>b.tier-a.tier);
}

// These two pure functions also run in the standalone preview.
export function disarmMoves(moves,rank){
  return moves.filter(move=>rank>=4&&move.tier>=7-rank);
}

export function currentEffects(actions,rank){
  if(rank<2)return [];
  return rank<=3?[actions[rank-2]]:[actions[1],actions[rank-2]];
}

// One compact 3+2+1 lineup for each of the five comparable troop families.
// Used by the preview, roster validator and read-only contact audit.
export const branchTeams={
  骑将:['马超','张辽','曹纯'],
  水将:['周泰','甘宁','黄盖'],
  弓将:['黄忠','孙尚香','曹性'],
  枪将:['赵云','张飞','关平'],
  戟将:['太史慈','魏延','周仓']
};
