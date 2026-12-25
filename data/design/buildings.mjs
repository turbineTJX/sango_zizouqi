// Authoritative design data. Edit here; no generated overview edits.
import {ECONOMY_RULES} from './economy-rules.mjs';
const {income,wounded}=ECONOMY_RULES;
const farmIncome=`每级增加${income.grain.perFarm}粮／旬`;
const barracksIncome=`每级增加${income.manpower.perBarracks}预备兵／旬，全城每日多治${wounded.treatmentPlaces*wounded.perBarracks}名伤兵`;
const clinicRecovery=`每级使全城每日多治${wounded.treatmentPlaces*wounded.perClinic}名伤兵，建成后可安排常规救治`;
export const BUILDING_DESIGNS = {
  "commerce": {
    "name": "市场",
    "direction": "commerce",
    "cost": 500,
    "days": 30,
    "description": "每级增加100金／旬",
    "projectName": "发展商业",
    "projectDescription": "每级增加 100 金／旬",
    "durability": 1000
  },
  "farm": {
    "name": "农田",
    "direction": "agriculture",
    "cost": 500,
    "days": 10,
    "description": farmIncome,
    "projectName": "开垦农田",
    "projectDescription": farmIncome,
    "durability": 1000
  },
  "granary": {
    "name": "粮仓",
    "direction": "agriculture",
    "cost": 500,
    "days": 10,
    "description": "三级至五级可存55,000、85,000、125,000粮，每级每日发送能力+120",
    "projectName": "扩建粮仓",
    "projectDescription": "一至五级库容依次为25,000、35,000、55,000、85,000、125,000粮。以后每级再增1万。每级每日发送能力增加120。",
    "durability": 1000
  },
  "workshop": {
    "name": "工坊",
    "direction": "technology",
    "cost": 700,
    "days": 20,
    "description": "每级提高每日研发效率",
    "projectName": "建设工坊",
    "projectDescription": "每级提高每日研发效率",
    "durability": 1000
  },
  "barracks": {
    "name": "兵营",
    "direction": "military",
    "cost": 500,
    "days": 10,
    "description": barracksIncome,
    "projectName": "修建兵营",
    "projectDescription": barracksIncome,
    "durability": 1000
  },
  "clinic": {
    "name": "医馆",
    "direction": "technology",
    "cost": 500,
    "days": 10,
    "description": clinicRecovery,
    "projectName": "建设医馆",
    "projectDescription": clinicRecovery,
    "durability": 1000
  },
  "drill": {
    "name": "校场",
    "direction": "martial",
    "cost": 600,
    "days": 10,
    "description": "每级守城首发战意+3，最高15",
    "projectName": "建设校场",
    "projectDescription": "每级守城首发战意+3，最高15",
    "durability": 1000
  },
  "walls": {
    "name": "城防工事",
    "direction": "military",
    "cost": 700,
    "days": 20,
    "description": "耐久上限+3000、守城首发护盾比例+2%",
    "projectName": "加固城防",
    "projectDescription": "每级增加 3,000 城门耐久上限",
    "durability": 3000
  },
  "arrowTower": {
    name:'箭塔',direction:'military',cost:800,days:20,durability:1000,
    technology:'towerDefense',maximumLevel:3,
    description:'守备箭术解锁；射程4格，每4回合射击一支可见敌军，每级提高射击威力',
    projectName:'建造箭塔',projectDescription:'建成原址箭塔，提供战场射击支援',
    combat:{effect:'shoot',range:4,interval:4,power:180,powerPerLevel:60}
  },
  "musicStage": {
    name:'军乐台',direction:'martial',cost:600,days:10,durability:1000,
    technology:'militaryMusic',maximumLevel:3,
    description:'军乐鼓吹解锁；每6回合使3格内在场友军每级获得2战意，同类不叠加',
    projectName:'建造军乐台',projectDescription:'建成原址军乐台，持续鼓舞附近友军',
    combat:{effect:'intent',range:3,interval:6,intentPerLevel:2}
  },
  "aidCamp": {
    name:'救护营',direction:'technology',cost:700,days:10,durability:1000,
    technology:'battlefieldMedicine',maximumLevel:3,
    description:'战地救护解锁；每8回合救治3格内友军本场伤兵，每级至多为本队初始兵力的千分之四，同类不叠加',
    projectName:'建造救护营',projectDescription:'建成原址救护营，救治附近友军伤兵',
    combat:{effect:'heal',range:3,interval:8,healPerLevel:.004}
  },
  "hall": {
    "name": "招贤馆",
    "direction": "talent",
    "cost": 600,
    "days": 10,
    "description": "每级提高探索、登用成功把握",
    "projectName": "建设招贤馆",
    "projectDescription": "每级提高探索、登用成功把握",
    "durability": 1000
  }
};

// Research-built facilities use the same physical durability and repair records.
export const AUXILIARY_BUILDINGS = {watchtower:{name:'瞭望塔',durability:1000,direction:'military',cost:400,days:10}};
