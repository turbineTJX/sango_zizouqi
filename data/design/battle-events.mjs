// Shared, editable standalone events. Durations are combat steps (24 per day).
export const BATTLE_EVENT_DESIGNS={
 'supply-cut':{name:'断粮',duration:192,statuses:[],hunger:3,description:'攻击、武技威力、谋略威力与营务威力降低35%，期间抵达的援军也受影响。镇静无法解除缺粮。'},
 ambush:{name:'伏兵突袭',duration:24,statuses:['confuse'],description:'在场部队可能陷入混乱，可免疫或解除。后备与未抵达的援军不受影响。'}
};
