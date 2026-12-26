const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('sangoDesktop',Object.freeze({
 exportSave:(name,data)=>ipcRenderer.invoke('sango:export-save',{name,data}),
 backupSave:(name,data)=>ipcRenderer.invoke('sango:export-save',{name,data,backup:true}),
 openManual:()=>ipcRenderer.invoke('sango:open-manual'),
 exitGame:()=>ipcRenderer.invoke('sango:exit-game')
}));
