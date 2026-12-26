import assert from 'node:assert/strict';

export async function waitForSavedDay(page,day){
 const deadline=Date.now()+25000;
 do{
  const current=await page.evaluate(async()=>JSON.parse(await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')).campaign.day);
  if(current>=day)return;
  await page.waitForTimeout(100);
 }while(Date.now()<deadline);
 assert.fail('未推进到第'+day+'天');
}

export async function openJournalReports(page){
 const running=page.locator('[data-action="campaign-run"][data-running="true"]');
 if(await running.isVisible())await running.click();
 await page.locator('[data-action="journal"]:visible').first().waitFor();
 assert.equal(await page.locator('.domestic-alert-list').count(),0,'已结算的事项不自动弹窗');
 await page.locator('[data-action="journal"]:visible').first().click();
 await page.locator('[data-action="journal-reports"]').click();
 await page.getByRole('heading',{name:'战略奏报',exact:true}).waitFor();
}
export async function closeJournalReports(page){
 await page.getByRole('button',{name:'返回日志',exact:true}).click();
 await page.locator('.modal-header [data-action="close"]').last().click();
 await page.locator('.campaign-journal').waitFor({state:'hidden'});
}
