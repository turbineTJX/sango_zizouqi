import {mkdirSync,writeFileSync} from 'node:fs';
import {HERO_TEAMS,createHeroBattle} from './hero-redesign-cases.mjs';
const dir='outputs/hero-battles/playable';mkdirSync(dir,{recursive:true});
for(const [id,team] of Object.entries(HERO_TEAMS)){
 writeFileSync(`${dir}/${id}.json`,JSON.stringify(createHeroBattle(team),null,2)+'\n');
}
console.log(`已在 ${dir} 生成 ${Object.keys(HERO_TEAMS).length} 个可导入的自定义战役。`);
