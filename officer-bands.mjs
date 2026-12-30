import {REVOLT_RULES,TALENT_LOYALTY_RULES} from './data/design/talent-loyalty.mjs';

// Inclusive lower bounds. Only the simulation, saves and editor drafts use points.
const traits=[0,20,40,60,80];
export const OFFICER_STRATEGY_FIELDS=[['temperament','性情'],['initiative','志向'],['attachment','情义']];
export const OFFICER_BANDS={
 temperament:{starts:traits,labels:['冷静','沉稳','平和','急躁','莽撞']},
 initiative:{starts:traits,labels:['淡泊','守成','随势','进取','雄心']},
 attachment:{starts:traits,labels:['无情','薄情','平常','重情','至情']},
 loyalty:{starts:[0,TALENT_LOYALTY_RULES.steadfastThreshold,TALENT_LOYALTY_RULES.warningThreshold,80,REVOLT_RULES.secureLoyalty],labels:['离心','动摇','安分','忠心','死忠']},
 relationship:{starts:[0,21,40,60,70],labels:['交恶','疏远','泛泛','友好','亲密']}
};
export function bandIndex(key,value){
 return Number.isFinite(value)?OFFICER_BANDS[key].starts.findLastIndex(floor=>value>=floor):-1;
}
export const bandLabel=(key,value)=>OFFICER_BANDS[key].labels[bandIndex(key,value)]??'—';
export const loyaltyText=value=>bandLabel('loyalty',value);
export const relationText=value=>bandLabel('relationship',value);
export const strategyRows=values=>OFFICER_STRATEGY_FIELDS.map(([key,label])=>[label,bandLabel(key,values[key])]);
export function bandOptions(key,value){
 const selected=bandIndex(key,value);
 return OFFICER_BANDS[key].labels.map((label,i)=>`<option${i===selected?' selected':''}>${label}</option>`).join('');
}
// Changing a different field must never round an existing score.
export function valueForBand(key,label,previous){
 const {starts,labels}=OFFICER_BANDS[key],i=labels.indexOf(label);
 if(i<0)return NaN;
 if(i===bandIndex(key,previous))return previous;
 return Math.floor((starts[i]+(starts[i+1]??101))/2);
}
export function bandChange(key,before,after){
 const from=bandLabel(key,before),to=bandLabel(key,after);
 if(from!==to)return from+' → '+to;
 if(before===after)return '未变（'+to+'）';
 const direction=key==='relationship'?(after>before?'渐深':'转疏'):(after>before?'上升':'下降');
 return direction+'（仍为'+to+'）';
}
export const loyaltyLoss=(before,loss)=>'忠诚 '+bandChange('loyalty',before,Math.max(0,before-loss));
export const relationChange=({before,after})=>bandChange('relationship',before,after);
