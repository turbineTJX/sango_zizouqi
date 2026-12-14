import {customBattleMarkup,defaultCustomBattle} from './custom-battle.mjs';
import {historicalBattleLibrary} from './historical-battle-library.mjs';
import {icon} from './ui-icons.mjs';
import {nationalLobby,bindScenarioPreviews} from './national-lobby.mjs';

const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');

export function mountLobbyPage(root,ui,editors,decorate){
 const page=ui.lobbyPage,editor=editors[page];
 if(editor){
  root.innerHTML=editor.markup();
  editor.mount(root);
  return ()=>editor.unmount();
 }
 if(page==='national'){
  root.innerHTML=nationalLobby(ui.lobbyResume,ui.nationalDraft,editors['scenario-editor'].library.scenarios);
  bindScenarioPreviews(root,decorate);
 }else if(page==='campaign'||page==='custom'){
  root.innerHTML=campaignLobby(ui.lobbyResume,ui.customBattle,editors.maps.library,ui.completedLessons);
 }else{
  root.innerHTML=modeLobby();
 }
}

export function modeLobby() {
  return `<main class="campaign-lobby mode-lobby">
    <header class="lobby-nav title-tools"><button class="toolbar-icon-button" data-action="settings" aria-label="设置" title="设置">${icon('gear')}</button></header>
    <section class="lobby-start title-entry">
      <div class="lobby-hero">
        <div class="title-signature" aria-hidden="true"><span>三国</span><i></i></div>
        <h1 aria-label="三国 · 君临">逐鹿天下</h1>
      </div>
      <nav class="mode-selection main-menu" aria-label="游戏主菜单">
        <button class="button secondary" data-action="strategy">普通模式</button>
        <button class="button secondary" data-action="campaign-lobby">战役模式</button>
        <button class="button secondary" data-action="formation-trial">四兵种布阵试玩</button>
        <button class="button secondary" data-action="officer-editor">武将编辑</button>
        <button class="button secondary" data-action="scenario-editor">剧本编辑</button>
        <button class="button secondary" data-action="treasure-editor">宝物编辑</button>
        <button class="button secondary" data-action="load">读取存档</button>
        <button class="button secondary" data-action="exit-game">退出游戏</button>
      </nav>
    </section>
  </main>`;
}

export function campaignLobby(resume,customDraft=defaultCustomBattle(),mapLibrary,completed=[]) {
 return `<main class="campaign-lobby custom-workspace"><header class="lobby-nav"><a class="lobby-brand" href="#" data-action="lobby"><span>君</span>三国 · 君临</a><button class="button secondary" data-action="officer-editor">武将编辑器</button><button class="button secondary" data-action="battle-map-editor">地图编辑器</button><button class="button secondary" data-action="treasure-editor">宝物编辑器</button><button class="button secondary" data-action="lobby">返回</button></header>${resume?`<section class="lobby-resume"><div><b>${esc(resume.name)}</b><span>${esc(resume.stage)}</span></div>${resume.invalid?'':`<button class="button secondary" data-action="continue-history">${resume.finished?'查看战报':'继续战役'}</button>`}</section>`:''}${historicalBattleLibrary(completed)}${customBattleMarkup(customDraft,mapLibrary)}</main>`;
}
