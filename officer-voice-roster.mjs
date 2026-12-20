// 配音身份与对局中的人物编号分开保存。每行是声音主键、姓名、性别、性格，
// 末尾可附同一人物在另一名册的完整身份。不同剧本的原始性格可以不同。
const roster=[
 // 首批已收录的十二人。
 ['cao','曹操',0,2,['s11-184','曹操',0,2]],
 ['person-636','刘备',0,3,['s11-140','刘备',0,2]],
 ['person-99','关羽',0,3,['s11-098','关羽',0,3]],
 ['person-433','张飞',0,4,['s11-432','张飞',0,4]],
 ['person-396','赵云',0,3,['s11-395','赵云',0,3]],
 ['person-290','诸葛亮',0,2,['s11-142','诸葛亮',0,2]],
 ['person-246','周瑜',0,2,['s11-245','周瑜',0,2]],
 ['person-226','司马懿',0,2,['s11-623','司马懿',0,2]],
 ['person-368','孙权',0,3,['s11-367','孙权',0,3]],
 ['person-661','吕布',0,4,['s11-126','吕布',0,4]],
 ['person-425','貂蝉',1,2],
 ['person-376','孙尚香',1,4],
 // 三国新增三十八人。
 ['jin','于禁',0,3,['s11-006','于禁',0,3]],
 ['shao','袁绍',0,3,['s11-018','袁绍',0,3]],
 ['person-61','贾诩',0,2,['s11-060','贾诩',0,2]],
 ['jia','郭嘉',0,2,['s11-063','郭嘉',0,2]],
 ['yuanxia','夏侯渊',0,3,['s11-078','夏侯渊',0,4]],
 ['dun','夏侯惇',0,4,['s11-085','夏侯惇',0,3]],
 ['person-119','甘宁',0,4,['s11-118','甘宁',0,3]],
 ['yan','颜良',0,4],
 ['person-125','魏延',0,4],
 ['person-137','姜维',0,3,['s11-136','姜维',0,3]],
 ['chu','许褚',0,4,['s11-144','许褚',0,4]],
 ['person-164','黄盖',0,3],
 ['person-186','黄忠',0,3,['s11-185','黄忠',0,3]],
 ['gao','高览',0,3],
 ['person-255','荀彧',0,2,['s11-254','荀彧',0,2]],
 ['yu','荀攸',0,2,['s11-259','荀攸',0,2]],
 ['person-264','钟会',0,2,['s11-263','钟会',0,4]],
 ['person-291','徐晃',0,2,['s11-290','徐晃',0,2]],
 ['person-294','徐庶',0,2],
 ['person-342','曹仁',0,3,['s11-341','曹仁',0,3]],
 ['ju','沮授',0,2],
 ['person-366','孙坚',0,3,['s11-150','孙坚',0,3]],
 ['person-371','孙策',0,4,['s11-370','孙策',0,4]],
 ['person-390','太史慈',0,3,['s11-389','太史慈',0,3]],
 ['person-404','张角',0,2],
 ['he','张郃',0,3,['s11-411','张郃',0,3]],
 ['liao','张辽',0,3,['s11-439','张辽',0,3]],
 ['person-472','典韦',0,3,['s11-471','典韦',0,4]],
 ['tian','田丰',0,3],
 ['person-482','邓艾',0,2,['s11-376','邓艾',0,3]],
 ['person-494','董卓',0,3,['s11-698','董卓',0,4]],
 ['person-516','马超',0,4,['s11-515','马超',0,4]],
 ['wen','文丑',0,4],
 ['person-557','法正',0,2,['s11-556','法正',0,2]],
 ['person-558','庞统',0,2,['s11-557','庞统',0,2]],
 ['person-603','陆逊',0,2,['s11-602','陆逊',0,2]],
 ['person-662','吕蒙',0,3,['s11-661','吕蒙',0,3]],
 ['person-668','鲁肃',0,2,['s11-667','鲁肃',0,1]],
 // 血色衣冠五十人。
 ['s11-000','齐小白',0,2],
 ['s11-001','管夷吾',0,3,['person-828','管夷吾',0,2]],
 ['s11-113','孙武',0,2],
 ['s11-050','吴起',0,3,['person-831','吴起',0,2]],
 ['s11-012','孙膑',0,2,['person-802','孙膑',0,2]],
 ['s11-071','白起',0,3,['person-806','白起',0,3]],
 ['s11-072','王翦',0,3,['person-809','王翦',0,3]],
 ['s11-040','李牧',0,3],
 ['s11-036','廉颇',0,3],
 ['s11-119','乐毅',0,3,['person-804','乐毅',0,3]],
 ['s11-062','商鞅',0,3],
 ['s11-073','嬴政',0,3,['person-807','赢政',0,2]],
 ['s11-077','蒙恬',0,2,['person-810','蒙恬',0,3]],
 ['s11-660','项籍',0,3,['person-811','项籍',0,3]],
 ['s11-635','刘邦',0,2,['person-814','刘邦',0,3]],
 ['s11-132','韩信',0,2,['person-816','韩信',0,2]],
 ['s11-289','张良',0,3,['person-815','张良',0,2]],
 ['s11-143','萧何',0,2,['person-832','萧何',0,2]],
 ['s11-137','陈平',0,2],
 ['s11-130','英布',0,4,['person-813','英布',0,4]],
 ['s11-131','彭越',0,3,['person-817','彭越',0,3]],
 ['s11-141','刘彻',0,3],
 ['s11-162','卫青',0,2],
 ['s11-164','霍去病',0,4,['person-818','霍去病',0,3]],
 ['s11-481','刘秀',0,3],
 ['s11-258','冉闵',0,4],
 ['s11-306','王猛',0,2],
 ['s11-116','谢安',0,2],
 ['s11-319','刘裕',0,3],
 ['s11-359','陈庆之',0,1,['person-820','陈庆之',0,2]],
 ['s11-428','高长恭',0,3,['person-821','高长恭',0,3]],
 ['s11-453','杨坚',0,2],
 ['s11-475','李世民',0,3],
 ['s11-485','李靖',0,3],
 ['s11-486','李绩',0,2,['person-822','李𪟝',0,2]],
 ['s11-487','秦琼',0,3,['person-823','秦琼',0,4]],
 ['s11-488','尉迟恭',0,3,['person-824','尉迟恭',0,3]],
 ['s11-491','薛仁贵',0,3],
 ['s11-424','武曌',1,3],
 ['s11-506','郭子仪',0,2],
 ['s11-560','李存孝',0,4],
 ['s11-225','赵匡胤',0,3],
 ['s11-653','岳飞',0,3,['person-825','岳飞',0,3]],
 ['s11-655','韩世忠',0,3],
 ['s11-365','朱元璋',0,3],
 ['s11-182','徐达',0,2],
 ['s11-198','常遇春',0,3],
 ['s11-681','戚继光',0,2],
 ['s11-692','郑成功',0,2,['person-827','郑成功',0,3]],
 ['s11-505','秦良玉',1,3,['person-826','秦良玉',1,2]],
];

