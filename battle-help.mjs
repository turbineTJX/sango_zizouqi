import {icon} from './ui-icons.mjs';
import {STATUS_DISPLAY,statusIcon} from './status-display.mjs';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const BATTLE_HELP_TOPICS={basics:'入门',controls:'操作',tactics:'用兵',statuses:'状态'};
const row=(symbol,name,operation,effect)=>`<div class="battle-help-row"><span class="battle-help-symbol" aria-hidden="true">${symbol}</span><div><h3>${esc(name)}</h3><p>${esc(operation)}</p>${effect?`<small>${esc(effect)}</small>`:''}</div></div>`;
const control=(symbol,...args)=>row(icon(symbol),...args);
export function battleHelpMarkup(topic='basics',{guided=false,leads=false}={}){
 if(!Object.hasOwn(BATTLE_HELP_TOPICS,topic))topic='basics';
 const pages={
  basics:()=>`<ol class="battle-help-steps">
   <li><h3>布阵</h3><p>拖到空格换位，拖到友军身上交换，松手即生效。</p></li>
   <li><h3>后备</h3><p>将后备拖上空格或与首发交换。拖动后备可调整出场顺序。待援部队抵达后才能上阵。</p></li>
   <li><h3>开战</h3><p>开战后锁定站位，部队自动接敌、施放战法。按空格暂停，点倍率变速。</p></li>
   ${leads?'<li><h3>点将</h3><p>点底栏“点将”暂停并预览受影响的队伍。第 3 回合起每方可点两次，间隔 15 回合，每人限一次。点将不耗军略。</p></li>':''}
   <li><h3>军略</h3><p>军略条蓄满后可施放。范围军略需确认落点，全军军略选中即施放。</p></li>
   <li><h3>战况</h3><p>点部队暂停并查看详情，点卷轴查日志。关闭详情后点“继续战斗”。</p></li>
  </ol>${guided?'':'<button class="button secondary" data-action="battle-help-tour">跟随指引</button>'}`,
  controls:()=>[
   control('play','开战与继续','点底部三角按钮开始战斗或继续。','开战前请检查首发和站位。'),
   control('pause','暂停','点暂停或按空格键暂停战斗。','暂停时，状态剩余回合也停止减少。'),
   row('<b>1×</b>','战斗速度','点倍率按钮切换速度。',''),
   row('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M11 4 5 9H2v6h3l6 5Z"/><path d="m16 9 6 6m0-6-6 6"/></svg>','声音','点喇叭开关声音，带叉表示静音。','音量和语音可在设置中调整。'),
   control('people','军议','点左下人像按钮打开军议。','战前可调整任命和撤离条件。援军军议不能改动在场站位。'),
   control('flag','军略','点底部军略条打开列表。','军团长和军师提供军略；满条后仍要满足冷却、次数和目标条件。'),
   control('info','战况','点信息按钮查看双方兵力和援军。','兵力分为在场、后备和待援。'),
   control('scroll','战斗日志','点卷轴查看和筛选战斗记录。','可查施放者、命中目标、伤害、护盾和免疫。'),
   control('bond','羁绊','点左侧链结按钮展开或收起，点“我军 / 敌军”切换。','点单个图标查看效果和贡献部队。开场亮起表示激活，战中亮起表示触发。'),
   row('<b>头像</b>','部队','点模型或头像查看详情；战前可拖动我军布阵。','上条是兵力：实色为现役、浅金为伤兵、深色为不可恢复损失。下条是战意。'),
   row('<b>支援</b>','支援与范围','布阵时聚焦或拖动部队，查看支援范围与优先候选。','站位决定优先组，组内按需要选择；战中随位置与需要重选。'),
   control('check','确认与取消','详情中点选站位后，点勾号确认；点叉号或按 Esc 取消。拖动布阵松手即生效。','范围军略也须确认；矩形范围可旋转。'),
   control('reset','重置阵型','军议内的回转箭头恢复默认阵型。','仅战前可用；不恢复兵力、军略进度或战法次数。'),
   control('sword','战法','点军议中的双剑查看战法。','战法自动施放，按兵种和武将固定携带。'),
   control('flag','军团','点军议中的旗帜查看军团。',''),
   row('<b>地形</b>','地形','底部图例列出本图地形。','树林、坡地、水域等会影响部队行动和属性，详情中可查看所在格。'),
   control('gear','工具','点右上齿轮打开军团情报、特效和设置。','要全军撤退，请到军略列表中下令；部队仍须走到出口。'),
   control('home','返回首页','点右上房屋保存进度，返回首页。',''),
   control('help','指引','点右上问号查看战场指引，按 F1 查看当前页面的分步指引。','点关闭或按 Esc 返回。')
  ].join(''),
  tactics:()=>`<dl class="battle-help-advice">
   <div><dt>前排顶住，后排输出</dt><dd>弓弩贴身普攻只发挥55%威力，面对相邻近战的物理攻击时防御减半。留一队枪兵拦住来骑；用张辽时，把骑兵布在己方主线外侧，寻找敌弓露出的那一翼。</dd></div>
   <div><dt>攻门与护门</dt><dd>攻方前锋优先接敌。中军和殿后能打到城门时优先攻门，携带器械的队伍还会主动寻找攻门位置。已经交战的部队继续打当前目标。守方可用前锋拦路、弓弩掩护城门。</dd></div>
   <div><dt>兵器战法</dt><dd>携带冲车、投石车或井栏可用对应战法。战意达到30且目标在射程内时，和陆战战法一起择机发动。平时按原兵种普攻。</dd></div>
   <div><dt>入水换船</dt><dd>携船队入水自动换船，按舰船射程和战法作战。走舸、楼船、斗舰自带舷射，艨艟自带艨冲。船招单独计次和冷却，仍需调息。上岸或上桥后恢复原兵种和兵器。</dd></div>
   <div><dt>水陆通用</dt><dd>本队陆上会用的火计、振旅、封谋、识破、乱阵、扰后可带上船。保留原有水战招式，同一招的次数与冷却水陆共用。</dd></div>
   <div><dt>每队的战法</dt><dd>武将根据敌军疏密、接战压力、突进通路和友军需要选招。特性让已掌握的对应战法原位进阶。横扫和乱射会先锁定区域，敌军走开就可能落空。</dd></div>
   <div><dt>羁绊与支援</dt><dd>试试让周瑜、小乔都带弓兵。小乔在周瑜身后两格内，可用振旅帮他攒战意放火。两人各有1点音律，同场时全军入场战意加3。蔡琰独自上场也能激活音律，后备不计点。</dd></div>
   <div><dt>救治与护盾</dt><dd>浅金段是可救治的伤兵，深色损失不能治回。护盾适合在承伤前施放；点部队查看剩余盾量和期限。</dd></div>
   <div><dt>军略时机</dt><dd>敌军挤在一起时，用火烧连营覆盖更多目标。敌军蓄势时，可用攻心乱敌打断。奇兵突入每场可多上一队已到的后备。施放者统智越高，该队入场战意越多。离场后不补名额。</dd></div>
   <div><dt>施放条件</dt><dd>战意足够时，也可能因缺少目标、冷却、调息或次数用尽而无法出招。点战法查看原因；军略另有进度条。</dd></div>
   <div><dt>撤离与补位</dt><dd>战前在军议中设置撤离兵力。达到条件后仍须走到出口，途中会受击。溃败会降低在场友军战意，后备要等空位补入。</dd></div>
  </dl>`,
  statuses:()=>`<p class="info-strip">点部队，在“状态”中查看效果、来源和剩余时间。</p>
   <ol class="battle-help-steps"><li><h3>效果与来源</h3><p>同样的图标可能代表不同效果，请看状态名称和说明。来源列出施加者或能力；缺粮等状态另有解除条件。</p></li><li><h3>回合与次数</h3><p>“剩余 N 战斗回合”随战斗推进减少，暂停时不变。强化普攻看剩余次数；护盾可能在到期前被打破。</p></li><li><h3>属性变化</h3><p>展开“属性变化”，比较有无此状态时的属性。常驻特性、羁绊和其他属性在“详细情报”中。</p></li></ol>
   <details class="profile-disclosure"><summary>状态图例</summary><p class="muted">图例列出基础效果；部队身上的数值和期限请看详情。</p>${Object.entries(STATUS_DISPLAY).map(([key,s])=>row(statusIcon(key),s.name,s.description,'')).join('')}</details>`
 };
 return `<div class="battle-help">${guided?'':`<nav class="directory-tabs" aria-label="战场指引主题">${Object.entries(BATTLE_HELP_TOPICS).map(([key,name])=>`<button class="button secondary" data-action="battle-help-topic" data-topic="${key}" aria-pressed="${key===topic}">${name}</button>`).join('')}</nav>`}<section class="battle-help-content" aria-label="${BATTLE_HELP_TOPICS[topic]}">${pages[topic]()}</section></div>`;
}
