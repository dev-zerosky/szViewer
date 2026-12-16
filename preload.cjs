const {contextBridge,ipcRenderer,webUtils}=require('electron')
contextBridge.exposeInMainWorld('viewer',{
  translations:()=>ipcRenderer.sendSync('translations'),
  onLanguage:fn=>ipcRenderer.on('language',(_,data)=>fn(data)),
  open:(source,auto)=>ipcRenderer.invoke('open',source,auto),
  path:file=>webUtils.getPathForFile(file),
  action:key=>ipcRenderer.send('action',key),
  onFiles:fn=>ipcRenderer.on('files',(_,paths)=>fn(paths)),
  listen:fn=>ipcRenderer.on('command',(_,key)=>fn(key))
})
