// 可编辑效果说明底稿；运行参数取 buildings.mjs。
import {BUILDING_DESIGNS} from './buildings.mjs';
export default {
  "schemaVersion": 1,
  "id": "building-effects",
  "name": "建筑效果一览表",
  "integration": "pending",
  "description": "现有实现的设计底稿；可独立修改，尚未替换主程序来源。内部分类与待办不进入游戏界面。",
  "records": [
    {
      "id": "commerce",
      "name": "市场",
      "parameters": {
        "description": "每级增加100金／旬"
      },
      "source": "strategic-campaign.mjs",
      "todo": "将说明拆成有单位的效果系数，逐项核对实际结算；费用和工期仍引用建筑表"
    },
    {
      "id": "farm",
      "name": "农田",
      "parameters": {
        "description": BUILDING_DESIGNS.farm.description
      },
      "source": "strategic-campaign.mjs",
      "todo": "将说明拆成有单位的效果系数，逐项核对实际结算；费用和工期仍引用建筑表"
    },
    {
      "id": "granary",
      "name": "粮仓",
      "parameters": {
        "description": "三级至五级可存55,000、85,000、125,000粮，每级每日发送能力+120"
      },
      "source": "strategic-campaign.mjs",
      "todo": "将说明拆成有单位的效果系数，逐项核对实际结算；费用和工期仍引用建筑表"
    },
    {
      "id": "workshop",
      "name": "工坊",
      "parameters": {
        "description": "每级提高每日研发效率"
      },
      "source": "strategic-campaign.mjs",
      "todo": "将说明拆成有单位的效果系数，逐项核对实际结算；费用和工期仍引用建筑表"
    },
    {
      "id": "barracks",
      "name": "兵营",
      "parameters": {
        "description": BUILDING_DESIGNS.barracks.description
      },
      "source": "strategic-campaign.mjs",
      "todo": "将说明拆成有单位的效果系数，逐项核对实际结算；费用和工期仍引用建筑表"
    },
    {
      "id": "clinic",
      "name": "医馆",
      "parameters": {
        "description": BUILDING_DESIGNS.clinic.description
      },
      "source": "strategic-campaign.mjs",
      "todo": "将说明拆成有单位的效果系数，逐项核对实际结算；费用和工期仍引用建筑表"
    },
    {
      "id": "drill",
      "name": "校场",
      "parameters": {
        "description": "每级守城首发战意+3，最高15"
      },
      "source": "strategic-campaign.mjs",
      "todo": "将说明拆成有单位的效果系数，逐项核对实际结算；费用和工期仍引用建筑表"
    },
    {
      "id": "walls",
      "name": "城防工事",
      "parameters": {
        "description": "耐久上限+3000、守城首发护盾比例+2%"
      },
      "source": "strategic-campaign.mjs",
      "todo": "将说明拆成有单位的效果系数，逐项核对实际结算；费用和工期仍引用建筑表"
    },
    {
      "id": "hall",
      "name": "招贤馆",
      "parameters": {
        "description": "每级提高探索、登用成功把握"
      },
      "source": "strategic-campaign.mjs",
      "todo": "将说明拆成有单位的效果系数，逐项核对实际结算；费用和工期仍引用建筑表"
    },
    {
      "id": "arrowTower",
      "name": "箭塔",
      "parameters": {
        "description": "原址4格射击，威力180，每级追加60，每4回合一次",
        "maximumLevel": 3
      },
      "source": "building-rules.mjs",
      "todo": "战场参数已接入建筑设计表；此处仅保留效果说明底稿"
    },
    {
      "id": "musicStage",
      "name": "军乐台",
      "parameters": {
        "description": "原址3格鼓舞，每6回合每级2战意，同类不叠加",
        "maximumLevel": 3
      },
      "source": "building-rules.mjs",
      "todo": "战场参数已接入建筑设计表；此处仅保留效果说明底稿"
    },
    {
      "id": "aidCamp",
      "name": "救护营",
      "parameters": {
        "description": "原址3格真实伤兵救治，每8回合每级初始兵力千分之四，同类不叠加",
        "maximumLevel": 3
      },
      "source": "building-rules.mjs",
      "todo": "战场参数已接入建筑设计表；此处仅保留效果说明底稿"
    }
  ]
};
