import {customBattleMarkup,defaultCustomBattle} from './custom-battle.mjs';
import {historicalBattleLibrary} from './historical-battle-library.mjs';
import {icon} from './ui-icons.mjs';

// Tiny drifting leaves sit in front of the static painting. Their size,
 // air speed and roll vary by depth. No script or timer runs in the menu.
function dawnAir(){
 return Array.from({length:16},(_,i)=>`<i style="--x:${32+(i*37)%79}%;--y:${-6+(i*29)%83}%;--size:${4+i%6*2}px;--flight:${10+i%8*1.6}s;--lag:-${i*3.43}s;--roll:${2.2+(i%4)*.8}s"></i>`).join('');
}

export function modeLobby() {
  return `<main class="campaign-lobby mode-lobby">
    <div class="dawn-sky" aria-hidden="true">${dawnAir()}</div>
    <header class="lobby-nav"><button class="toolbar-icon-button" data-action="settings" aria-label="设置" title="设置">${icon('gear')}</button></header>
    <div class="lobby-start">
    <section class="lobby-hero">
     <a class="title-signature" href="#" data-action="lobby" aria-label="三国 · 君临"><span>三国</span><i aria-hidden="true"></i></a>
     <h1>逐鹿天下</h1>
    </section>
    <nav class="mode-selection main-menu" aria-label="游戏主菜单">
      <button class="button secondary" data-action="strategy">普通模式</button>
      <button class="button secondary" data-action="campaign-lobby">战役模式</button>
      <button class="button secondary" data-action="officer-editor">武将编辑</button>
      <button class="button secondary" data-action="scenario-editor">剧本编辑</button>
      <button class="button secondary" data-action="treasure-editor">宝物编辑</button>
      <button class="button secondary" data-action="load">读取存档</button>
      <button class="button secondary" data-action="exit-game">退出游戏</button>
    </nav></div>
  </main>`;
}

export function campaignLobby(selectedId, resume, customDraft=defaultCustomBattle(),showCustom=false,mapLibrary) {
 return `<main class="campaign-lobby custom-workspace"><header class="lobby-nav"><a class="lobby-brand" href="#" data-action="lobby"><span>君</span>三国 · 君临</a><button class="button secondary" data-action="officer-editor">武将编辑器</button><button class="button secondary" data-action="battle-map-editor">地图编辑器</button><button class="button secondary" data-action="treasure-editor">宝物编辑器</button><button class="button secondary" data-action="lobby">返回</button></header>${resume?`<section class="lobby-resume"><b>${resume.name}</b><button class="button secondary" data-action="continue-history" ${resume.invalid?'disabled':''}>${resume.invalid?'无法继续':resume.finished?'查看战报':'继续战役'}</button></section>`:''}${historicalBattleLibrary()}${customBattleMarkup(customDraft,mapLibrary)}</main>`;
}
