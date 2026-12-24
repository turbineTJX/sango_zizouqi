const {ipcRenderer}=require('electron');
const started=performance.now();
setInterval(()=>{
 const seconds=Math.floor((performance.now()-started)/1000);
 if(seconds>=3)document.querySelector('time').textContent='已用 '+seconds+' 秒';
},1000);
ipcRenderer.on('preview:progress',(_, {percent,label,done,total})=>{
 document.querySelector('#label').textContent=label;
 document.querySelector('#detail').textContent=total?done+' / '+total:'';
 document.querySelector('strong').textContent=percent+'%';
 document.querySelector('progress').value=percent;
});
