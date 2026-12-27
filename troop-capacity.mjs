import {TROOP_CAPACITY_RULES as capacity} from './data/design/progression.mjs';

export const MAX_ARMY_UNITS = 10;
export const MIN_UNIT_TROOPS = 1000;
export const formedUnitCount = units => units.filter(u => u.troops > 0).length;

// Only a positive allocation can turn a follower into another formed unit.
export function armyReinforcementSlots(armies) {
  const followers = new Map();
  for (const army of armies) {
    if (army.units.length <= MAX_ARMY_UNITS) continue;
    const slots = {free: Math.max(0, MAX_ARMY_UNITS - formedUnitCount(army.units))};
    for (const unit of army.units) if (!unit.troops) followers.set(unit.id, slots);
  }
  return (unit, amount) => {
    const slots = followers.get(unit.id);
    if (!slots || amount <= 0) return amount;
    if (!slots.free) return 0;
    slots.free--;
    followers.delete(unit.id);
    return amount;
  };
}

// Capacity is a derived officer attribute. Wounded soldiers still occupy their places.
export function troopCapacity(unit) {
  const command=Math.max(0,Math.min(100,unit.leadership||0));
  const level=Math.max(1,Math.min(10,unit.level||1));
  return Math.floor((capacity.base+command*capacity.perLeadership+(level-1)*capacity.perLevel)/100)*100;
}

export const armyTroops = army => army.units.reduce((n, u) => n + u.troops, 0);
