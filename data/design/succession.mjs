import {regionalOfficerId as local} from './han-regional.mjs';
// Kinship follows the catalogue's parent links. The common biographies also
// identify relatives whose shared ancestors do not have an officer record.
export const MERIT_SHORTLIST=5;
export const KIN_GROUPS=[
 ['cao','person-337','person-338','person-342','person-332','person-341'],
 ['shao','person-17','person-10','person-11'],
 ['person-366','person-378','person-374','person-380',local(105),local(106),local(116)],['person-404','person-436','person-441'],
 ['person-494','person-499'],['person-443','person-397'],
 ['person-177','person-181','person-184'],['person-518','person-513'],
 ['person-226','person-231','person-234'],['person-283','person-284','person-289','person-290'],
 ['person-632','person-643'],['person-637','person-635'],['person-415','person-416'],
 ['dun','yuanxia','person-84','person-85'],['person-251','person-252'],
 ['person-26','person-49'],['person-54','person-55'],['person-102','person-103'],
 ['person-106','person-107'],['person-161','person-162'],['person-163','person-210'],
 ['person-196','person-199'],['person-215','person-221'],
 ['person-217','person-218','person-219','person-220'],['person-239','person-240'],
 ['person-249','person-391'],['person-255','person-259','yu'],['person-273','person-279'],
 ['person-298','person-303'],['person-305','person-306'],['person-470','person-471'],
 ['person-512','person-520'],['person-532','person-533','person-534'],
 ['person-569','person-572'],['person-585','person-589'],['person-600','person-602','person-603',local(112)],
 ['person-657','person-658'],['person-474','person-475'],
 ['person-486','person-571'],['person-538','person-541'],['person-707','person-144'],
 ['person-53','person-92'],['person-165','person-169'],
 ['person-247','person-248'],['person-141','person-712'],['person-360','person-375'],
 [local(96),local(100)],
 [local(41),'person-361'],[local(46),'person-590'],[local(102),'person-47'],[local(117),'person-565']
];
// Shared parents who are not themselves in the roster. A broader clan can
// contain several sibling sets. In particular Zhuge Dan is not Liang's brother.
export const SIBLING_GROUPS=[
 [54,55],[84,85],[102,103],[106,107],[161,162],[177,181],[196,199],
 [217,219],[218,220],[226,231,234],[239,240],[249,391],[255,259],[267,388],
 [283,284,290],[298,303],[305,306],[338,342],[365,377],[366,378],
 [397,443],[404,436,441],[470,471],[494,499],[512,520],[532,533,534],
 [569,572],[585,589],[632,643],[657,658]
].map(group=>group.map(id=>'person-'+id)).concat([
 [local(7),local(8)],[local(59),'person-431'],[local(105),local(106)],
 [local(112),'person-603'],[local(125),local(126)]
]);
// These biographies identify a grandfather but the middle generation is absent.
export const PATERNAL_GRANDFATHER={'person-351':'person-348','person-373':'person-364'};
export const BIRTH_MOTHER={
 [local(51)]:[null,local(55)],'person-387':[null,local(117)],
 // The four sons of Lady Wu are her younger sister's nephews.
 ...Object.fromEntries([364,368,371,383].map(id=>['person-'+id,['person-199',null]]))
};
export const ADOPTIVE_FATHER={
 'person-641':'person-636','person-122':'person-99','person-251':'person-252',
 'person-350':'person-329','person-88':'dun','person-282':'person-290'
};
// Each correction applies only to the original relationship in the catalogue.
// Niu Fu is a son-in-law. Qiao Xuan's biography distinguishes him from Qiao Guolao.
export const BIRTH_FATHER={
 'person-134':['person-494',null],'person-425':['person-26',null],
 'person-267':['person-712',null],'person-388':['person-712',null],
 'person-9':[null,local(31)],'person-365':[null,local(107)],'person-377':[null,local(107)],
 'person-641':['person-636',null],'person-122':['person-99',null],
 'person-251':['person-252',null],'person-350':['person-329',null],
 'person-88':['dun','yuanxia'],
 [local(6)]:[null,'person-501'], 'person-502':[null,local(6)], 'person-505':[null,local(28)],
 [local(15)]:[null,'person-556'],[local(19)]:[null,'person-670'],[local(49)]:[null,local(50)],
 [local(107)]:[null,local(105)],[local(108)]:[null,'person-378'],[local(109)]:[null,'person-212'],
 [local(118)]:[null,'person-252'],[local(119)]:[null,'person-251'],[local(120)]:[null,'person-459'],
 [local(121)]:[null,'person-268'],[local(127)]:[null,local(125)],
 'person-700':[null,'person-701'],'person-702':[null,'person-701'],'person-703':[null,'person-701']
};
export const CAPTIVE_TERMS=Object.freeze({visitGold:100,loyalty:75,defeatedBonus:25});
