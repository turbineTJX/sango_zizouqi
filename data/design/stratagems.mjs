import {cooldownSteps} from '../../skill-time.mjs';
import {COMMAND_CHANGES} from './battle-branches.mjs';
export const STRATAGEM_DESIGNS = {
  "fortify": {
    "name": "金城汤池",
    "group": "support",
    "cost": 1,
    "duration": 16,
    "cooldown": 28,
    "description": "圆形半径2格。中心和相邻友军获得兵力上限45%的护盾，外圈为18%，均按施放者统率和智力折算。持续2天，同源护盾不叠加。",
    "side": 0,
    "effect": "shield",
    "icon": "home",
    "scope": {
      "shape": "circle",
      "radius": 2
    },
    "baseStrength": 0.45,
    "outerStrength": 0.18,
    "roster": [
      "shao",
      "person-368",
      "person-637",
      "person-567",
      "person-180",
      "person-289",
      "person-424",
      "person-456",
      "person-556",
      "person-636",
      "person-578",
      "person-304",
      "person-436",
      "person-569",
      "person-68",
      "person-69",
      "person-247",
      "person-155",
      "person-547",
      "jin",
      "person-610",
      "person-659",
      "person-487",
      "person-163",
      "cao",
      "person-420"
    ],
    "weights": {
      "leadership": 0.7,
      "intellect": 0.3
    },
    "scaling": "strength",
    "ai": "shield"
  },
  "heal": {
    "name": "抚军安众",
    "group": "support",
    "cost": 1,
    "duration": 0,
    "cooldown": 24,
    "description": "圆形半径2格。每队立即救回本场可救伤兵的75%，单次上限为该队兵力上限的40%。两项基准按施放者统率与智力折算。实际救回伤兵的部队同时扑灭身上的灼烧，地面火场仍在。",
    "side": 0,
    "effect": "heal",
    "icon": "home",
    "scope": {
      "shape": "circle",
      "radius": 2
    },
    "baseStrength": 0.4,
    "woundedRecovery": 0.75,
    "roster": [
      "person-668",
      "person-255",
      "person-263",
      "person-443",
      "person-35",
      "person-294",
      "person-462",
      "person-502",
      "person-20",
      "person-152",
      "person-670",
      "yu",
      "person-529",
      "person-22",
      "person-411",
      "person-107",
      "person-438"
    ],
    "weights": {
      "leadership": 0.3,
      "intellect": 0.7
    },
    "scaling": "strength",
    "ai": "heal"
  },
  "cleanse": {
    "name": "整军肃阵",
    "group": "support",
    "cost": 1,
    "duration": 0,
    "cooldown": 20,
    "description": "圆形半径2格；驱散选区内友军全部战斗异常，保留缺粮；范围内所有可受影响的友军均获得坚定，包括尚无异常者，基准持续1天，按施放者统率与智力折算；不缩短已有更长坚定",
    "side": 0,
    "effect": "cleanse",
    "icon": "home",
    "scope": {
      "shape": "circle",
      "radius": 2
    },
    "resolve": 8,
    "roster": [
      "person-290",
      "person-294",
      "person-462",
      "person-502",
      "person-20",
      "person-152",
      "person-670"
    ],
    "weights": {
      "leadership": 0.3,
      "intellect": 0.7
    },
    "scaling": "resolve",
    "ai": "cleanse"
  },
  "invincible": {
    "name": "众志成城",
    "group": "support",
    "cost": 1,
    "duration": 6,
    "cooldown": 48,
    "description": "圆形半径2格；选区内在场友军获得军阵无敌，持续1天；免疫直接、持续、分担和传导伤害，仍可行动；不驱散控制，不免除缺粮与主动代价",
    "side": 0,
    "effect": "invincible",
    "icon": "home",
    "scope": {
      "shape": "circle",
      "radius": 2
    },
    "roster": [
      "person-636",
      "person-578",
      "person-304",
      "person-436",
      "person-569"
    ],
    "weights": {
      "leadership": 0.7,
      "intellect": 0.3
    },
    "scaling": "duration",
    "ai": "invincible"
  },
  "ambush": {
    "name": "瞒天过海",
    "group": "support",
    "cost": 1,
    "duration": 12,
    "cooldown": 36,
    "description": "圆形半径2格；选区内在场友军获得伏兵，基准持续2天，按施放者统率与智力折算；沿共同伏兵规则潜行、接敌首击并使目标混乱1天；攻击或受伤显形，洞察可识破",
    "side": 0,
    "effect": "ambush",
    "icon": "home",
    "scope": {
      "shape": "circle",
      "radius": 2
    },
    "roster": [
      "person-61",
      "person-557",
      "person-447",
      "person-54",
      "person-146",
      "person-553",
      "person-110",
      "person-239",
      "person-475"
    ],
    "weights": {
      "leadership": 0.3,
      "intellect": 0.7
    },
    "scaling": "duration",
    "ai": "ambush"
  },
  "disrupt": {
    "name": "攻心乱敌",
    "group": "control",
    "cost": 1,
    "duration": 4,
    "cooldown": 40,
    "description": "圆形半径2格；选区内敌军眩晕，持续1天；停止移动、普攻、反击、战法及拦截，立即打断待结算战法；受坚定保护时免疫",
    "side": 1,
    "effect": "stun",
    "icon": "wind",
    "scope": {
      "shape": "circle",
      "radius": 2
    },
    "roster": [
      "person-558",
      "tian",
      "person-642",
      "person-55",
      "person-61",
      "person-557",
      "person-447",
      "person-54",
      "person-146",
      "person-553",
      "person-110",
      "person-475",
      "person-226",
      "person-601",
      "ju",
      "person-520",
      "person-167",
      "person-478",
      "person-264",
      "person-662",
      "person-290",
      "person-281",
      "person-228",
      "person-269",
      "person-283"
    ],
    "weights": {
      "leadership": 0.3,
      "intellect": 0.7
    },
    "scaling": "duration",
    "ai": "stun"
  },
  "ward": {
    "name": "临敌不乱",
    "group": "support",
    "cost": 1,
    "duration": 12,
    "cooldown": 48,
    "description": "圆形半径2格；选区内友军获得魔免，持续1天；驱散战斗异常，仅承受物理普攻；不免除缺粮或主动代价",
    "side": 0,
    "effect": "magicImmunity",
    "icon": "home",
    "scope": {
      "shape": "circle",
      "radius": 2
    },
    "roster": [
      "person-226",
      "person-601",
      "ju",
      "person-520",
      "person-167",
      "person-478"
    ],
    "weights": {
      "leadership": 0.7,
      "intellect": 0.3
    },
    "scaling": "duration",
    "ai": "magicImmunity"
  },
  "cao-wuchao": {
    "name": "号令如山",
    "group": "support",
    "cost": 1,
    "duration": 0,
    "description": "我军在场各队获得魔免：解除并免疫所有战斗异常，仅承受物理普攻伤害；免疫战法、谋略普攻及持续与传导伤害。按自身军纪与施放者统智持续1至3天；不影响缺粮与主动代价",
    "side": 0,
    "icon": "wind",
    "effect": "magicImmunity",
    "history": "名称取曹操统军意象；按部队军纪持续的全军防护为玩法机制，不对应史实中的超自然能力。",
    "source": "https://zh.wikisource.org/zh/三國志/卷01",
    "scope": {
      "shape": "army"
    },
    "disciplineDuration": {
      "base": 6,
      "per": 25,
      "max": 16
    },
    "cooldown": 56,
    "weights": {
      "leadership": 0.7,
      "intellect": 0.3
    },
    "scaling": "disciplineDuration",
    "roster": [
      "cao",
      "person-420"
    ],
    "ai": "magicImmunity"
  },
  "zhou-redcliffs": {
    "name": "火烧连营",
    "openGroundFactor": 0.5,
    "group": "control",
    "cost": 1,
    "duration": 16,
    "description": "矩形4×3格，可旋转。按我军在场谋略威力生成基准160%总火势，以全部可受影响的在场敌军数量分摊。选区内已有灼烧或眩晕的部队承受完整火势，其余承受一半。灼烧2天，对舰船火势提高25%，可扑火、护盾吸收",
    "side": 1,
    "icon": "wind",
    "effect": "firestorm",
    "shipFireBonus": 0.25,
    "history": "《三国志·周瑜传》：采纳黄盖火攻之议，组织赤壁水战；并非诸葛亮借东风。",
    "source": "https://zh.wikisource.org/zh/三國志/卷54",
    "scope": {
      "shape": "rectangle",
      "width": 4,
      "height": 3
    },
    "cooldown": 40,
    "baseStrength": 1.6,
    "weights": {
      "leadership": 0.3,
      "intellect": 0.7
    },
    "scaling": "strength",
    "roster": [
      "person-246",
      "person-603",
      "person-190",
      "person-605",
      "person-404"
    ],
    "ai": "firestorm"
  },
  "zhuge-eight": {
    "name": "奇阵困敌",
    "group": "control",
    "cost": 1,
    "duration": 24,
    "description": "每场限一次；在选定位置布置半径2格的奇阵，基准持续3天，持续时间按施放者统率与智力折算。布阵后首次行动前及此后每隔1天，范围内敌军各有100÷（100＋自身当前军纪）的概率陷入一种随机异常，概率最低10%、最高60%。异常为混乱、封技、失阵、迟滞、疲弱或破甲，持续1天；遵守免疫和控制保护，不重复附加已有异常。可提前布置在空地。",
    "side": 1,
    "icon": "wind",
    "effect": "eightFormation",
    "history": "《三国志·诸葛亮传》记载推演兵法、作八阵图；区域迷阵与随机异常为玩法演绎，不作为史实能力。 名称采用通用阵地意象；诸葛恪持有为谋划定位的游戏化分配，不声称其掌握诸葛亮八阵图。",
    "source": "https://zh.wikisource.org/zh/三國志/卷35",
    "scope": {
      "shape": "circle",
      "radius": 2
    },
    "maxUses": 1,
    "zone": {
      "statusSteps": 3,
      "chanceScale": 100,
      "minChance": 0.1,
      "maxChance": 0.6,
      "statuses": [
        "confuse",
        "seal",
        "disrupted",
        "slow",
        "weaken",
        "armorBreak"
      ]
    },
    "cooldown": 96,
    "weights": {
      "leadership": 0.3,
      "intellect": 0.7
    },
    "scaling": "duration",
    "roster": [
      "person-290",
      "person-281"
    ],
    "ai": "eightFormation"
  },
  "reinforce": {
    "name": "奇兵突入",
    "group": "support",
    "cost": 1,
    "duration": 0,
    "cooldown": 96,
    "maxUses": 1,
    "description": "每方每场一次。可突破通常上场人数和补位封锁，让一队已抵达的后备进入可用空位。该队入场时额外获得战意，基准8点，按施放者统率与智力折算为4～16点。该队溃败或离场后，额外名额消失。",
    "side": 0,
    "effect": "forceReserve",
    "icon": "wind",
    "scope": {
      "shape": "reserve"
    },
    "baseCount": 1,
    "weights": {
      "leadership": 0.3,
      "intellect": 0.7
    },
    "baseStrength": 8,
    "scaling": "strength",
    "roster": [
      "jia",
      "person-371",
      "person-482",
      "person-441"
    ],
    "ai": "forceReserve"
  },
  "refresh": {
    "name": "重整旗鼓",
    "group": "support",
    "cost": 1,
    "duration": 0,
    "cooldown": 112,
    "maxUses": 1,
    "description": "每场一次；刷新己方已经抵达且仍在场或候补的部队全部主动战法使用次数，包括专属，恢复到现有上限；并缩短独立冷却1天，施令威力达到基准的150%时缩短2天。保留战意、调息、正在蓄力的战法、既有施放与贡献记录；不恢复军略次数。",
    "side": 0,
    "effect": "tacticRefresh",
    "icon": "home",
    "scope": {
      "shape": "army"
    },
    "baseStrength": 0.4,
    "weights": {
      "leadership": 0.3,
      "intellect": 0.7
    },
    "scaling": "strength",
    "roster": [
      "yu",
      "person-529",
      "person-22",
      "person-411",
      "person-107",
      "person-438"
    ],
    "ai": "tacticRefresh"
  },
  "storm": {
    "name": "天雷地火",
    "group": "control",
    "cost": 1,
    "duration": 0,
    "cooldown": 128,
    "maxUses": 1,
    "description": "每场一次；全战场随机落下8道雷火，每道影响半径2格内的在场部队，不分敌我。每次基准伤害为被击部队初始兵力的25%，按施放者统智折算，并独立浮动75%～125%；护盾、无敌、魔免及共同伤害保护正常生效，不命中后备或离场部队。结果随战斗种子保存。",
    "side": 2,
    "effect": "catastrophe",
    "icon": "wind",
    "scope": {
      "shape": "battlefield"
    },
    "baseStrength": 0.25,
    "strikes": 8,
    "strikeRadius": 2,
    "randomDamage": {
      "min": 0.75,
      "max": 1.25
    },
    "weights": {
      "leadership": 0.3,
      "intellect": 0.7
    },
    "scaling": "strength",
    "roster": [
      "person-404"
    ],
    "ai": "catastrophe"
  },
  "swift": {
    "name": "疾风迅雷",
    "group": "support",
    "cost": 1,
    "duration": 12,
    "cooldown": 36,
    "description": "圆形半径2格。友军突进，移动力+1、无视普通拦截。中心及相邻友军的战法突进可续至军略时长，剩余时间不累加。基准2天，按施放者统智折算。",
    "side": 0,
    "effect": "rapidAdvance",
    "icon": "wind",
    "scope": {
      "shape": "circle",
      "radius": 2
    },
    "weights": {
      "leadership": 0.3,
      "intellect": 0.7
    },
    "scaling": "duration",
    "roster": [
      "person-366",
      "person-137",
      "person-102",
      "person-181",
      "person-518",
      "person-126",
      "person-93",
      "person-295",
      "person-455"
    ],
    "ai": "rapidAdvance"
  },
  "blockade": {
    "name": "断援阻敌",
    "group": "control",
    "cost": 1,
    "duration": 20,
    "cooldown": 48,
    "description": "阻止敌方已经抵达的后备部队正常补位；基准3天，按施放者统智折算。敌军可用奇兵突入突破封锁，未到援军的抵达条件不变。",
    "side": 1,
    "effect": "blockade",
    "field": "blockadeUntil",
    "icon": "wind",
    "scope": {
      "shape": "reserve"
    },
    "weights": {
      "leadership": 0.3,
      "intellect": 0.7
    },
    "scaling": "duration",
    "roster": [
      "person-264",
      "person-662"
    ],
    "ai": "blockade"
  },
  "all-out": {
    "name": "舍守强攻",
    "group": "offense",
    "cost": 1,
    "duration": 10,
    "cooldown": 36,
    "description": "圆形半径2格；友军获得奋战（攻击提高35%）与破甲（防御降低25%），基准各2天。持续时间和副作用由施放时的统率、智力决定。每项效果均在本军略冷却结束前消失。",
    "side": 0,
    "effect": "allOutAttack",
    "icon": "home",
    "scope": {
      "shape": "circle",
      "radius": 2
    },
    "weights": {
      "leadership": 0.3,
      "intellect": 0.7
    },
    "scaling": "duration",
    "roster": [
      "person-170",
      "person-489",
      "person-126"
    ],
    "ai": "allOutAttack",
    "combination": {
      "benefits": [
        {
          "status": "valor",
          "steps": 10,
          "fraction": 0.35
        }
      ],
      "penalties": [
        {
          "status": "armorBreak",
          "steps": 10,
          "fraction": 0.25
        }
      ]
    }
  },
  "hold-relief": {
    "name": "固守待援",
    "group": "support",
    "cost": 1,
    "duration": 16,
    "cooldown": 32,
    "description": "圆形半径2格；友军获得兵力上限60%的护盾，基准2天，同时迟滞（移动速度减半），基准1天。护盾量随施放者统智提高，遵守共同上限。持续时间和副作用由施放时的统率、智力决定。每项效果均在本军略冷却结束前消失。",
    "side": 0,
    "effect": "holdForRelief",
    "icon": "home",
    "scope": {
      "shape": "circle",
      "radius": 2
    },
    "weights": {
      "leadership": 0.7,
      "intellect": 0.3
    },
    "scaling": "duration",
    "roster": [
      "person-68",
      "person-69",
      "person-247",
      "person-155",
      "person-547"
    ],
    "ai": "holdForRelief",
    "combination": {
      "benefits": [
        {
          "status": "shield",
          "steps": 16,
          "fraction": 0.6
        }
      ],
      "penalties": [
        {
          "status": "slow",
          "steps": 8,
          "fraction": 0.5
        }
      ]
    }
  },
  "focused-plan": {
    "name": "专力运筹",
    "group": "support",
    "cost": 1,
    "duration": 12,
    "cooldown": 36,
    "description": "圆形半径2格；友军获得阵枢（谋略威力与军纪各提高25%），同时缓攻（普攻间隔增加30%），基准各2天。持续时间和副作用由施放时的统率、智力决定。每项效果均在本军略冷却结束前消失。",
    "side": 0,
    "effect": "focusedPlanning",
    "icon": "home",
    "scope": {
      "shape": "circle",
      "radius": 2
    },
    "weights": {
      "leadership": 0.3,
      "intellect": 0.7
    },
    "scaling": "duration",
    "roster": [
      "person-228",
      "person-269",
      "person-283"
    ],
    "ai": "focusedPlanning",
    "combination": {
      "benefits": [
        {
          "status": "nexus",
          "steps": 12,
          "fraction": 0.25
        }
      ],
      "penalties": [
        {
          "status": "attackSlow",
          "steps": 12,
          "fraction": 0.3
        }
      ]
    }
  },
  "seize-opening": {
    "name": "乘隙猛攻",
    "group": "offense",
    "cost": 1,
    "duration": 8,
    "cooldown": 40,
    "description": "圆形半径2格；友军获得奋战（攻击提高20%）、速攻（普攻间隔缩短20%），基准各1天，同时封技，基准1天。持续时间和副作用由施放时的统率、智力决定。每项效果均在本军略冷却结束前消失。",
    "side": 0,
    "effect": "opportunisticAssault",
    "icon": "home",
    "scope": {
      "shape": "circle",
      "radius": 2
    },
    "weights": {
      "leadership": 0.3,
      "intellect": 0.7
    },
    "scaling": "duration",
    "roster": [
      "person-93",
      "person-295",
      "person-455"
    ],
    "ai": "opportunisticAssault",
    "combination": {
      "benefits": [
        {
          "status": "valor",
          "steps": 8,
          "fraction": 0.2
        },
        {
          "status": "attackHaste",
          "steps": 8,
          "fraction": 0.2
        }
      ],
      "penalties": [
        {
          "status": "seal",
          "steps": 3
        }
      ]
    }
  },
  "morale-bulwark": {
    "name": "励军固阵",
    "group": "support",
    "cost": 1,
    "duration": 16,
    "cooldown": 36,
    "description": "圆形半径2格；每队消耗20战意，获得兵力上限55%的护盾，基准2天，以及坚定，基准1天；战意不足者不受益、不扣费。护盾量随施放者统智提高，遵守共同上限。持续时间和副作用由施放时的统率、智力决定。每项效果均在本军略冷却结束前消失。",
    "side": 0,
    "effect": "moraleFortification",
    "icon": "home",
    "scope": {
      "shape": "circle",
      "radius": 2
    },
    "weights": {
      "leadership": 0.7,
      "intellect": 0.3
    },
    "scaling": "duration",
    "roster": [
      "jin",
      "person-610",
      "person-659"
    ],
    "ai": "moraleFortification",
    "combination": {
      "benefits": [
        {
          "status": "shield",
          "steps": 16,
          "fraction": 0.55
        },
        {
          "status": "resolve",
          "steps": 4
        }
      ],
      "penalties": [],
      "intentCost": 20
    }
  },
  "selfless-guard": {
    "name": "舍己护军",
    "group": "support",
    "cost": 1,
    "duration": 16,
    "cooldown": 40,
    "description": "以施放者所在部队为中心、半径2格；其他友军获得兵力上限45%的护盾，基准2天，以及25%减伤，基准1天；施放者本队疲弱（攻击降低40%），基准2天，不领取本次保护。后备施放者不能使用本项；护盾量随施放者统智提高，遵守共同上限。持续时间和副作用由施放时的统率、智力决定。每项效果均在本军略冷却结束前消失。",
    "side": 0,
    "effect": "selflessGuard",
    "icon": "home",
    "scope": {
      "shape": "circle",
      "radius": 2,
      "anchor": "provider"
    },
    "weights": {
      "leadership": 0.7,
      "intellect": 0.3
    },
    "scaling": "duration",
    "roster": [
      "person-337",
      "person-487",
      "person-163"
    ],
    "ai": "selflessGuard",
    "combination": {
      "benefits": [
        {
          "status": "shield",
          "steps": 16,
          "fraction": 0.45
        },
        {
          "status": "ward",
          "steps": 8,
          "percent": 25
        }
      ],
      "penalties": [
        {
          "status": "weaken",
          "steps": 10,
          "fraction": 0.4
        }
      ],
      "penaltyTarget": "provider"
    }
  }
};

