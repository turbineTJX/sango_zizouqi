import {withCitySupplyQueries} from './city-logistics.mjs';
import {withServingPeopleQueries} from './serving-people.mjs';
import {withReadQueries} from './read-query-scope.mjs';

let budgetQueryScope=null;
export function withCityBudgetQueries(evaluate){
 if(budgetQueryScope)return evaluate();budgetQueryScope={cities:new WeakMap(),forecasts:new WeakMap(),nextForecast:0};
 try{return evaluate();}finally{budgetQueryScope=null;}
}
export function cachedBudget(s,c,kind,key,evaluate){
 if(!budgetQueryScope)return evaluate();
 let cities=budgetQueryScope.cities.get(s);if(!cities){cities=new WeakMap();budgetQueryScope.cities.set(s,cities);}
 let values=cities.get(c);if(!values){values=new Map();cities.set(c,values);}
 const cacheKey=kind+key;if(!values.has(cacheKey))values.set(cacheKey,evaluate());
 // Summaries are flat records. Orders retain their original read-only source
 // references, just as the uncached filter does; containers remain detached.
 return Object.fromEntries(Object.entries(values.get(cacheKey)).map(([name,value])=>[name,Array.isArray(value)?[...value]:value&&typeof value==='object'?{...value}:value]));
}
export function cachedCityBudget(s,c,{supplies,supplyForecast,includeWork,workPolicy},evaluate){
 // Supply forecasts can be caller-provided counterfactuals. Their object
 // identities are part of the query key, rather than just the city's id.
 if(!budgetQueryScope)return evaluate();
 const roots=budgetQueryScope.forecasts;
 let bySupplies=roots.get(supplies);if(!bySupplies){bySupplies=new WeakMap();roots.set(supplies,bySupplies);}
 let token=bySupplies.get(supplyForecast);if(token===undefined){token=++budgetQueryScope.nextForecast;bySupplies.set(supplyForecast,token);}
 return cachedBudget(s,c,'budget',JSON.stringify([includeWork,workPolicy,token]),evaluate);
}
let candidateQueryScope=null;
export function withDomesticCandidateQueries(evaluate){
 if(candidateQueryScope)return evaluate();candidateQueryScope=new WeakMap();
 try{return evaluate();}finally{candidateQueryScope=null;}
}
export function cachedCandidates(s,assignment,options,evaluate){
 if(!candidateQueryScope)return withPlanningQueries(s,()=>cachedCandidates(s,assignment,options,evaluate));
 let cache=candidateQueryScope.get(s);if(!cache){cache={actual:new Set(s.campaign.domestic.assignments),values:new Map()};candidateQueryScope.set(s,cache);}
 // Real assignments exclude their own pending action by identity. A synthetic
 // candidate with the same fields must not inherit that exclusion.
 const key=JSON.stringify([assignment,options,cache.actual.has(assignment)]);
 if(!cache.values.has(key))cache.values.set(key,withCitySupplyQueries(s,evaluate));
 return cache.values.get(key).map(pick=>({...pick}));
}
// Only synchronous, read-only candidate comparison belongs here. All derived
// indexes expire before the chosen command changes people, stock or orders.
export function withPlanningQueries(s,evaluate){
 return withReadQueries(()=>withCityBudgetQueries(()=>withDomesticCandidateQueries(()=>withServingPeopleQueries(()=>withCitySupplyQueries(s,evaluate)))));
}
