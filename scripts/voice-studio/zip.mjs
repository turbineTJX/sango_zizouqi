import {crc32} from 'node:zlib';
import {verifiedAudio,plan,packPlan} from './engine.mjs';

// Stored entries keep the PCM bytes identical to those used at audition.
export function zip(files){
 const local=[],central=[];
 let offset=0,size=0;
 for(const [name,data] of files){
  const path=Buffer.from(name),crc=crc32(data);
  const h=Buffer.alloc(30);
  h.writeUInt32LE(0x04034b50);h.writeUInt16LE(20,4);h.writeUInt16LE(0x800,6);
  h.writeUInt16LE(33,12);h.writeUInt32LE(crc,14);h.writeUInt32LE(data.length,18);
  h.writeUInt32LE(data.length,22);h.writeUInt16LE(path.length,26);
  const c=Buffer.alloc(46);
  c.writeUInt32LE(0x02014b50);c.writeUInt16LE(20,4);h.copy(c,6,4);
  c.writeUInt32LE(offset,42);central.push(c,path);local.push(h,path,data);
  offset+=h.length+path.length+data.length;size+=c.length+path.length;
 }
 const end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);
 end.writeUInt16LE(files.length,8);end.writeUInt16LE(files.length,10);
 end.writeUInt32LE(size,12);end.writeUInt32LE(offset,16);
 return Buffer.concat([...local,...central,end]);
}
const json=v=>Buffer.from(JSON.stringify(v,null,2));
export async function createPackage(record){
 const full=record.format==='sango.pack/1';
 const p=full?packPlan(record.config,record.lines,record.directions):plan(record.config),files=[],clips=[];
 if(p.key!==record.key||record.clips.length!==p.clips.length)throw Error('方案与录音不一致');
 for(const clip of record.clips){
  const c=p.clips.find(x=>x.id===clip.id);
  if(!c||clip.id!==c.id||clip.ref!==c.ref||clip.text!==c.text||clips.some(x=>x.id===c.id))throw Error('台词不一致');
  const path=(full?'voices/':'audition/')+clip.id+'.wav';
  files.push([path,await verifiedAudio(clip)]);
  clips.push({id:clip.id,text:clip.text,duration:clip.duration,sha256:clip.sha256,path,character:p.config.id,approved:false,
   event:c.eventKey?.replace(/^ruler-/,'').replace(/-(rare|alt)$/,''),ruler:!!c.eventKey?.startsWith('ruler-'),
   variant:c.eventKey?.match(/-(rare|alt)$/)?.[1]||'base'});
 }
 files.push(['manifest.json',json({type:full?'candidate':'audition',release:false,character:p.config.id,voice:p.voice,clips})],
  ['plan.json',json(p)],['credits.json',json({aiGenerated:true,model:'Qwen3-TTS-12Hz-1.7B',
   mode:p.config.source==='design'?'VoiceDesign + Base':'CustomVoice',source:'https://github.com/QwenLM/Qwen3-TTS',speaker:p.config.source})]);
 return zip(files);
}
