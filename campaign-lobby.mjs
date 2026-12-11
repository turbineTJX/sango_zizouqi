import {customBattleMarkup,defaultCustomBattle} from './custom-battle.mjs';
import {historicalBattleLibrary} from './historical-battle-library.mjs';
import {icon} from './ui-icons.mjs';
import {nationalLobby,bindScenarioPreviews} from './national-lobby.mjs';

const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');

export function mountLobbyPage(root,ui,editors){
 const page=ui.lobbyPage,editor=editors[page];
 if(editor){
  root.innerHTML=editor.markup();
  editor.mount(root);
  return ()=>editor.unmount();
 }
 if(page==='national'){
  root.innerHTML=nationalLobby(ui.lobbyResume,ui.nationalDraft,editors['scenario-editor'].library.scenarios);
  bindScenarioPreviews(root);
 }else if(page==='campaign'||page==='custom'){
  root.innerHTML=campaignLobby(ui.lobbyResume,ui.customBattle,editors.maps.library,ui.completedLessons);
 }else{
  root.innerHTML=modeLobby();
 }
}

export function modeLobby() {
  return `<main class="campaign-lobby mode-lobby">
    <header class="lobby-nav title-tools"><button data-action="settings">${icon('gear')}设置</button></header>
    <section class="title-entry">
      <h1 class="game-title" aria-label="三国 · 君临"><span class="title-seal" aria-hidden="true">三国</span>君临</h1>
      <nav class="mode-selection title-modes" aria-label="游戏主菜单">
        <button class="title-mode" data-action="strategy">${icon('map')}普通模式${icon('chevron')}</button>
        <button class="title-mode" data-action="campaign-lobby">${icon('flag')}战役模式${icon('chevron')}</button>
        <button class="title-mode" data-action="formation-trial">${icon('sword')}四兵种布阵试玩${icon('chevron')}</button>
      </nav>
    </section>
    <footer class="title-footer">
      <nav aria-label="编辑器"><button data-action="officer-editor">武将编辑</button><button data-action="scenario-editor">剧本编辑</button><button data-action="treasure-editor">宝物编辑</button></nav>
      <nav aria-label="存档与退出"><button data-action="load">${icon('scroll')}读取存档</button><button data-action="exit-game">退出游戏</button></nav>
    </footer>
  </main>`;
}

export function campaignLobby(resume,customDraft=defaultCustomBattle(),mapLibrary,completed=[]) {
 return `<main class="campaign-lobby custom-workspace"><header class="lobby-nav"><a class="lobby-brand" href="#" data-action="lobby"><span>君</span>三国 · 君临</a><button class="button secondary" data-action="officer-editor">武将编辑器</button><button class="button secondary" data-action="battle-map-editor">地图编辑器</button><button class="button secondary" data-action="treasure-editor">宝物编辑器</button><button class="button secondary" data-action="lobby">返回</button></header>${resume?`<section class="lobby-resume"><div><b>${esc(resume.name)}</b><span>${esc(resume.stage)}</span></div>${resume.invalid?'':`<button class="button secondary" data-action="continue-history">${resume.finished?'查看战报':'继续战役'}</button>`}</section>`:''}${historicalBattleLibrary(completed)}${customBattleMarkup(customDraft,mapLibrary)}</main>`;
}
