// Authoritative design data. Runtime imports this table.
export const MOVEMENT_RULES = {
  "scouting": {"speed":2.5,"daysPerFee":4,"goldPerFee":10,"minimumDays":30,"baseMaximumDays":50,"intellectExtension":50,"randomSpread":20},
  "vision": {"city":22,"army":20,"armyIntellectPerPoint":0.12,"scout":12,"unknownDefense":6000,"unknownGateHp":15000},
  "distance": {
    "minimum": 30,
    "coordinateScale": 0.5
  },
  "roadVariants": {
    "main": {
      "offset": 0,
      "names": {
        "land": "官道",
        "mountain": "山道",
        "water": "水路"
      },
      "costFactors": {
        "land": 1,
        "mountain": 1.5,
        "water": 1.15
      }
    }
  },
  "army": {
    "landSpeedFactor": 0.14,
    "speedByTroop": {
      "spear": 7,
      "halberd": 6,
      "cavalry": 10.5,
      "archer": 7,
      "crossbow": 7,
      "siege": 4,
      "ram": 4,
      "tower": 4,
      "ship": 1.7,
      "qingzhou": 7,
      "baier": 7,
      "rattan": 6,
      "greatHalberd": 6,
      "tigerCavalry": 10.5,
      "whiteHorse": 10.5,
      "longbow": 7,
      "heavyRam": 4,
      "mengchong": 1.7,
      "louShip": 1.7,
      "fightingShip": 1.7
    },
    "command": {
      "base": 0.85,
      "perPoint": 0.003
    },
    "morale": {
      "base": 0.75,
      "perPoint": 0.003125
    },
    "hunger": [
      {
        "minimum": 3,
        "inclusive": true,
        "penalty": 0.3
      },
      {
        "minimum": 1,
        "inclusive": true,
        "penalty": 0.2
      },
      {
        "minimum": 0,
        "inclusive": false,
        "penalty": 0.1
      }
    ]
  },
  "personnel": {
    "light": 70,
    "transport": {"armySpeedFactor":1.5,"troop":"spear","ship":"ship","leadership":80,"morale":80}
  }
};
