import test from 'node:test';
import assert from 'node:assert/strict';
import {branchOrder,officerTrees} from '../scripts/officer-trees.mjs';
import {forms,people,skills,treeFor,activeSlots,slotNames} from '../scripts/officer-signatures.mjs';

const form=name=>forms.find(f=>f.name===name);
const featured=name=>{
  const id=Object.keys(officerTrees).find(id=>officerTrees[id][0]===name);
  return {...treeFor(id),...people.find(p=>p.name===name)};
};
function sequence(p,f){
  const open=activeSlots(p,f),labels=slotNames(f,p,open);
  return open.map(i=>labels[i]);
}

test('all fixed branches use only the six shared moves and keep their learned set with any attributes',()=>{
  const main=new Map(people.map(p=>[p.name,p]));
  const layouts=new Set();
  assert.equal(branchOrder.length,10);
  assert.equal(Object.keys(officerTrees).length,847);
  assert.equal(forms.length,20);
  assert.equal(skills.length,29);
  for(const id of Object.keys(officerTrees)){
    const base=treeFor(id),p={...base,...main.get(base.name)};
    layouts.add(JSON.stringify(p.tree));
    for(const f of forms){
      const branch=p.tree[f.branch],open=activeSlots(p,f),shown=slotNames(f,p,open);
      assert(open.length>=1&&open.length<=4);
      if(f.weapon)assert.deepEqual(open,[0]);
      assert.equal(new Set(open).size,open.length);
      assert.deepEqual(open.map(i=>f.names[i]),branch);
      assert.deepEqual(open.map(i=>shown[i]),branch.map(s=>s===p.skill?p.advanced:s));
      assert.equal(shown.filter((name,i)=>name!==f.names[i]).length,Number(branch.includes(p.skill)));
      const edited={...p,grade:'C',gradeByForm:{[f.name]:'S'},level:10,force:1,intellect:100,aptitudes:{}};
      assert.deepEqual(activeSlots(edited,f),open);
      assert.deepEqual(activeSlots({...edited,level:1,force:100,intellect:1},f),open);
      if(f.name===p.pick)assert.equal(sequence(p,f).join('、'),p.learned,p.name);
      assert.ok(open.every(i=>i>=0&&i<6));
    }
  }
  assert.equal(layouts.size,824); // 三类攻城兵器各自只附一招，部分武将的招式相同。
});

test('the same mounted upgrade leaves different fallback moves and never creates a second cast slot',()=>{
  const liao=featured('张辽'),ma=featured('马超'),cav=form('骑兵');
  assert.equal(liao.grade,ma.grade);
  assert.equal(liao.trait,ma.trait);
  assert.deepEqual(sequence(liao,cav),['破阵','扰后','截道','追斩']);
  assert.deepEqual(sequence(ma,cav),['破阵','追斩','突围']);
  assert.ok(!sequence(ma,cav).includes('截道'));
  assert.ok(!sequence(liao,cav).includes('突围'));
});

test('the same move can be unlearned on another branch and namesakes have their own records',()=>{
  const wang=featured('王平'),zhang=featured('张任'),white=form('白马骑');
  const before=sequence(wang,form('弓兵'));
  assert.equal(before[0],'射马');
  assert(white.names.includes('伏射'));
  assert.deepEqual(sequence(wang,white),['乱射','截道']);
  assert.equal(sequence(zhang,white)[0],'射马');
  assert.deepEqual(sequence(wang,form('长弓兵')),before);
  assert.deepEqual(sequence(wang,form('弓兵')),before);
  assert.equal(sequence(featured('赵云'),form('枪兵'))[0],'护阵');
  assert.equal(sequence(featured('赵云'),form('骑兵'))[0],'驰援');
  assert.equal(treeFor('person-514').name,treeFor('person-515').name);
  assert.notDeepEqual(treeFor('person-514').tree,treeFor('person-515').tree);
  assert.deepEqual(sequence(featured('庞统'),form('弓兵')),['燎原','封谋']);
});
