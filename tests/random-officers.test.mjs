import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {RANDOM_OFFICER_TEMPLATES as templates,GENERIC_FACE_RANGES} from '../data/design/random-officers.mjs';
import {TRAIT_DESIGNS} from '../data/design/traits.mjs';
import {BOND_DESIGNS} from '../data/design/bonds.mjs';
import {generateCandidates,drawVoice,drawPortrait} from '../random-officers.mjs';
import {emptyOfficerLibrary,regionalOfficerPack,validateOfficerDocument,validateOfficerLibrary,officerEdit,officerOrigins,OFFICER_STATS} from '../officer-library-data.mjs';
import {OfficerEditor} from '../officer-editor.mjs';
import {OFFICER_CATALOG,OFFICER_BY_ID,withOfficerLibrary} from '../officer-catalog.mjs';
import {art,sanitizePack} from '../art-assets.mjs';
import {officerVoiceProfile,officerVoiceLine} from '../officer-voice-lines.mjs';
import {makeOfficer,validateSave} from '../engine.mjs';
import {bondLevels} from '../bonds.mjs';
import {officerTraits} from '../officer-traits.mjs';
import {defaultCustomBattle} from '../custom-battle.mjs';
import {createScenario} from '../scenarios.mjs';
import {newCampaign,validateCampaign,serializeCampaign} from '../strategic-campaign.mjs';
import {createScenarioDocument,validateScenarioDocument} from '../scenario-document.mjs';

const pack=officers=>({...emptyOfficerLibrary(),officers});
const serial=()=>{let r=234;return ()=>((r=(Math.imul(r,1664525)+1013904223)>>>0)/4294967296);};
const draw=(options,rows=OFFICER_CATALOG)=>generateCandidates(options,rows,serial());
const asset=path=>JSON.parse(readFileSync(new URL('../'+path,import.meta.url),'utf8'));

test('all roles produce ordinary, usable officers, with balanced cities and voice styles and no reused faces before exhaustion',()=>{
 const generated=draw({count:256});
 const blocked=new Set(OFFICER_CATALOG.flatMap(u=>[u.name,...u.aliases]));
 assert.ok(generated.every(o=>!blocked.has(o.name)));
 assert.equal(new Set(generated.map(o=>o.name)).size,256);
 assert.equal(new Set(generated.slice(0,174).map(o=>o.randomProfile.portrait)).size,174);
 assert.equal(new Set(generated.slice(0,76).map(o=>o.randomProfile.cityId)).size,76);
 assert.equal(new Set(generated.slice(0,12).map(o=>o.randomProfile.template)).size,12);
 assert.equal(new Set(generated.map(o=>officerVoiceProfile(o))).size,8);
 assert.deepEqual(validateOfficerLibrary(JSON.parse(JSON.stringify(pack(generated)))),pack(generated));
 withOfficerLibrary(pack(generated),()=>{
  for(const row of generated){
   const t=templates[row.randomProfile.template],u=makeOfficer(row.id,1000,0,10);
   assert.equal(t.type,row.type);
   assert.ok(row.aptitudes[t.type]>=1);
   OFFICER_STATS.forEach(([k],i)=>assert.ok(row[k]>=t.ranges[i][0]&&row[k]<=t.ranges[i][1]));
   assert.deepEqual(bondLevels(u),t.bonds);
   assert.deepEqual(officerTraits(u),t.traits);
   assert.equal(TRAIT_DESIGNS[t.traits[0]].tier,'普通');
   assert.equal(BOND_DESIGNS[Object.keys(t.bonds)[0]].grade,'basic');
   assert.ok(u.tactics.length);
   assert.deepEqual(officerEdit(OFFICER_BY_ID[row.id]),row);
  }
 });
 assert.equal(OFFICER_CATALOG.length,832);
});

test('common pool maps both sexes to the correct public portraits and playable recordings across scenes',t=>{
 const previous={pack:art.pack,officers:art.officers,enabled:art.enabled,generatedOfficers:art.generatedOfficers,failed:art.failed};
 t.after(()=>Object.assign(art,previous));
 art.pack=sanitizePack(asset('art/playtest/manifest.json').public);art.enabled=true;art.officers={};art.failed=new Set();
 const voices=asset('assets/manifest.json').voices;
 for(const sex of [0,1]){
  const {first,count}=GENERIC_FACE_RANGES[sex],gender=sex?'female':'male';
  const pool=art.pack.generatedPortraits[gender];assert.equal(pool.length,count);
  const rows=draw({count:count+1,sex,cityId:'xuchang',template:'doctor'});
  assert.equal(new Set(rows.slice(0,count).map(o=>o.randomProfile.portrait)).size,count);
  art.setGeneratedOfficers([],rows);
  for(const o of rows){
   assert.equal(o.sex,sex);
   assert.equal(o.randomProfile.cityId,'xuchang');
   assert.equal(o.randomProfile.template,'doctor');
   const portrait=o.randomProfile.portrait;
   assert.ok(portrait>=first&&portrait<first+count);
   assert.notEqual(drawPortrait(sex,rows,portrait),portrait);
   assert.notEqual(drawVoice(o.personality),o.personality);
   for(const scene of ['roster','detail','battle','report'])assert.equal(art.portraitURL(o.id,scene),pool[portrait-first]);
   for(const event of ['acknowledge','tactic','complete']){
    const line=officerVoiceLine(o,event);assert.ok(line.id.startsWith(gender+'-'));assert.equal(voices[line.id].text,line.text);
   }
  }
  const o=rows[0];art.failed.add(art.portraitURL(o.id));assert.ok(pool.includes(art.portraitURL(o.id)));
 }
});