for(const [effect,name,group,side,duration,icon,description] of [
 ['fireSignal','举火为号','offense',0,2,'fire','圈内友军主动普攻附带自身谋略威力20%的燃击，射程内已有灼烧敌军时延长1天。'],
 ['sowDiscord','离间诸将','control',1,0,'wind','削减最多两队仍有战法的敌军战意，按与圈内相邻友军的战意差追加削减。'],
 ['holdFirm','坚壁待变','support',0,5,'shield','接战或受控时可用。圈内友军直接减伤45%，基准1天。被至少两队敌方近战贴住，或解除眩晕、混乱、封技时，改为直接减伤60%，基准1天。仅解控的部队另获基准1天坚定。'],
 ['shareIntent','众心归一','support',0,0,'heal','保留本队剩余战法最高门槛，将最多一队的富余战意转给至多两队，优先补足缺口小的队伍。'],
]){
 STRATAGEM_DESIGNS[effect]={name,group,side,duration,icon,description,effect,ai:effect,cost:1,cooldown:40,
  weights:{leadership:.3,intellect:.7},scaling:duration?'duration':'strength',scope:{shape:'circle',radius:2},roster:[]};
}
export const STRATAGEM_IDS=['fortify','heal','disrupt','zhou-redcliffs','swift','reinforce','fireSignal','sowDiscord','holdFirm','shareIntent'];
// Only deployed orders are reassigned. Standalone effect fixtures keep their own rosters.
for(const [id,key] of Object.entries(COMMAND_CHANGES)){
 for(const command of STRATAGEM_IDS){
  const s=STRATAGEM_DESIGNS[command];
  if(s.roster.includes(id))s.roster=s.roster.filter(person=>person!==id);
 }
 STRATAGEM_DESIGNS[key].roster.push(id);
}

for(const s of Object.values(STRATAGEM_DESIGNS)){
 const minimum=['stun','invincible','magicImmunity','blockade','eightFormation'].includes(s.effect)?4:3;
 s.cooldown=cooldownSteps(s.cooldown,minimum);
}
