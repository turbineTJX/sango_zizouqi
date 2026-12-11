import {exercise as reviewExpedition} from './xunyang-expedition.mjs';
import {exercise as reviewLightRelief} from './light-muster-relief.mjs';

export async function exercise(input){
 const expedition=await reviewExpedition(input);
 const relief=await reviewLightRelief(input);
 return {...expedition,...relief};
}