test('untrusted imports cannot attach hidden fields, invalid assets, unknown templates or overwrite historical roles',()=>{
 const [o]=draw({count:1});const p=o.randomProfile;
 for(const patch of [{portrait:'https://x'},{portrait:2266},{cityId:'bad'},{template:'toString'},{template:'missing'},{skill:'hero-cao'}]){
  assert.throws(()=>validateOfficerDocument({...o,randomProfile:{...p,...patch}}));
 }
 for(const patch of [{sex:1-o.sex},{personality:null},{id:'cao'},{id:regionalOfficerPack().officers[0].id}])assert.throws(()=>validateOfficerDocument({...o,...patch}));
 for(const args of [{template:'a'},{sex:7},{count:1.2},{count:0},{cityId:'bad'},{count:257}])assert.throws(()=>draw(args));
 assert.throws(()=>draw({count:129},regionalOfficerPack().officers));
 assert.equal(officerOrigins.length,76);
});

test('cancel, save failure, retry and local edits preserve preview identity and do not leak candidates',async()=>{
 let writes=0,reject=true,saved;
 const editor=new OfficerEditor({storage:{async write(next){writes++;if(reject)throw Error('quota');saved=next;}}});
 await editor.action('random');await editor.action('cancel-draw');assert.equal(writes,0);
 await editor.action('random');const [first]=editor.candidates;
 await editor.action('save-draw');assert.match(editor.warning,/quota/);assert.equal(editor.library.officers.length,0);
 assert.equal(editor.candidates[0].id,first.id);reject=false;
 await editor.action('save-draw');assert.deepEqual(editor.draft,first);assert.equal(saved.officers.length,6);
 const voice=editor.draft.personality;
 await editor.action('draw-voice',{dataset:{id:first.id}});
 assert.notEqual(editor.draft.personality,voice);assert.ok(editor.dirty);
 await editor.action('random');assert.equal(editor.pending.kind,'leave');assert.equal(editor.candidates,null);
 await editor.action('cancel-confirm');await editor.action('save');assert.equal(editor.dirty,false);
 assert.equal(saved.officers.find(o=>o.id===first.id).personality,editor.draft.personality);
});

test('the sample pack covers all templates and works alongside the regional cast',()=>{
 const sample=validateOfficerLibrary(asset('expansions/random-officers/随机武将十二人示例.json'));
 assert.deepEqual(new Set(sample.officers.map(o=>o.randomProfile.template)),new Set(Object.keys(templates)));
 const both=validateOfficerLibrary(pack([...regionalOfficerPack().officers,...sample.officers]));
 assert.equal(both.officers.length,140);
 withOfficerLibrary(both,()=>validateScenarioDocument(createScenarioDocument('guandu-200')));
});

test('geographic placement, campaign and battle save retain the template, appearance and voice without the editor library',()=>{
 const people=draw({count:12}),first=people[0];
 let campaign,battle;
 withOfficerLibrary(pack(people),()=>{
  const s=newCampaign(415,'guandu-200'),d=validateScenarioDocument(createScenarioDocument('guandu-200'));
  for(const o of people){
   const p=s.campaign.domestic.people.find(u=>u.id===o.id);
   assert.equal(p.status,'FREE');assert.equal(p.cityId,o.randomProfile.cityId);
   assert.equal(d.officers.find(u=>u.id===o.id).cityId,p.cityId);
  }
  campaign=serializeCampaign(s);
  const draft=defaultCustomBattle();draft.ownTeam[0].id=first.id;draft.ownTeamRoles={leader:first.id,advisor:first.id};
  battle=JSON.stringify(createScenario('custom-battle',89,20,null,draft));
 });
 assert.equal(OFFICER_BY_ID[first.id],undefined);
 const saved=validateCampaign(JSON.parse(campaign));
 assert.equal(serializeCampaign(saved),campaign);
 const restored=validateSave(JSON.parse(battle));
 assert.equal(JSON.stringify(restored),battle);
 assert.deepEqual(saved.officerLibrary.officers,[...people,...regionalOfficerPack().officers]);
 assert.deepEqual(restored.officerLibrary.officers,saved.officerLibrary.officers);
 assert.equal(officerVoiceProfile(restored.armies[0].units[0]),officerVoiceProfile(first));
 assert.equal(OFFICER_BY_ID[first.id],undefined);
});
