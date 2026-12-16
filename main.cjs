const {app,BrowserWindow,ipcMain,dialog,Menu,protocol,shell}=require('electron')
const associations=require('./associations.cjs')
const updates=require('./updates.cjs')
const path=require('node:path'), fs=require('node:fs/promises'), Zip=require('adm-zip')
const extensions=['jpg','jpeg','png','webp','gif','bmp','avif','ico']
const archive=p=>/\.(cbz|zip)$/i.test(p)
const image=p=>extensions.includes(path.extname(p).slice(1).toLowerCase())
const names={'ko':'한국어','en':'English','ja':'日本語','zh-CN':'简体中文'}
const {readFileSync,writeFileSync,mkdirSync}=require('node:fs')
let locale, t
function setLanguage(code){
  locale=code
  t=require('./locales/'+code+'.json')
}
const sort=(a,b)=>a.localeCompare(b,locale,{numeric:true})
let win, items=[], generation=0
const normal=app.isPackaged||app.getAppPath()===__dirname
const windows=normal&&process.platform==='win32'&&!app.commandLine.hasSwitch('no-register')
if(app.isPackaged&&process.platform==='win32')updates.initialize(extensions)
if(!app.isPackaged&&!app.commandLine.hasSwitch('user-data-dir'))
  app.setPath('userData',path.join(__dirname,'.runtime','profile'))
