// Authoritative shared economy; players and AI use the same income and costs.
export const ECONOMY_RULES = {
  "wounded": {"treatmentPlaces": 6, "basePerPlace": 18, "perBarracks": 6, "perClinic": 12},
  // Opening headroom is local, so a large realm does not dilute every city.
  "opening": {
    "gold": {"large": 10000, "small": 0},
    "grain": {"large": 18000, "small": 10000},
    "manpower": {"large": 18000, "small": 0}
  },
  // Unadministered cities keep small local stores, without recurring production.
  "neutralOpening": {
    "gold": {"large": 1000, "small": 0},
    "grain": {"large": 3000, "small": 1500},
    "manpower": {"large": 1000, "small": 0}
  },
  "prefecture": {"gold": 100, "grain": 500},
  "occupation": {"goldRetention": 0.5, "grainRetention": 0.5, "manpowerRetention": 0.2},
  "budget": {"days": 10, "goldReserve": 500, "grainReserve": 0, "maxReserve": 1000000, "criticalFoodDays": 3},
  "income": {
    "gold": {
      "base": 100,
      "largeBase": 160,
      "richBase": 200,
      "seatGrant": 200,
      "perCommerce": 100
    },
    "grain": {
      "base": 500,
      "perFarm": 1200
    },
    "manpower": {
      "base": 150,
      "perBarracks": 450
    },
    "governorPoliticsDivisor": 250
  },
  // Rounded normal sustained-demand coverage, not an executable market quote.
  // Forming spends money + reserves; only formed soldiers consume rations.
  "value": {"gold": 1, "grain": 0.13, "manpower": 0.34},
  "work": {"base": 0.7, "abilityDivisor": 150, "managementDiscountBase": 0.3, "constructionSetbackShare": 0.5, "capacityMultiplierMax": 5, "preparationIntentMax": 60, "preparationShieldMax": 0.6},
  "development": {
    "economicBuildings": ["commerce", "farm", "barracks"],
    "localLevels": {"small": 2, "large": 3, "rich": 6, "infrastructure": 5},
    "richCities": ["xuchang", "luoyang", "ye", "town-18", "town-23", "town-30", "town-31", "town-40"],
    "metropolitanMax": 12,
    "externalLevels": {
      "city": {"commerce": 2, "farm": 2, "barracks": 2, "other": 3},
      "junction": {"commerce": 2, "farm": 2, "barracks": 2, "other": 3},
      "gate": {"commerce": 1, "farm": 0, "barracks": 2, "other": 3},
      "port": {"commerce": 3, "farm": 1, "barracks": 1, "other": 3}
    },
    "workValueBase": 150,
    "workValuePerLevel": 75,
    "foodForecastSafety": 0.9,
    "stockSupportDays": 60
  },
  "maintenance": {
    "monthlySalaryByGrade": [15, 30, 45, 90, 180],
    "goldPerThousandTroops": 0,
    "woundedGoldFactor": 0.5
  },
  "recruitment": {
    "reserveCost": 0,
    "workAbilityDivisor": 75,
    "workCapacityMultiplier": 2,
    "reserveTargetBase": 10000,
    "reserveTargetTroopShare": 0.35
  },
  "capacity": {
    "armyFoodDays": 30,
    "roadGrain": 360,
    "escortRoadGrain": 420,
    "grainBase": 15000,
    "grainPerGranary": 10000,
    // Cumulative storage above the basic rate. Outlying sites keep the last bonus.
    "granaryBonusByLevel": [0, 0, 0, 10000, 30000, 60000],
    "openingGrainLimit": 20000,
    "grainHeadroom": 3000,
    "manpowerHeadroom": 1800,
    "manpowerMax": 30000
  },
  "ai": {
    "foodReserveDays": 20,
    "recruitReserveDays": 10,
    "economicWorkersPerDirection": 3,
    "cityTroopTarget": 4500,
    "rearUnitTarget": 1,
    "rearTroopTarget": 1000,
    "offensive": {
      "maxWoundedShare": 0.2,
      "homeFoodDays": 10,
      "lossFactor": 0.3,
      "lossPerPoint": 80,
      "grainPerPoint": 50 / 0.13,
      "goldPerPoint": 50,
      "dayCost": 0.4,
      "workPerPoint": 100,
      "maxEstimateError": 0.2,
      "judgmentLeadershipWeight": 0.5,
      "counterattackWeight": 0.5,
      "securityPowerPerPoint": 250,
      "securityValueCap": 80,
      "objectiveValues": {"city": 110, "gate": 80, "port": 50},
      "styles": {
        "bold": {"minimumValue": 10, "economicWeight": 0.9, "militaryWeight": 1.15, "ratio": 1.5, "reserve": 0.5, "patience": 30},
        "balanced": {"minimumValue": 25, "economicWeight": 1, "militaryWeight": 1, "ratio": 1.7, "reserve": 0.55, "patience": 40},
        "cautious": {"minimumValue": 40, "economicWeight": 1.15, "militaryWeight": 0.9, "ratio": 1.9, "reserve": 0.65, "patience": 45}
      }
    }
  }
};
