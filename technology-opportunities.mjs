import {TECHS,knowsTechnology,cityVisionRadius} from './city-technology.mjs';

// These are alternative uses of the SAME local lead. They confer no rights
// on a faction, an officer, or the city where a scout found the information.
const links={
 market:{tech:'taxation',kind:'envoy',use:'本城出使',effect:'沿途商路也能为本城使臣引荐，省接洽费或缩短首轮洽谈。'},
 grain:{tech:'cultivation',kind:'heal',use:'救治伤兵',effect:'备齐的军粮也能供给本城救治，最多省3天。'},
 letter:{tech:'militaryRegistry',kind:'recruit',use:'征兵整补',effect:'名士荐书也能用于本城征兵或整补，最多省5天。'},
 artisan:{tech:'efficientConstruction',kind:'repair',use:'军务修缮',effect:'来投工匠也能协助军务修缮，额外恢复最多1000点耐久。'},
 survey:{tech:'watchtower',kind:'prepare',use:'守城准备',effect:'瞭望塔运作时，地方图志也能用于守城准备，每4点折1天。'}
};
const byTech=Object.fromEntries(Object.values(links).map(l=>[l.tech,l]));
export const technologyUseText=id=>byTech[id]?.effect||'';
export const linkedTechnology=kind=>links[kind]?.tech;
export function cityLeadUse(c,kind){
 const link=links[kind];
 if(!link||!knowsTechnology(c,link.tech)||link.tech==='watchtower'&&!cityVisionRadius(c,0))return;
 return link;
}
export function linkedAmount(o){
 if(o.kind==='survey')return Math.floor(o.amount/4);
 if(o.kind==='artisan')return o.amount*200;
 return o.amount;
}
export function validLinkedUse(s,o,kind,feeLimit=0){
 const link=links[o.kind],c=s.cities.find(c=>c.id===o.cityId);
 // A tower damaged after the work started does not void yesterday's receipt.
 if(!link||o.viaTech!==link.tech||kind!==link.kind||!knowsTechnology(c,link.tech)||o.adaptedBy!==undefined)return false;
 // The shared receipt validator checks the fee against the actual route tier.
 if(kind==='envoy')return Number.isSafeInteger(o.amountUsed)&&(o.unit==='gold'&&o.amountUsed<=feeLimit||o.unit==='talk'&&o.amountUsed<=30);
 return o.unit===(kind==='repair'?'durability':'days')&&Number.isSafeInteger(o.amountUsed)&&o.amountUsed<=linkedAmount(o);
}
