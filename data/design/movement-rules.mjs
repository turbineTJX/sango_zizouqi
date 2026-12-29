// Authoritative design data. Runtime imports this table.
export const MOVEMENT_RULES = {
  "scouting": {"speed":2.75,"daysPerFee":4,"goldPerFee":10,"minimumDays":20,"baseMaximumDays":40,"intellectExtension":30,"randomSpread":20},
  "vision": {"city":26,"army":16,"armyIntellectPerPoint":0.12,"cityDetailFactor":0.35,"scout":16,"scoutTrail":10,"unknownDefense":6000,"unknownGateHp":15000},
  "distance": {
    "minimum": 30,
    "coordinateScale": 0.5
  },
  // Busy river crossings and their approaches. This changes movement cost
  // in both directions without changing geography or skipping a port.
  "portCostFactors": {
    "town-27:town-74": 0.5,
    "town-74:town-78": 0.55,
    "town-31:town-81": 0.5,
    "town-75:town-81": 0.79,
    "town-75:town-78": 0.85,
    "town-28:town-78": 0.4,
    "atlas-wuchang:town-75": 0.52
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
    "landSpeedFactor": 0.17,
    "speedByTroop": {
      "spear": 7,
      "halberd": 6.5,
      "cavalry": 8.7,
      "archer": 7,
      "crossbow": 7,
      "siege": 5.5,
      "ram": 5.5,
      "tower": 5.5,
      "ship": 1.7,
      "qingzhou": 7,
      "baier": 7,
      "rattan": 6.5,
      "greatHalberd": 6.5,
      "tigerCavalry": 8.7,
      "whiteHorse": 8.7,
      "longbow": 7,
      "heavyRam": 5.5,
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
