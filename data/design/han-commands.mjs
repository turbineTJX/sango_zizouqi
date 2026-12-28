// 黄巾开局把汉军合为一方。分镇是当地将领受命独领军政的机会。
// seats 依次为驻节候选，district 是可沿道路一并交接的郡县范围。
// first 为最早议定日。前线讨贼在先，边镇、州牧随后。具体时间是玩法取值。
export const HAN_COURT='force-30', YELLOW_TURBANS='force-29';
export const HAN_COMMANDS=[
 // 兖豫、河北三路。失去本营后只接受本已收复的邻近据点。
 ['cao',40,['chenliu','atlas-qiao','xuchang'],['atlas-qiao','chenliu','xuchang','town-12']],
 ['person-636',60,['town-3','atlas-zhongshan','town-5'],['town-3','atlas-zhongshan']],
 ['shao',80,['town-4','ye','town-5'],['town-4','atlas-leling','town-5','ye']],
 // 关陇与各州郡
 ['person-494',120,['town-18','town-20'],['town-18','town-20','town-21','atlas-longxi']],
 ['person-366',150,['town-32','town-33'],['town-32','town-33','atlas-baling','town-34','town-35']],
 ['person-181',180,['atlas-liucheng','atlas-feiru'],['atlas-feiru','town-2','town-1','atlas-pingguo']],
 ['person-518',240,['town-22','atlas-zhangye'],['atlas-zhangye','atlas-dunhuang','atlas-xiping']],
 ['person-485',300,['town-10','atlas-pengcheng'],['town-9','atlas-pengcheng','atlas-guangling']],
 ['person-17',360,['town-11','town-26','wan'],['town-26','atlas-hefei','atlas-zhongli']],
 ['person-438',450,['jinyang','atlas-pingyang'],['atlas-pingyang','atlas-pingcheng','atlas-lishi','atlas-changzi']],
 ['person-615',540,['town-40','town-38'],['town-38','town-39','town-36','atlas-fuling','town-41','town-42']],
 ['person-637',630,['town-30','town-31'],['town-29','town-31','town-28','atlas-wuchang','town-19']],
 ['person-643',720,['town-23','atlas-yuzhang'],['town-27','atlas-jingkou','atlas-xunyang','atlas-yuzhang']],
 ['person-51',810,['town-25','town-24'],['town-24','atlas-houguan','atlas-linchuan']],
].map(([leader,first,seats,district])=>({leader,first,seats,district}));
export const HAN_MANDATE={
 lastDay:1620, // 中平末年以后不再封发新镇
 truceEnd:1800, // 各镇与朝廷的讨贼之约有期限，可依外交规则解除
 minimumMainCities:3,minimumTroops:1000,minimumGrain:1000,
};
