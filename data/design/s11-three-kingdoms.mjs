// 血色衣冠的三国同期人物。counterpart 仅对照身份及配音，数值和能力均在本表独立指定。
// 五维顺序为统率、武力、智力、政治、魅力。招式按枪、戟、骑、弓、白马、走舸、艨艟，沿用同剧本的格号。
// 数值只用于制作开局，读档和玩家修改的副本始终以各自的武将快照为准。
export const S11_THREE_KINGDOMS=new Map();
function person(key,counterpart,family,ratings,slots,bonds,{trait,order,upgrade}={}){
 const [leadership,force,intellect,politics,charm]=ratings;
 if(S11_THREE_KINGDOMS.has(key)||ratings.length!==5||!ratings.every(v=>Number.isInteger(v)&&v>0&&v<=100))
  throw Error('历代五维配置错误 '+key);
 S11_THREE_KINGDOMS.set(key,{counterpart,family,ratings:{leadership,force,intellect,politics,charm},slots,bonds,trait,order,upgrade});
}

// 魏。曹操可经营屯田、坐镇中军。选张辽领骑、曹仁守城或双荀接应，各占正常的首发位。
person('184曹操','cao','cavalry',[82,62,79,81,75],'14 24 145 25 24 15 1',{bondWarlord:2,bondRider:1},{trait:'armyFarm',order:'fortify'});
person('439张辽','liao','cavalry',[74,81,49,42,50],'12 1 152 3 35 1 1',{bondRider:1,bondAmbush:1},{order:'swift',upgrade:'rush'});
person('341曹仁','person-342','halberd',[68,73,41,43,53],'1 241 3 3 3 1 1',{bondFortress:1,bondHalberd:1},{trait:'defenseDrill',order:'fortify',upgrade:'raiseShield'});
person('290徐晃','person-291','halberd',[72,72,47,38,51],'1 163 4 1 1 1 1',{bondHalberd:1},{upgrade:'encircle'});
person('6于禁','jin','spear',[62,64,37,47,38],'14 2 4 5 4 1 1',{bondSpear:1},{trait:'defenseDrill'});
person('69乐进','person-70','spear',[60,75,33,29,45],'25 1 1 3 3 1 1',{bondSpear:1,bondSiege:1},{upgrade:'spearThrust'});
person('78夏侯渊','yuanxia','archer',[65,73,28,31,41],'2 1 15 23 23 2 1',{bondArcher:1},{trait:'forcedMarch',order:'swift'});
person('85夏侯惇','dun','spear',[54,71,44,60,60],'13 2 3 5 4 1 1',{bondSpear:1},{trait:'armyFarm'});
person('144许褚','chu','spear',[46,83,15,15,37],'13 2 3 1 1 1 1',{bondTiger:1},{upgrade:'phalanx'});
person('471典韦','person-472','halberd',[43,85,12,10,28],'3 12 3 1 1 1 1',{bondTiger:1},{upgrade:'cleave'});
person('254荀彧','person-255','halberd',[29,19,84,84,85],'4 24 4 5 4 5 1',{bondMinister:1},{trait:'provision',order:'heal'});
person('259荀攸','yu','spear',[36,20,84,71,70],'64 5 5 65 5 6 6',{bondStrategist:1,bondAmbush:1},{order:'sowDiscord'});
person('63郭嘉','jia','archer',[16,5,82,48,52],'6 5 5 64 5 6 6',{bondScheme:1,bondStrategist:1},{order:'reinforce',upgrade:'silencePlan'});
person('339曹植','person-340','halberd',[22,26,72,53,56],'4 4 4 5 4 5 1',{},{trait:'steadyResearch'});
person('347曹丕','person-348','archer',[46,56,64,71,54],'4 4 4 25 2 5 1',{bondWarlord:1},{trait:'taxOrder'});

// 蜀。以攻守搭配和撤退掩护见长。黄忠、马超分别要再找弓将、骑将才能起档。
person('140刘备','person-636','halberd',[65,62,58,65,89],'4 24 4 5 4 5 1',{bondEscape:1,bondWarlord:1},{trait:'recruiter',order:'shareIntent'});
person('142诸葛亮','person-290','archer',[76,34,89,94,86],'64 46 4 654 6 65 6',{bondEngineer:1,bondStrategist:1,bondMinister:1},{trait:'steadyResearch',order:'disrupt',upgrade:'discern'});
person('98关羽','person-99','halberd',[70,90,44,29,70],'21 136 12 2 2 13 12',{bondFleet:1,bondMight:1},{order:'disrupt',upgrade:'splitArmor'});
person('432张飞','person-433','spear',[64,88,35,25,40],'32 13 1 1 1 1 1',{bondMight:1,bondDuel:1},{order:'fortify',upgrade:'warCry'});
person('395赵云','person-396','archer',[59,82,50,45,64],'4 2 34 23 34 1 1',{bondTiger:1,bondEscape:1},{upgrade:'assist'});
person('515马超','person-516','cavalry',[56,81,23,9,37],'2 1 12 1 1 1 1',{bondRider:1},{upgrade:'rush'});
person('185黄忠','person-186','archer',[54,79,34,32,44],'1 1 3 23 23 2 1',{bondArcher:1},{upgrade:'snipe'});
person('557庞统','person-558','spear',[42,34,76,56,62],'6 5 5 64 5 4 4',{bondScheme:1,bondWind:1},{order:'sowDiscord'});
person('556法正','person-557','spear',[38,29,78,50,34],'6 5 5 6 5 6 6',{bondScheme:1},{order:'disrupt'});

