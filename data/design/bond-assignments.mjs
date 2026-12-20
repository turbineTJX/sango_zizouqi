import {OFFICER_DESIGNS} from './officers.mjs';

// Roster groups give the maximum at level ten, in order of one, two and three points.
// The first point is already visible on recruitment. No one needs a second bond.
const holders={
  bondPeach:[
    ['person-99','person-433','person-636'],
    [],
    []],
  bondSwift:[
    ['person-107','person-128','person-174','person-177','person-182','person-184','person-254','person-334',
     'person-508','person-517'],
    ['person-204','person-332','person-338','person-339','person-399','person-416','liao','person-513',
     'person-516','person-609','person-661'],
    ['person-181']],
  bondSong:[
    ['person-3','person-13','person-18','person-51','person-52','person-61','person-89','person-100',
     'person-123','person-226','person-290','person-381','person-411','person-533','person-637'],
    ['person-17','shao','person-21','person-34','person-212','person-246','person-267','person-301',
     'person-367','person-388','person-420','person-487','person-646'],
    ['cao']],
  bondCrusher:[
    ['person-1','person-8','person-24','person-27','person-40','person-45','person-56','person-59',
     'person-63','person-65','person-67','person-78','person-80','person-85','person-142','person-156',
     'person-162','person-163','person-196','person-206','person-210','person-275','person-313','person-324',
     'person-343','person-349','person-395','person-398','person-409','person-465','person-507','person-530',
     'person-552','person-560','person-573','person-580','person-635','person-645','person-658'],
    ['person-15','person-66','person-87','person-96','person-101','person-119','person-126','person-242',
     'person-291','person-528','person-536','person-651'],
    []],
  bondEscort:[
    ['person-6','person-9','person-10','person-20','person-22','person-35','person-36','person-37',
     'person-47','person-50','person-57','person-60','person-62','person-81','person-82','person-83',
     'person-90','person-111','person-131','person-135','person-151','person-158','person-179','person-185',
     'person-188','person-200','person-201','person-202','person-207','person-215','person-227','person-245',
     'person-257','person-258','person-259','person-265','person-269','person-270','person-274','person-279',
     'person-281','person-299','person-305','person-306','person-307','person-319','person-320','person-340',
     'person-346','person-348','person-363','person-387','person-401','person-402','person-406','person-417',
     'person-419','person-421','person-434','person-448','person-450','person-452','person-458','person-461',
     'person-468','person-469','person-479','person-483','person-484','person-493','person-505','person-521',
     'person-524','person-532','person-538','person-541','person-553','person-554','person-563','person-565',
     'person-576','person-579','person-583','person-585','person-590','person-600','person-602','person-611',
     'person-613','person-623','person-626','person-653','person-664','person-666','person-669','person-706',
     'person-707','person-709','person-710','person-712','person-730','person-731','person-763','person-802',
     'person-803','person-805','person-807','person-808','person-812','person-815','person-832'],
    ['jin','person-25','person-43','person-77','chu','person-152','person-170','person-243',
     'person-337','person-342','person-356','person-396','person-457','person-472','person-559','person-652'],
    ['person-668']],
};
export const BOND_IDS=Object.keys(holders);
export const BOND_ASSIGNMENTS=Object.fromEntries(Object.keys(OFFICER_DESIGNS).map(id=>[id,{}]));
for(const [key,groups] of Object.entries(holders))groups.forEach((people,i)=>{
  for(const id of people)BOND_ASSIGNMENTS[id][key]=i+1;
});
