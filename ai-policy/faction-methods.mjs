// Existing footholds shape a close choice. No scripted enemy, date, or
// bonus to admission, combat strength or resources. IDs follow the ruler
// across scenarios, not the faction slot or the controller.
const regions=new Map([
 ['cao',['兖予','豫州','司隶']],
 ['shao',['冀州','幽州','并州']],
 ['person-636',['荆北','荆南','益州']], // 刘备
 ['person-637',['荆北','荆南']], // 刘表
 ['person-625',['益州','南中']], // 刘璋
 ['person-518',['凉州','京兆']], // 马腾
 ...['person-366','person-371','person-368'].map(id=>[id,['扬州']]), // 孙坚、孙策、孙权
]);

export function regionalPreference(context,profile){
 const provinces=regions.get(profile.lordId);
 if(!provinces)return ()=>false;
 const front=new Set(context.territory.cities.filter(c=>provinces.includes(c.province)).map(c=>c.id));
 return g=>front.has(g.staging)&&front.has(g.targetCity);
}

// Hierarchical first-applicable selection. Scores order lawful alternatives
// within a method; existential threats and existing commitments come first.
export function selectFactionMethod({candidates,context}){
 const first=predicate=>candidates.find(predicate);
 const criticalCities=new Set(context.ownCities.filter(c=>c.shortages.grain>0||c.besieged).map(c=>c.id));
 for(const c of candidates)if(c.kind==='defend')criticalCities.add(c.targetCity);
 const independent=c=>c.kind==='capture'&&c.ready&&c.utility>=0&&!criticalCities.has(c.staging)&&!(c.requirements||[]).some(r=>criticalCities.has(r.cityId));
 return (first(independent)
  ||first(c=>c.kind==='defend')
  ||(context.critical&&first(c=>c.kind==='recover'))
  ||first(c=>c.kind==='capture'&&c.ready&&c.utility>=0)
  ||first(c=>c.kind==='peace')
  ||first(c=>c.kind==='capture'&&c.utility>=0)
  ||first(c=>['recover','develop'].includes(c.kind))
  ||candidates[0]).id;
}
