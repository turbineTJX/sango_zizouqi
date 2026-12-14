// Preserve the original ranking for choosing a default troop. Only merge the
// two lowest ranks when converting SP11 to the game's four aptitude levels.
const grades=['C','C','B','A','S','S'];
// Additional top-tier labels from edited tables. Never infer a grade from
// a skill name such as 兵神 or 兵圣.
const sourceRanks=new Map([['初',0],['熟',1],['精',2],['极',3],['绝',4],['宗',5],
 ['S1',4],['S2',5],['神',5],['圣',5]]);
export const S11_GRADE_ROWS=Array.from(sourceRanks,([label,rank])=>[label,grades[rank]]);
export const S11_PLAYABLE=['在仕','在野','待登场'];

export function s11Rank(label){
 if(!sourceRanks.has(label))throw new Error('未知兵种适性 '+label);
 return sourceRanks.get(label);
}
export const gameAptitude=rank=>'CBAS'.indexOf(grades[rank]);
