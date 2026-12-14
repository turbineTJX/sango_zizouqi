// Shared art and hit geometry; independent of texture dimensions and filenames.
export const townBuildingWidth=(site,level)=>site.width*(.82+level*.085);
export const townBuildingBaseline=key=>({arrowTower:.93,musicStage:.95,aidCamp:.78}[key]??.83);

// Layout Y is already foreshortened. Rotate in the ground plane, leaving
// height, screen text and upright figures independent of the bearing.
export const TOWN_ASPECT=.68;
export function townBasis(angle){
 const c=Math.cos(angle),s=Math.sin(angle);
 return {a:c,b:s*TOWN_ASPECT,c:-s/TOWN_ASPECT,d:c};
}
export function townPoint({a,b,c,d},x,y){
 return {x:a*x+c*y,y:b*x+d*y};
}
