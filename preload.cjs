const {contextBridge,ipcRenderer,webUtils}=require('electron')
contextBridge.exposeInMainWorld('viewer',{
  translations:()=>ipcRenderer.sendSync('translations'),
  onLanguage:fn=>ipcRenderer.on('language',(_,data)=>fn(data)),
  onPin:fn=>ipcRenderer.on('pin-state',(_,pinned)=>fn(pinned)),
  open:(source,auto)=>ipcRenderer.invoke('open',source,auto),
  path:file=>webUtils.getPathForFile(file),
  action:(key,url,animated,channel)=>ipcRenderer.send('action',key,url,animated,channel),
  fileAction:(key,url,data)=>ipcRenderer.invoke('file-action',key,url,data),
  onFiles:fn=>ipcRenderer.on('files',(_,paths)=>fn(paths)),
  listen:fn=>ipcRenderer.on('command',(_,key,value)=>fn(key,value))
})
