const {app,shell,dialog,clipboard,nativeImage,Menu}=require('electron')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const Zip=require('adm-zip')
const dir=path.join(__dirname,'../.runtime/viewer-fixtures')
fs.mkdirSync(dir,{recursive:true})
const png=nativeImage.createFromBitmap(Buffer.alloc(48*24*4,255),{width:48,height:24}).toPNG()
const zip=new Zip()
for(const name of ['10.png','2.png']){
  fs.writeFileSync(path.join(dir,name),png)
  zip.addFile(name,png)
}
const archive=path.join(dir,'images.cbz')
zip.writeZip(archive)
// JPEG APP1 segment with a little-endian TIFF Model tag.
const jpeg=nativeImage.createFromBuffer(png).toJPEG(90)
const model=Buffer.from('ffe1002845786966000049492a0008000000010010010200060000001a00000000000000546573745800','hex')
const camera=path.join(__dirname,'../.runtime/viewer-camera.jpg')
fs.writeFileSync(camera,Buffer.concat([jpeg.subarray(0,2),model,jpeg.subarray(2)]))
let copied,revealed,trashed,confirm=false,menu
clipboard.writeImage=image=>{copied=image.getSize()}
shell.showItemInFolder=p=>{revealed=p}
shell.trashItem=async p=>{trashed=p}
dialog.showMessageBox=async()=>({response:confirm?1:0})
Menu.prototype.popup=function(){menu=this}
app.once('browser-window-created',(_,win)=>{
  win.webContents.on('console-message',e=>console.log(e.message))
  win.webContents.once('did-finish-load',async()=>{
    const run=code=>win.webContents.executeJavaScript(code)
    const open=p=>run('openFiles('+JSON.stringify([p])+').then(()=>pic.decode())')
    const key=(key,opts={})=>run('window.dispatchEvent(new KeyboardEvent("keydown",'+JSON.stringify({key,...opts})+'))')
    try{
      if(process.platform==='win32')assert.match(app.getLocale(),/^en(-US)?$/i)
      console.log('Native locale:',app.getLocale(),'UI:',await run('document.documentElement.lang'))
      await open(dir)
      const input=win.webContents.debugger
      input.attach()
      await input.sendCommand('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5})
      const touch=(type,...points)=>input.sendCommand('Input.dispatchTouchEvent',{
        type:'touch'+type,touchPoints:points.map(([x,y],id)=>({x,y,id}))
      })
      const swipe=async(a,b)=>{
        await touch('Start',a)
        await touch('Move',b)
        await touch('End')
        await run('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
      }
      const doubleTap=async()=>{
        for(let i=0;i<2;i++){
          await touch('Start',[400,250])
          await touch('End')
        }
      }
      await swipe([450,250],[280,250])
      assert.equal(await run('index'),1)
      await swipe([280,250],[450,250])
      assert.equal(await run('index'),0)
      await swipe([400,150],[405,290])
      assert.equal(await run('index'),0)
      await doubleTap()
      assert(await run('scale===2&&!fit'))
      await doubleTap()
      assert(await run('fit&&scale===1&&!document.body.classList.contains("full")'))
      await touch('Start',[390,250],[410,250])
      await touch('Move',[200,250],[600,250])
      await touch('End')
      assert(await run('scale===20&&index===0'))
      await run('zoom(32)')
      await swipe([450,250],[350,250])
      assert(await run('x<0&&index===0'))
      await touch('Start',[100,250],[700,250])
      await touch('Move',[398,250],[402,250])
      await touch('End')
      assert(await run('fit&&scale===1&&index===0'))
      input.detach()
      console.log('PASS touch gestures')
      assert(await run(`(async()=>{
        const before=pic
        command('rotate')
        const transform=before.style.transform
        const decode=HTMLImageElement.prototype.decode
        let release,started
        const decoding=new Promise(resolve=>started=resolve)
        const gate=new Promise(resolve=>release=resolve)
        HTMLImageElement.prototype.decode=()=>{started();return gate}
        const first=show(index+1)
        await decoding
        HTMLImageElement.prototype.decode=decode
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
        const intact=before.isConnected&&!before.hidden&&before.naturalWidth>0&&before.style.transform===transform
        await show(index-1)
        release()
        await first
        return intact&&!pic.hidden&&pic.src===files[index].url&&angle===0
      })()`))
      await key('End')
      assert.equal(await run('files[index].name'),'10.png')
      await key('Home')
      assert.equal(await run('files[index].name'),'2.png')
      await run('new Promise(resolve=>{function ready(){if(loading)requestAnimationFrame(ready);else resolve()}ready()})')
      await key('ㅗ',{code:'KeyH'})
      await key('V')
      assert.deepEqual(await run('[flipX,flipY]'),[-1,-1])
      await key('Process',{code:'KeyR',shiftKey:true})
      assert.equal(await run('angle'),270)
      await run('pic.decode().then(()=>command("copy"))')
      assert.deepEqual(copied,{width:24,height:48})
      await run('command("info")')
      assert(await run('id("details").open && $("#details dl").textContent.includes("48 × 24")'))
      await run('id("done").click()')
      await key('T')
      await run('viewer.translations()')
      assert(win.isAlwaysOnTop())
      assert.equal(await run('id("pin").ariaPressed'),'true')
      await run('id("pin").click();viewer.translations()')
      assert(!win.isAlwaysOnTop())
      assert.equal(await run('id("pin").ariaPressed'),'false')
      assert(await run('id("pin").nextElementSibling===id("min")'))
      await run('command("trash")')
      assert.equal(trashed,undefined)
      confirm=true
      await run('command("trash")')
      assert.equal(trashed,path.join(dir,'2.png'))
      assert.equal(await run('files.length'),1)
      await open(archive)
      await run('command("reveal")')
      assert.equal(revealed,archive)
      await run('command("menu");viewer.translations()')
      assert.equal(menu.items[0].submenu.items.find(i=>i.accelerator==='Ctrl+Delete').enabled,false)
      await run('command("trash")')
      assert.equal(await run('files.length'),2)
      await run('command("copy")')
      assert.deepEqual(copied,{width:48,height:24})
      await run('auto.checked=false')
      await open(camera)
      await run('command("info")')
      assert(await run('$("#details dl").textContent.includes("TestX")'))
      console.log('PASS viewer commands')
      app.exit(0)
    }catch(e){console.error(e);app.exit(1)}
  })
})
require('../main.cjs')
setTimeout(()=>app.exit(2),20000)
