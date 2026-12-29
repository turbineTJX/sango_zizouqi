import assert from 'node:assert/strict';
import {verifyCouncil} from './verify-battle-council-ui.mjs';

const out='outputs/bond-display';
await verifyCouncil({port:4175,out},async(page,{dragToPortrait})=>{
 const bonds=page.locator('#battle-bonds');
 assert.equal(await page.locator('.battle-bonds .bond-panel').count(),2);
 assert.ok(await bonds.isVisible());
 const before=await bonds.innerText();
 const holder=await bonds.locator('[data-bond-contributors]').first().evaluate(el=>{
  const [contributor]=JSON.parse(el.dataset.bondContributors);
  return {id:contributor.id,bond:el.dataset.bond,name:el.dataset.bondName};
 });
 const field=id=>page.locator('.battle-unit.side-0[data-unit="'+id+'"]');
 const bench=id=>page.locator('[data-council-unit="'+id+'"]');
 const contributors=()=>bonds.locator('[data-bond-contributors]').evaluateAll(els=>
  els.flatMap(el=>JSON.parse(el.dataset.bondContributors).map(u=>u.id)));
 const outgoing=await page.locator('.battle-unit.side-0').evaluateAll((els,ids)=>els.find(el=>!ids.includes(el.dataset.unit)).dataset.unit,await contributors());
 const chip=bonds.locator('[data-action="ability-reference"][data-bond="'+holder.bond+'"]');
 await dragToPortrait(field(holder.id).locator('.map-portrait-row'),page.locator('.reserve-empty-slot'));
 assert.ok(await bench(holder.id).isVisible());
 assert.equal(await field(holder.id).count(),0);
 assert.notEqual(await bonds.innerText(),before);
 assert.ok(!(await contributors()).includes(holder.id));
 await dragToPortrait(bench(holder.id),field(outgoing).locator('.map-portrait-row'));
 assert.ok(await field(holder.id).isVisible());
 assert.ok(await bench(outgoing).isVisible());
 assert.ok((await contributors()).includes(holder.id));
 assert.equal(await bonds.innerText(),before);
 await chip.click();
 const dialog=page.locator('.modal').last();
 assert.match(await dialog.innerText(),/羁绊说明/);
 assert.ok((await dialog.innerText()).includes(holder.name));
 await page.keyboard.press('Escape');
 await dialog.waitFor({state:'hidden'});
 await page.mouse.move(0,0);
 await page.screenshot({path:out+'/desktop.png',animations:'disabled'});
 await page.setViewportSize({width:390,height:844});
 await page.locator('.battle-rotate-notice').waitFor({state:'visible'});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 await page.setViewportSize({width:844,height:390});
 await bonds.waitFor({state:'visible'});
 await page.screenshot({path:out+'/mobile.png',fullPage:true,animations:'disabled'});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 const layout=await page.locator('.battle-layout').boundingBox(),stage=await page.locator('.arena-stage').boundingBox(),panel=await bonds.boundingBox();
 assert.ok(layout.height>=220);
 assert.equal(await page.locator('.battle-layout .roster-list').count(),0,'no permanent duplicate roster');
 assert.ok(Math.abs(stage.width-layout.width)<2,'the bond overlay leaves the whole battlefield available');
 assert.ok(panel.x>=stage.x&&panel.x+panel.width<=stage.x+stage.width&&panel.y>=stage.y&&panel.y+panel.height<=stage.y+stage.height);
 await page.locator('[data-action="pause"]').first().click();
 assert.ok(await page.locator('#deployment-bench').isHidden());
 assert.ok(await bonds.isVisible());
 assert.ok(await chip.isVisible());
 return 'Bond UI passed: contributors, live substitution, effect detail, desktop/mobile and battle visibility.';
});


