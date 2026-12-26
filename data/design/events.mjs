// Each eligible city rolls once. The position within a band determines
// severity without consuming another work or outcome roll.
export const CITY_EVENTS=Object.freeze({
 master:{name:'名匠来访',action:'master',chance:.08,days:20},
 disaster:{name:'田间灾情',action:'harvest',chance:.06,days:20,minShare:.35,maxShare:.75,limit:2400},
 mold:{name:'仓储霉变',action:'store',chance:.06,days:15,minShare:.04,maxShare:.12,limit:2400,fullRiskAt:.8,minimumStock:3000},
 capture:{name:'缴获器械',action:'imitate',days:31}
});