export const NAMED_VOICE_ROSTER=roster.map(([id,name,sex,personality,other])=>({
 id,name,sex,personality,
 counterpart:other&&{id:other[0],name:other[1],sex:other[2],personality:other[3]}
}));
const byOfficer=new Map();
for(const speaker of NAMED_VOICE_ROSTER){
 byOfficer.set(speaker.id,{speaker:speaker.id,expected:speaker});
 if(speaker.counterpart)byOfficer.set(speaker.counterpart.id,{speaker:speaker.id,expected:speaker.counterpart});
}

export function namedVoiceId(officer){
 const row=byOfficer.get(officer.id);
 if(!row)return;
 const {expected}=row;
 if(officer.name===expected.name&&officer.sex===expected.sex&&officer.personality===expected.personality)return row.speaker;
}

// New packs are activated as a whole. The original twelve retain their 19-line catalog.
const events='start tactic order heal rout retreat victory defeat draw acknowledge march complete discovered recruit scout ruler-acknowledge ruler-complete ruler-discovered ruler-scout'.split(' ');
export const NAMED_VOICE_TAKES=[
 ...events,
 ...['acknowledge','ruler-acknowledge','complete','ruler-complete','start','tactic'].map(key=>key+'-alt'),
 ...['acknowledge','ruler-acknowledge','start','tactic'].map(key=>key+'-rare')
];

export function availableVoicePacks(library,originals){
 const packs=new Set();
 for(const {id} of NAMED_VOICE_ROSTER){
  if(Object.hasOwn(originals,id))continue;
  const takes=NAMED_VOICE_TAKES.map(key=>library['character-'+id+'-'+key]);
  if(takes.every(entry=>entry?.text.trim())&&new Set(takes.map(e=>e.sha256)).size===takes.length)packs.add(id);
 }
 return packs;
}
