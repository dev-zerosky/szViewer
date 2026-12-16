const path=require('node:path')
const {existsSync}=require('node:fs')
const {VelopackApp,UpdateManager,GithubSource}=require('velopack')
const {unregister}=require('./associations.cjs')
const repository='https://github.com/dev-zerosky/szViewer'

function initialize(extensions){
  VelopackApp.build()
    .setAutoApplyOnStartup(true)
    .onBeforeUninstallFastCallback(()=>unregister(process.execPath,extensions))
    .run()
}

function schedule(manager){
  let busy=false,downloaded=false
  return async function check(){
    if(busy||downloaded)return
    busy=true
    try{
      if(manager.getUpdatePendingRestart()){downloaded=true;return}
      const update=await manager.checkForUpdatesAsync()
      if(!update)return
      await manager.downloadUpdateAsync(update)
      downloaded=true
    }catch(error){
      console.warn('Update check failed:',error.message)
    }finally{
      busy=false
    }
  }
}

function start(app){
  if(!existsSync(path.resolve(path.dirname(process.execPath),'..','Update.exe')))return
  try{
    const manager=new UpdateManager(new GithubSource(repository,undefined,false))
    if(manager.isPortable())return
    const check=schedule(manager)
    const first=setTimeout(check,5000)
    const interval=setInterval(check,4*60*60*1000)
    app.once('will-quit',()=>{clearTimeout(first);clearInterval(interval)})
  }catch(error){
    console.warn('Updater unavailable:',error.message)
  }
}
module.exports={initialize,start,schedule}
