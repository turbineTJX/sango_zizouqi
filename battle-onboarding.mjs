// Reading progress is a local preference, separate from simulation/save data.
export const BATTLE_ONBOARDING_KEY='sango-battle-onboarding-v1';
const play='.battle-playback [data-action="pause"]:enabled';
const close='#arena-panel [data-action="close-battle-panel"]';
export function createBattleOnboarding(storage){
 let progress={version:1,status:'new',battleKey:null,step:0};
 try{
  const saved=JSON.parse(storage?.getItem(BATTLE_ONBOARDING_KEY)||'null');
  if(saved?.version===1&&['new','active','waiting','complete','skipped'].includes(saved.status)&&Number.isInteger(saved.step)&&saved.step>=0&&saved.step<4&&(saved.battleKey===null||typeof saved.battleKey==='string'))progress={...saved};
 }catch{}
 const persist=()=>{try{storage?.setItem(BATTLE_ONBOARDING_KEY,JSON.stringify(progress));}catch{}};
 return {
  get status(){return progress.status;},
  cue({key,locked=false,result=false,panel,paused}){
   if(['complete','skipped'].includes(progress.status))return;
   if(result||progress.battleKey&&progress.battleKey!==key){progress.status='complete';persist();return;}
   if(progress.status==='new'){progress={version:1,status:'active',battleKey:key,step:0};persist();}
   // A real panel visit counts even if the player found it without the hint.
   const expected=locked?'events':'intel';
   if(panel&&panel!==expected)return;
   const step=locked?2:0;
   if(progress.step<step||panel&&progress.step===step){progress.step=step+Number(!!panel);persist();}
   if(panel)return ['battle-close',close,locked?'看完记录，收起日志':'核对兵力后收起战况'];
   if(!locked)return progress.step
    ?['battle-start',play,'布阵完毕后开战，部队自动接敌']
    :['battle-intel','.arena-dock [data-panel="intel"]','打开战况，查看双方兵力'];
   if(progress.step===2)return ['battle-events','.arena-dock [data-panel="events"]','打开日志，暂停查看战斗记录'];
   if(paused)return ['battle-resume',play,'继续战斗'];
   progress.status='complete';persist();
  },
  skip(){progress.status='skipped';persist();}
 };
}
