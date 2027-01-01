import {fundCities} from './resource-fixtures.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,cityIncome} from './helpers/auto-domestic-campaign.mjs';
import {ACTIONS,actionCandidates,assignDomestic,assignmentFor,beginDomesticTurn,finishDomesticDay,cityFoodReserve} from '../domestic.mjs';
import {manageStrategicEconomy} from '../strategic-ai.mjs';
import {ECONOMY_RULES} from '../data/design/economy-rules.mjs';
import {cityIncomeBreakdown,cityBaseIncome,cityLocalIncome,cityManagementBaseIncome,fiscalSeat} from '../city-income.mjs';
import {validateDesignTables,DESIGN_TABLES} from '../design-catalog.mjs';

test('income uses the authoritative economy and applies equally to player and AI ownership',()=>{
 const s=newCampaign(417,'heroes-251'),c=s.cities.find(c=>c.id==='ye');c.governor=null;c.domestic.effects=[];
 const actual=cityIncome(s,c),p=ECONOMY_RULES.income;
 const tax=p.gold.richBase+c.commerce*p.gold.perCommerce,bonus=ECONOMY_RULES.prefecture;
 assert.deepEqual(actual,{gold:tax+4*bonus.gold,grain:4*bonus.grain+p.grain.base+c.farm*p.grain.perFarm,manpower:p.manpower.base+c.barracks*p.manpower.perBarracks});
 for(const t of s.cities.filter(t=>t.owner===c.owner))t.owner='cao';assert.deepEqual(cityIncome(s,c),actual);
 const t=structuredClone(DESIGN_TABLES);t.economy.income.grain.base=-1;assert.ok(validateDesignTables(t).some(x=>x.includes('economy.income.grain')));
 t.economy.income.gold.seatGrant=.5;assert.ok(validateDesignTables(t).some(x=>x.includes('economy.income.gold.seatGrant')));
});

test('one fixed grant per faction follows control of the original seat and never compounds',()=>{
 const s=newCampaign(417,'guandu-200'),seat=s.cities.find(c=>c.id==='xuchang'),p=ECONOMY_RULES.income.gold;
 const grant=(f)=>s.cities.filter(c=>c.owner===f).reduce((n,c)=>n+cityIncomeBreakdown(s,c).seatGold,0);
 assert.equal(fiscalSeat(s,'cao'),seat.id);
 const alt=s.cities.find(c=>c.owner==='cao'&&c.id!==seat.id&&c.citySize==='large');
 seat.domestic.techs.push('taxation');
 seat.domestic.effects.push({key:'gold',amount:.35,untilTurn:3});
 const original=cityIncomeBreakdown(s,seat),managed=cityManagementBaseIncome(s,seat);
 assert.equal(cityLocalIncome(s,seat).gold,original.base.gold-p.seatGrant-original.prefectures.gold);
 assert.ok(original.governor.gold>0&&original.management.gold>0);
 assert.equal(grant('cao'),p.seatGrant);
 s.campaign.diplomacy.contacts.cao=alt.id;
 const ordinary=cityIncomeBreakdown(s,seat);
 assert.equal(original.recurring.gold-ordinary.recurring.gold,p.seatGrant);
 assert.equal(original.base.gold-ordinary.base.gold,p.seatGrant);
 assert.equal(original.total.gold-ordinary.total.gold,p.seatGrant);
 assert.deepEqual(cityManagementBaseIncome(s,seat),managed);
 assert.deepEqual(original.operations,ordinary.operations);
 s.campaign.diplomacy.contacts.cao=seat.id;
 seat.owner='yuan';
 assert.notEqual(fiscalSeat(s,'cao'),seat.id);
 assert.equal(grant('cao'),p.seatGrant);assert.equal(grant('yuan'),p.seatGrant);
 seat.owner='neutral';assert.equal(cityBaseIncome(s,seat).gold,0);
 seat.owner='cao';assert.equal(fiscalSeat(s,'cao'),seat.id);assert.equal(grant('cao'),p.seatGrant);
});

test('AI replenishment keeps food for existing soldiers and the next turn of new recruits',()=>{
 const s=newCampaign(417,'heroes-251'),c=s.cities.find(c=>c.id==='ye');
 c.units.forEach(u=>{u.troops=4000;u.wounded=0;});c.grain=2600;c.manpower=30000;c.drafted=0;
 const before=c.units.reduce((n,u)=>n+u.troops,0);manageStrategicEconomy(s);
 assert.ok(c.grain>=cityFoodReserve(s,c));assert.ok(c.units.reduce((n,u)=>n+u.troops,0)>=before);
});

test('autonomous recruitment rechecks rations at completion after grain is depleted',()=>{
 const s=newCampaign(417),c=s.cities.find(c=>c.id==='xuchang'),o=s.campaign.idle.find(o=>o.location===c.id&&o.faction==='cao');fundCities(s,50000);c.grain=20000;
 c.units.forEach(u=>{u.troops=1000;u.wounded=0;});for(const [k,d] of Object.entries(ACTIONS))if(d.direction==='military'&&k!=='recruit')c.domestic.cooldowns[k]=1000;
 assert.equal(assignDomestic(s,c.id,'military',o.unit.id),null);beginDomesticTurn(s);const a=assignmentFor(s,o.unit.id);assert.equal(a.action.key,'recruit');
 c.grain=cityFoodReserve(s,c);const before=c.units.reduce((n,u)=>n+u.troops,0),grain=c.grain;
 for(let i=0;i<12&&a.action;i++){finishDomesticDay(s);s.campaign.day++;}
 assert.equal(c.units.reduce((n,u)=>n+u.troops,0),before);assert.equal(c.grain,grain);assert.equal(c.domestic.reserved,0);
});

test('low food stops autonomous troop replenishment but not gathering unformed reserve resources',()=>{
 const s=newCampaign(417),c=s.cities.find(c=>c.id==='xuchang'),o=s.campaign.idle.find(o=>o.location===c.id&&o.faction==='cao');fundCities(s,50000);
 c.grain=cityFoodReserve(s,c);const a={cityId:c.id,direction:'military',officerId:o.unit.id,lastKey:null,failures:0};
 c.manpower=20000;assert.ok(!actionCandidates(s,a).some(x=>x.key==='recruit'||x.key==='urgent'));
 c.manpower=0;assert.ok(actionCandidates(s,a).some(x=>x.key==='recruit'));
});