// 吴。水军和火攻依靠分工。陆战保留孙氏父子的冲阵、周瑜的火计，船招留给水上。
person('367孙权','person-368','spear',[56,61,69,78,68],'4 2 4 5 4 15 1',{bondWarlord:1},{trait:'recruiter',order:'fortify'});
person('150孙坚','person-366','spear',[67,73,43,42,50],'235 1 1 2 2 1 12',{bondSpear:1,bondVanguard:1},{order:'swift',upgrade:'warCry'});
person('370孙策','person-371','spear',[72,79,49,44,77],'253 1 1 2 2 13 12',{bondVanguard:1,bondDuel:1},{order:'reinforce',upgrade:'spearThrust'});
person('245周瑜','person-246','archer',[80,54,82,59,80],'6 25 4 46 6 146 14',{bondFleet:2,bondWind:1},{order:'fireSignal',upgrade:'wildfire'});
person('602陆逊','person-603','halberd',[79,45,80,72,71],'16 245 4 46 6 14 46',{bondFleet:1,bondWind:1},{order:'zhou-redcliffs',upgrade:'rampart'});
person('661吕蒙','person-662','spear',[70,70,71,43,68],'26 16 4 3 3 13 153',{bondFleet:1,bondAmbush:1},{trait:'trailblazer',upgrade:'navalRam'});
person('600陆抗','person-601','halberd',[73,52,71,64,62],'1 24 4 3 3 15 1',{bondHalberd:1},{order:'holdFirm'});
person('667鲁肃','person-668','archer',[48,52,74,72,72],'4 2 4 5 4 15 1',{bondDebate:1},{trait:'mediator',order:'heal'});

// 晋与汉末。杜预、王濬侧重器械和水路，司马懿守势反击。
person('623司马懿','person-226','halberd',[77,51,82,75,53],'16 245 45 36 35 1 1',{bondStrategist:1,bondAmbush:1,bondFortress:1},{order:'holdFirm',upgrade:'rampart'});
person('227司马炎','person-227','cavalry',[36,39,55,72,72],'4 4 4 5 4 5 1',{bondWarlord:1});
person('501杜预','person-502','archer',[66,23,75,74,66],'1 24 4 35 3 15 1',{bondArcher:1},{trait:'architect',order:'heal',upgrade:'bombard'});
person('37王濬','person-38','archer',[70,59,54,50,49],'4 2 4 4 2 14 14',{bondFleet:1,bondSiege:1},{upgrade:'broadside'});
person('228王浑','person-33','halberd',[69,52,55,61,58],'1 12 4 3 3 13 1',{bondRelief:1});
person('8卫瓘','person-9','archer',[37,14,69,65,38],'4 5 4 6 4 5 1',{bondSiege:1});
person('401张华','person-402','halberd',[30,19,70,68,64],'4 4 4 5 4 5 1',{},{trait:'relayCargo'});
person('577羊祜','person-578','halberd',[60,26,76,70,83],'4 24 4 35 3 15 1',{bondFleet:1},{order:'fortify'});
person('189皇甫嵩','person-190','spear',[68,57,52,51,64],'15 2 4 4 4 4 4',{bondVeteran:1,bondSpear:1},{order:'zhou-redcliffs'});

// 本篇在野人物。求贤所得多半只补一个环节，任职、搭档与装备仍影响用途。
person('126吕布','person-661','cavalry',[54,93,23,15,26],'2 1 123 2 2 1 1',{bondMight:2,bondRider:1},{upgrade:'pursuitCut'});
person('136姜维','person-137','spear',[66,67,64,44,47],'125 2 4 3 3 1 1',{bondSpear:1,bondRelief:1},{order:'swift',upgrade:'advanceOrder'});
person('118甘宁','person-119','spear',[60,81,39,19,35],'23 1 1 1 1 13 15',{bondFleet:1,bondAmbush:1},{upgrade:'navalRam'});
person('376邓艾','person-482','spear',[75,64,69,58,44],'56 14 5 3 5 1 1',{bondTerrain:1,bondSpear:1},{trait:'forcedMarch',order:'reinforce'});
person('389太史慈','person-390','cavalry',[56,79,37,43,60],'2 1 13 23 23 1 1',{bondArcher:1},{upgrade:'horseShot'});
person('60贾诩','person-61','cavalry',[39,34,83,63,44],'6 5 5 6 5 6 6',{bondPoison:2},{order:'sowDiscord'});
person('18袁绍','shao','archer',[63,54,51,59,70],'4 4 4 15 1 1 1',{bondWarlord:1},{order:'fortify'});
person('698董卓','person-494','cavalry',[52,69,35,13,24],'3 1 12 1 1 1 1',{bondWarlord:1});
person('262蒋琬','person-263','archer',[42,18,59,69,61],'4 4 4 5 4 5 1',{},{trait:'relayCargo'});
person('263钟会','person-264','archer',[54,46,70,59,40],'6 5 4 36 3 6 6',{bondSiege:1},{order:'disrupt'});
person('282诸葛恪','person-281','halberd',[56,41,67,50,29],'6 25 4 4 4 14 4',{bondWind:1});
person('338满宠','person-567','halberd',[65,54,66,58,64],'1 24 3 3 3 1 1',{bondHalberd:1},{trait:'wallRepair',order:'fortify'});
person('411张郃','he','halberd',[68,69,49,39,55],'2 16 15 3 3 1 1',{bondRelief:1});
person('419张昭','person-420','spear',[40,10,60,74,53],'4 4 4 5 4 5 1',{bondMinister:1},{trait:'merchantReach'});
person('528费禕','person-529','halberd',[42,20,62,68,57],'4 4 4 5 4 5 1',{},{trait:'recruiter'});
person('669卢植','person-670','archer',[57,42,65,69,71],'1 2 4 35 3 1 1',{bondArcher:1},{order:'heal'});
