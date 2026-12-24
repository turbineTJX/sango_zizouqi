import {app,BrowserWindow} from 'electron';
import {fork} from 'node:child_process';
import {join,resolve} from 'node:path';

export function createLoadingWindow(stage){
 const root=resolve(stage,'../../..');
 const splash=new BrowserWindow({width:536,height:258,useContentSize:true,resizable:false,maximizable:false,
  title:'三国 · 君临',backgroundColor:'#f3ecd8',icon:join(stage,'icon.png'),show:false,autoHideMenuBar:true,
  titleBarStyle:'hidden',titleBarOverlay:{color:'#00000000',symbolColor:'#243e37',height:32},
  webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true,backgroundThrottling:false,
   preload:join(root,'packaging/preview-loading.cjs')}});
 splash.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 splash.webContents.on('will-navigate',event=>event.preventDefault());
 const cancel=()=>app.quit();
 splash.once('closed',cancel);
 function update(message){
  if(splash.isDestroyed())return;
  splash.setProgressBar(message.percent/100);
  splash.webContents.send('preview:progress',message);
 }
 async function prepare(){
  await splash.loadFile(join(root,'packaging/preview-loading.html'));
  if(splash.isDestroyed())return;
  if(process.env.SANGO_VERIFY!=='1')splash.show();
  await new Promise((ok,no)=>{
   const worker=fork(join(root,'scripts/desktop-preview-content.mjs'),[stage],{
    execPath:process.env.SANGO_PREVIEW_NODE,execArgv:[],cwd:root,windowsHide:true,stdio:'ignore'});
   const stop=()=>worker.kill();
   splash.once('closed',stop);
   let failure;
   worker.on('message',message=>{
    if(message.error)failure=message.error;
    else update(message);
   });
   worker.once('error',no);
   worker.once('close',code=>{
    splash.off('closed',stop);
    if(code===0&&!failure)ok();
    else no(Error(failure||'游戏准备进程退出，退出码 '+code));
   });
  });
  update({percent:95,label:'载入游戏界面'});
 }
 async function finish(game){
  // loadURL finishes before the asynchronous data pack and menu are ready.
  const ready=await game.webContents.executeJavaScript(`new Promise(resolve=>{
   const observer=new MutationObserver(check);
   const timer=setTimeout(()=>finish(false),32000);
   function finish(ok){clearTimeout(timer);observer.disconnect();resolve(ok);}
   function check(){
    if(document.querySelector('#app [data-action]'))finish(true);
    else if(document.querySelector('#app button'))finish(false);
   }
   observer.observe(document.body,{childList:true,subtree:true});check();
  })`);
  if(splash.isDestroyed())return;
  if(ready){
   update({percent:100,label:'准备就绪'});
   await new Promise(resolve=>setTimeout(resolve,200));
  }
  if(splash.isDestroyed()||game.isDestroyed())return;
  if(process.env.SANGO_VERIFY!=='1')game.show();
  splash.off('closed',cancel);
  splash.destroy();
 }
 return {splash,prepare,finish};
}
