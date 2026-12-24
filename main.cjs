const {app,BrowserWindow,ipcMain,dialog,Menu,protocol,shell,clipboard,nativeImage}=require('electron')
// Chromium localizes native accelerator names. App labels use our own locale.
if(process.platform==='win32')app.commandLine.appendSwitch('lang','en-US')
const {productName}=require('./package.json')
const associations=require('./associations.cjs')
const path=require('node:path'), fs=require('node:fs/promises'), Zip=require('adm-zip')
const {preview}=require('./preview.cjs')
const mime=require('./formats.cjs')
const extensions=Object.keys(mime)
const archive=p=>/\.(cbz|zip)$/i.test(p)
const image=p=>extensions.includes(path.extname(p).slice(1).toLowerCase())
const sprite=name=>/\.(aseprite|ase)$/i.test(name)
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
if(!app.isPackaged&&!app.commandLine.hasSwitch('user-data-dir'))
  app.setPath('userData',path.join(__dirname,'.runtime','profile'))
// Keep the profile used by existing desktop installations after the rename.
if(app.isPackaged&&!process.windowsStore&&!app.commandLine.hasSwitch('user-data-dir'))
  app.setPath('userData',path.join(app.getPath('appData'),'szViewer'))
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
async function openDonation(){
  try{await shell.openExternal('https://ko-fi.com/devzerosky')}
  catch{dialog.showErrorBox(productName,t.donateError)}
}
async function defaults(){
  asked=true
  if(!windows||(!process.windowsStore&&!await registerImages())){
    dialog.showErrorBox(productName,t.regError)
    return
  }
  try{
    await shell.openExternal(process.windowsStore?'ms-settings:defaultapps':'ms-settings:defaultapps?registeredAppUser=szViewer')
  }catch{
    dialog.showErrorBox(productName,t.settingsError)
  }
}
async function suggestDefault(file){
  if(!windows||process.windowsStore||asked||!image(file))return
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
protocol.registerSchemesAsPrivileged([{scheme:'picture',privileges:{standard:true,secure:true,corsEnabled:true}}])
const readItem=item=>item.file?fs.readFile(item.file):item.read()
function mayAnimate(bytes,ext){
  if(ext==='webp')return bytes.toString('latin1',12,16)==='VP8X'&&!!(bytes[20]&2)
  if(ext==='gif')return true
  // APNG requires acTL before the first IDAT, including in .png files.
  for(let pos=8;pos+8<=bytes.length;pos+=12+bytes.readUInt32BE(pos)){
    const type=bytes.toString('latin1',pos+4,pos+8)
    if(type==='IDAT')return false
    if(type==='acTL')return true
  }
  return true // A metadata chunk may extend past the header probe.
}
function currentItem(url){
  const match=typeof url==='string'&&url.match(/^picture:\/\/set(\d+)\/(\d+)$/)
  return match&&Number(match[1])===generation?items[Number(match[2])]:undefined
}
let confirming=false
async function fileAction(event,key,url,data){
  const entry=currentItem(url)
  if(!entry||event.sender!==win.webContents)return {error:'actionError'}
  try{
    if(key==='animation'&&sprite(entry.name)){
      return await preview(entry,key,readItem,()=>currentItem(url)===entry)
    }
    if(key==='animation'&&/\.(gif|webp|a?png)$/i.test(entry.name)){
      const ext=path.extname(entry.name).slice(1).toLowerCase()
      // Avoid a second full read of ordinary PNG and WebP files.
      if(entry.file&&ext!=='gif'){
        const handle=await fs.open(entry.file,'r')
        try{
          const {buffer,bytesRead}=await handle.read(Buffer.alloc(4096))
          if(!mayAnimate(buffer.subarray(0,bytesRead),ext))return null
        }finally{await handle.close()}
      }
      const bytes=await readItem(entry)
      if(!mayAnimate(bytes,ext)||currentItem(url)!==entry)return null
      return {bytes,type:'image/'+(ext==='apng'?'png':ext)}
    }
    if(key==='reveal'){
      shell.showItemInFolder(entry.file||entry.archive)
      return {}
    }
    if(key==='info'){
      const bytes=await readItem(entry)
      const exif=await require('exifr').parse(bytes,{pick:['Make','Model','DateTimeOriginal','LensModel','ExposureTime','FNumber','ISO','FocalLength']}).catch(()=>null)
      return {size:bytes.length,location:entry.file||entry.archive,exif}
    }
    if(key==='copy'&&data instanceof Uint8Array){
      const bitmap=nativeImage.createFromBuffer(Buffer.from(data))
      if(bitmap.isEmpty())throw Error()
      clipboard.writeImage(bitmap)
      return {copied:true}
    }
    if(key==='trash'){
      if(!entry.file)return {error:'archiveReadOnly'}
      if(confirming)return {}
      confirming=true
      try{
        const {response}=await dialog.showMessageBox(win,{
          type:'warning',message:t.confirmTrash,detail:entry.file,
          buttons:[t.cancel,t.trash],cancelId:0,defaultId:0,noLink:true
        })
        if(response!==1||entry!==currentItem(url))return {}
        if(!(await fs.lstat(entry.file)).isFile())throw Error()
        await shell.trashItem(entry.file)
        const removed=[]
        items.forEach((other,i)=>{
          if(other?.file===entry.file){
            removed.push('picture://set'+generation+'/'+i)
            items[i]=null
          }
        })
        return {removed}
      }finally{confirming=false}
    }
  }catch{return {error:'actionError'}}
  return {error:'actionError'}
}
async function collect(paths,auto){
  const result=[]
  for(const p of paths){
    const stat=await fs.stat(p)
    if(archive(p)&&stat.isFile()){
      if(stat.size>512*1024**2) throw Error()
      const zip=new Zip(p)
      for(const entry of zip.getEntries()){
        if(!entry.isDirectory&&image(entry.entryName)&&entry.header.size<100*1024**2)
          result.push({name:entry.entryName,archive:p,read:()=>entry.getData()})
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
  const profile=app.getPath('userData')
  const preference=path.join(profile,'language.txt')
  let saved
  try{saved=readFileSync(preference,'utf8').trim()}catch{}
  const first=(app.getPreferredSystemLanguages()[0]||'en').split('-')[0]
  const system=first==='zh'?'zh-CN':first
  setLanguage(Object.hasOwn(names,saved)?saved:Object.hasOwn(names,system)?system:'en')
  const translations=()=>({locale,t,productName,version:app.getVersion()})
  ipcMain.on('translations',event=>{event.returnValue=translations()})
  function select(code){
    setLanguage(code)
    win.webContents.send('language',translations())
    try{
      mkdirSync(profile,{recursive:true})
      writeFileSync(preference,code)
    }catch{dialog.showErrorBox(productName,t.saveError)}
  }
  if(windows&&!process.windowsStore)registerImages()
  protocol.handle('picture',async req=>{
    const url=new URL(req.url)
    const item=items[Number(url.pathname.slice(1))]
    try{
      if(url.hostname!=='set'+generation||!item) throw Error()
      const ext=path.extname(item.name).slice(1).toLowerCase()
      const channel=url.searchParams.get('channel')||''
      if(channel&&!['R','G','B','A','RGB'].includes(channel))throw Error()
      const bytes=['tif','tiff','psd','ase','aseprite','dds','tga'].includes(ext)
        ?await preview(item,ext,readItem,()=>currentItem(req.url.split('?')[0])===item,channel)
        :await readItem(item)
      const headers={'Access-Control-Allow-Origin':'null','Content-Type':'image/'+mime[ext]}
      if(ext==='svg')headers['Content-Security-Policy']="default-src 'none'; style-src 'unsafe-inline'; img-src data:"
      return new Response(bytes,{headers})
    }catch{return new Response(null,{status:404})}
  })
  win=new BrowserWindow({width:1060,height:712,minWidth:720,minHeight:450,frame:false,
    icon:path.join(__dirname,'assets','szViewer.ico'),
    backgroundColor:'#101116',webPreferences:{preload:path.join(__dirname,'preload.cjs')}})
  win.removeMenu()
  const syncPin=()=>win.webContents.send('pin-state',win.isAlwaysOnTop())
  win.on('always-on-top-changed',syncPin)
  win.webContents.on('did-finish-load',syncPin)
  const item=(key,accelerator)=>({
    label:t[key],accelerator,click:()=>win.webContents.send('command',key)
  })
  ipcMain.handle('file-action',fileAction)
  const contextMenu=(entry,animated,channel)=>Menu.buildFromTemplate([
    {label:t.file,submenu:[
      item('open','Ctrl+O'),
      item('folder'),
      {type:'separator'},
      {...item('copy','Ctrl+C'),enabled:!!entry},
      {...item('reveal','Ctrl+E'),enabled:!!entry},
      {...item('info','I'),enabled:!!entry},
      {type:'separator'},
      {...item('trash','Ctrl+Delete'),enabled:!!entry?.file},
      item('clear','Ctrl+W')
    ]},
    {label:t.view,submenu:[
      item('in','Plus'),
      item('out','-'),
      item('actual','2'),
      item('fit','F'),
      item('full','Enter'),
      item('reading','Ctrl+M'),
      {label:t.channels,enabled:!!entry,submenu:['RGBA','RGB','R','G','B','A'].map(value=>({
        label:value==='RGB'?'RGB ('+t.ignoreAlpha+')':value,
        type:'radio',checked:value===channel,
        click:()=>win.webContents.send('command','channels',value)
      }))},
      {type:'separator'},
      item('rotate','R'),
      item('left','Shift+R'),
      item('horizontal','H'),
      item('vertical','V'),
      {type:'separator'},
      {...item('pin','T'),type:'checkbox',checked:win.isAlwaysOnTop()}
    ]},
    {label:t.nav,submenu:[
      item('prev','Left'),
      item('next','Right'),
      item('first','Home'),
      item('last','End'),
      {type:'separator'},
      item('play',animated?'Shift+Space':'Space')
    ]},
    ...(animated?[{label:sprite(entry.name)?'Aseprite':t.animation,submenu:[
      item('animPlay','Space'),item('framePrev','['),item('frameNext',']'),
      {type:'separator'},item('pixel','P'),item('grid','B'),
      ...[2,4,8,16].map((n,i)=>({label:n*100+'%',accelerator:String(i+3),
        click:()=>win.webContents.send('command','zoom'+n)}))
    ]}]:[]),
    {label:t.list,submenu:[
      item('panel','Ctrl+P'),
      item('remove','Delete')
    ]},
    {label:t.language,submenu:Object.entries(names).map(([code,label])=>({
      label,type:'radio',checked:locale===code,click:()=>select(code)
    }))},
    {label:t.support,submenu:[
      item('help','F1'),
      {type:'separator'},
      item('donate')
    ]}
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
      const direct=items.findIndex(i=>i.file&&path.resolve(i.file).toLowerCase()===selected)
      const group=direct<0?selected:path.dirname(selected)
      const book=paths.length===1&&(direct<0||auto)
        ?require('node:crypto').createHash('sha256').update(group).digest('hex'):null
      return {book,resume:direct<0,index:Math.max(0,direct),list:items.map((i,n)=>({
        name:i.name,url:'picture://set'+generation+'/'+n,
        bookmark:book?require('node:crypto').createHash('sha256').update(book+i.name).digest('hex'):null
      }))}
    }catch{return {error:'failed'}}
  })
  ipcMain.on('action',(_,a,url,animated,channel)=>{
    if(a==='exit')win.close()
    if(a==='min')win.minimize()
    if(a==='max')win.isMaximized()?win.unmaximize():win.maximize()
    if(a==='full')win.setFullScreen(!win.isFullScreen())
    if(a==='clear'){items=[];generation++;request++}
    if(a==='openDonation')openDonation()
    if(a==='defaults'&&windows)defaults()
    if(a==='pin')win.setAlwaysOnTop(!win.isAlwaysOnTop())
    if(a==='menu'){
      const entry=currentItem(url)
      contextMenu(entry,entry&&animated===true,channel).popup({window:win})
    }
  })
  for(const event of ['enter-full-screen','leave-full-screen'])win.on(event,()=>win.webContents.send('command',event))
  win.webContents.once('did-finish-load',()=>{ready=true;receive([])})
  win.loadFile(path.join(__dirname,'index.html'))
})
app.on('window-all-closed',()=>app.quit())