let pending=[],ready=false,registration,asked=false
function receive(paths){
  if(paths.length)pending=paths
  if(!ready||!win||win.isDestroyed())return
  if(win.isMinimized())win.restore()
  win.focus()
  if(pending.length){
    win.webContents.send('files',pending)
    pending=[]
  }
}
if(normal){
  const paths=process.argv.slice(app.isPackaged?1:2).filter(p=>path.isAbsolute(p)&&image(p))
  if(!app.requestSingleInstanceLock({paths})){
    app.quit()
    return
  }
  pending=paths
  app.on('second-instance',(_,argv,cwd,data)=>receive(data.paths||[]))
}
function registerImages(){
  if(!registration){
    const values=associations.registration(process.execPath,app.isPackaged?null:__dirname,extensions)
    registration=associations.register(values).then(()=>true).catch(error=>{
      console.error(error.message)
      registration=null
      return false
    })
  }
  return registration
}
async function defaults(){
  asked=true
  if(!windows||!await registerImages()){
    dialog.showErrorBox('szViewer',t.regError)
    return
  }
  try{
    await shell.openExternal('ms-settings:defaultapps?registeredAppUser=szViewer')
  }catch{
    dialog.showErrorBox('szViewer',t.settingsError)
  }
}
async function suggestDefault(file){
  if(!windows||asked||!image(file))return
  const ext=path.extname(file).toLowerCase()
  if(!await registerImages())return
  const connected=await associations.isDefault(ext)
  if(connected!==false||asked||win.isDestroyed())return
  asked=true
  const {response}=await dialog.showMessageBox(win,{
    type:'question',buttons:[t.settings,t.later],cancelId:1,
    message:t.ask.replace('{ext}',ext),
    detail:t.detail
  })
  if(response===0)await defaults()
}
protocol.registerSchemesAsPrivileged([{scheme:'picture',privileges:{standard:true,secure:true}}])
async function collect(paths,auto){
  const result=[]
  for(const p of paths){
    const stat=await fs.stat(p)
    if(archive(p)&&stat.isFile()){
      if(stat.size>512*1024**2) throw Error()
      const zip=new Zip(p)
      for(const entry of zip.getEntries()){
        if(!entry.isDirectory&&image(entry.entryName)&&entry.header.size<100*1024**2)
          result.push({name:entry.entryName,read:()=>entry.getData()})
      }
    }else if(stat.isDirectory()||(auto&&paths.length===1&&image(p))){
      const dir=stat.isDirectory()?p:path.dirname(p)
      for(const f of await fs.readdir(dir,{withFileTypes:true}))
        if(f.isFile()&&image(f.name)) result.push({name:f.name,file:path.join(dir,f.name)})
    }else if(image(p)) result.push({name:path.basename(p),file:p})
  }
  return result.sort((a,b)=>sort(a.name,b.name))
}
app.whenReady().then(()=>{
  if(windows&&app.isPackaged)updates.start(app)
  const profile=app.getPath('userData')
  const preference=path.join(profile,'language.txt')
  let saved
  try{saved=readFileSync(preference,'utf8').trim()}catch{}
  const first=(app.getPreferredSystemLanguages()[0]||'en').split('-')[0]
  const system=first==='zh'?'zh-CN':first
  setLanguage(Object.hasOwn(names,saved)?saved:Object.hasOwn(names,system)?system:'en')
  const translations=()=>({locale,t})
  ipcMain.on('translations',event=>{event.returnValue=translations()})
  function select(code){
    setLanguage(code)
    win.webContents.send('language',translations())
    try{
      mkdirSync(profile,{recursive:true})
      writeFileSync(preference,code)
    }catch{dialog.showErrorBox('szViewer',t.saveError)}
  }
  if(windows)registerImages()
  protocol.handle('picture',async req=>{
    const url=new URL(req.url)
    const item=items[Number(url.pathname.slice(1))]
    try{
      if(url.hostname!=='set'+generation||!item) throw Error()
      const ext=path.extname(item.name).slice(1).toLowerCase()
      return new Response(item.file?await fs.readFile(item.file):item.read(),{headers:{'Content-Type':'image/'+(ext==='jpg'?'jpeg':ext)}})
    }catch{return new Response(null,{status:404})}
  })
  win=new BrowserWindow({width:1060,height:712,minWidth:720,minHeight:450,frame:false,
    icon:path.join(__dirname,'assets','szViewer.ico'),
    backgroundColor:'#101116',webPreferences:{preload:path.join(__dirname,'preload.cjs')}})
  win.removeMenu()
  const item=(key,accelerator)=>({
    label:t[key],accelerator,click:()=>win.webContents.send('command',key)
  })
  const contextMenu=()=>Menu.buildFromTemplate([
    {label:t.file,submenu:[
      item('open','Ctrl+O'),
      item('folder'),
      ...(windows?[item('defaults','Ctrl+Shift+D')]:[]),
      {type:'separator'},
      item('clear','Ctrl+W')
    ]},
    {label:t.view,submenu:[
      item('in','Plus'),
      item('out','-'),
      item('actual','2'),
      item('fit','F'),
      {type:'separator'},
      item('rotate','R'),
      item('full','Enter')
    ]},
    {label:t.nav,submenu:[
      item('prev','Left'),
      item('next','Right'),
      {type:'separator'},
      item('play','Space')
    ]},
    {label:t.list,submenu:[
      item('panel','Ctrl+P'),
      item('remove','Delete')
    ]},
    {label:t.language,submenu:Object.entries(names).map(([code,label])=>({
      label,type:'radio',checked:locale===code,click:()=>select(code)
    }))},
    {label:t.support,submenu:[item('help','F1')]}
  ])
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.on('will-navigate',e=>e.preventDefault())
  let request=0
  ipcMain.handle('open',async(_,source,auto)=>{
    try{
      let paths=source
      if(!Array.isArray(source)){
        const folder=source==='folder'
        paths=(await dialog.showOpenDialog(win,folder?{properties:['openDirectory']}:
          {properties:['openFile','multiSelections'],filters:[{name:t.filter,extensions:[...extensions,'zip','cbz']}]})).filePaths
      }
      if(!paths.length)return
      const ticket=++request
      const next=await collect(paths,auto)
      if(ticket!==request)return
      if(!next.length)return {error:'empty'}
      items=next
      generation++
      suggestDefault(paths[0]).catch(console.error)
      const selected=path.resolve(paths[0]).toLowerCase()
      return {index:Math.max(0,items.findIndex(i=>i.file?.toLowerCase()===selected)),list:items.map((i,n)=>({name:i.name,url:'picture://set'+generation+'/'+n}))}
    }catch{return {error:'failed'}}
  })
  ipcMain.on('action',(_,a)=>{
    if(a==='exit')win.close()
    if(a==='min')win.minimize()
    if(a==='max')win.isMaximized()?win.unmaximize():win.maximize()
    if(a==='full')win.setFullScreen(!win.isFullScreen())
    if(a==='clear'){items=[];generation++;request++}
    if(a==='defaults'&&windows)defaults()
    if(a==='menu')contextMenu().popup({window:win})
  })
  for(const event of ['enter-full-screen','leave-full-screen'])win.on(event,()=>win.webContents.send('command',event))
  win.webContents.once('did-finish-load',()=>{ready=true;receive([])})
  win.loadFile(path.join(__dirname,'index.html'))
})
app.on('window-all-closed',()=>app.quit())
