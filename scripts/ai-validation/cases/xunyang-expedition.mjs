import {exercise as reviewArmy} from './expedition-supply-review.mjs';
import {exercise as reviewGarrison} from './talent-departure-defense.mjs';

export async function exercise(input){
 const army=await reviewArmy(input);
 const garrison=await reviewGarrison(input);
 return {...army,...garrison};
}
