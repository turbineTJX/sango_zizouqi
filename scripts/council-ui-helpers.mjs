// Follow the same route as a ruler using the map. Keep subdialogs and the
// scout tutorial independent of the council.
const sections={'campaign-battles':'military','faction-domestic':'domestic','faction-diplomacy':'envoy','diplomacy-preview':'envoy','treasure-open':'people','scout-open':'scout','opening-scout':'scout','opening-domestic':'domestic','turn-plan':'military'};
export async function enterCouncil(page,section='military'){
 const hall=page.locator('.hall');
 if(!await hall.isVisible())await page.locator('[data-action="council-open"]').click();
 await hall.locator('header [data-action="council-orders"]').click();
 await hall.locator('[data-action="council-section"][data-value="'+section+'"]').click();
 return hall;
}
export async function councilCommand(page,name){
 const hall=await enterCouncil(page,sections[name]);
 await hall.locator('[data-action="'+name+'"]').first().click();
}
export async function closeCouncil(page){
 if(await page.locator('.hall').isVisible())await page.locator('.hall>header [data-action="close"]').click();
}
export const councilCommandNames=Object.keys(sections);
