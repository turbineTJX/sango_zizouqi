import {readDailySnapshot} from './strategic-campaign.mjs';
import {readRecordedBattle} from './campaign-recording.mjs';
import {CAMPAIGN_TIME} from './combat-rules.mjs';
export function replayFrames(r){
 if(r.replay?.frames.length)return r.replay.frames.map((x,index)=>({day:r.startedDay+Math.floor(x.tick/CAMPAIGN_TIME.stepsPerDay),tick:x.tick,index,final:r.settled&&index===r.replay.frames.length-1}));
 const frames=r.snapshots.map(x=>({day:x.day,final:false}));
 if(r.settled)frames.push({day:r.endedDay,final:true});
 return frames;
}
export function replayFrame(r,index){
 const frames=replayFrames(r),frame=frames[Math.max(0,Math.min(frames.length-1,index))];
 if(!frame)return null;
 const battle=frame.index===undefined?(frame.final?structuredClone(r.battle):readDailySnapshot(r,frame.day)):
  readRecordedBattle(r,frame.index,r.standalone?r.battle:readDailySnapshot(r,r.snapshots[0].day));
 if(frame.final&&battle)battle.result=structuredClone(r.battle.result);
 return {...frame,battle};
}

// Keep the last lineup change on screen until the next one. Reading an earlier
// frame, including after seeking backwards, never shows a later substitution.
const transitions=new WeakMap();
export function replayLineupAt(r,index){
 if(!r.settled||!r.replay)return null;
 let byFrame=transitions.get(r.replay);
 if(!byFrame){
  const states=new Map();byFrame=[];let last=null;
  for(const frame of r.replay.frames){
   const entries=[];
   for(const [id,side,,,,,,status] of frame.units){
    const previous=states.get(id);states.set(id,status);
    if(previous===status)continue;
    let action;
    if(status==='active')action=frame.tick===0?'首发':'上阵';
    else if(previous==='active'&&status==='defeated')action='溃败';
    else if(previous==='active'&&status==='reserve')action='转入后备';
    else if(previous&&status==='withdrawn')action=previous==='reserve'?'后备撤离':'撤离';
    if(action)entries.push({side,name:r.templates[id].name,action});
   }
   if(entries.length)last={tick:frame.tick,entries};
   byFrame.push(last);
  }
  transitions.set(r.replay,byFrame);
 }
 return byFrame[index]??null;
}
