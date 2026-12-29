// Values describe this game's interpretation, not measurements of historical
// people. Keys are stable library IDs. Unlisted characters use the same scale.
//                           进取  尊汉  重情
export const STRATEGY_PROFILES=Object.freeze({
 cao:                     [94,54,65],
 shao:                    [79,57,68],
 'person-636':            [78,98,98], // 刘备
 'person-366':            [87,76,83], // 孙坚
 'person-371':            [97,45,78], // 孙策
 'person-368':            [68,37,64], // 孙权
 'person-92':             [53,93,71], // 何进
 'person-404':            [88, 0,76], // 张角
 'person-494':            [96,12,41], // 董卓
 'person-17':             [91, 6,38], // 袁术
 'person-637':            [31,79,66], // 刘表
 'person-615':            [56,48,69], // 刘焉
 'person-625':            [20,64,65], // 刘璋
 'person-181':            [85,51,52], // 公孙瓒
 'person-518':            [63,66,75], // 马腾
 'person-661':            [96,24,16], // 吕布
 'person-226':            [90,50,26], // 司马懿
 'person-485':            [23,75,63], // 陶谦
 'person-99':             [77,94,99], // 关羽
 'person-433':            [93,86,97], // 张飞
 'person-255':            [52,98,87], // 荀彧
 'person-290':            [64,97,97], // 诸葛亮
 'person-396':            [65,85,92], // 赵云
});
export const HAN_LOYALISTS=new Set([26,190,250,277,492,619,670,123,191,117,467,164,356].map(n=>'person-'+n));
export const HAN_REBELS=new Set([436,441,510,437,59,640,140,101,399,160,172,115,379,414,463,500,403].map(n=>'person-'+n));
