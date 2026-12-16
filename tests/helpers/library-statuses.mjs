// Non-shipping effect fixtures only. Production tests import the twelve keys directly.
import '../../engine.mjs';
import {STATUS_LIBRARY,STATUS_DEFINITIONS,REMEDIES,REMEDY_LIBRARY,CONTROL_LIBRARY,CONTROL_STATUSES} from '../../data/design/battle-statuses.mjs';
import {NEGATIVE_STATUSES} from '../../tactics.mjs';
Object.assign(STATUS_DEFINITIONS,STATUS_LIBRARY);
Object.assign(REMEDIES,REMEDY_LIBRARY);
CONTROL_STATUSES.splice(0,CONTROL_STATUSES.length,...CONTROL_LIBRARY);
for(const [key,d] of Object.entries(STATUS_LIBRARY))
 if(['debuff','control','damage'].includes(d.tone)&&!NEGATIVE_STATUSES.includes(key))NEGATIVE_STATUSES.push(key);
