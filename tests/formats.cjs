const {app}=require('electron')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {crc32,deflateSync}=require('node:zlib')
const Zip=require('adm-zip')
const folder=path.resolve('.runtime/formats')
fs.mkdirSync(folder,{recursive:true})
const width=18,height=12
const data=new Uint8ClampedArray(width*height*4).fill(255)
function uint(n){
  const b=Buffer.alloc(4)
  b.writeUInt32BE(n)
  return b
}
function chunk(type,...parts){
  const bytes=Buffer.concat([Buffer.from(type),...parts])
  return Buffer.concat([uint(bytes.length-4),bytes,uint(crc32(bytes))])
}
function frame(value){
  return deflateSync(Buffer.concat(Array.from({length:height},()=>Buffer.concat([Buffer.of(0),Buffer.alloc(width*3,value)]))))
}
const size=Buffer.concat([uint(width),uint(height)])
const control=n=>chunk('fcTL',uint(n),size,uint(0),uint(0),Buffer.of(0,1,0,5,0,0))
const animated=Buffer.concat([
  Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',size,Buffer.of(8,2,0,0,0)),
  chunk('acTL',uint(2),uint(0)),control(0),chunk('IDAT',frame(255)),
  control(1),chunk('fdAT',uint(2),frame(0)),chunk('IEND')
])
const tiff=Buffer.from(require('utif').encodeImage(data,width,height))
const samples={
  '1.svg':Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="18" height="12"><rect width="18" height="12" fill="white"/></svg>'),
  '2.apng':animated,'3.TIF':tiff,'4.tiff':tiff,
  '5.psd':require('ag-psd').writePsdBuffer({width,height,imageData:{width,height,data}})
}
const archive=path.resolve('.runtime/formats.cbz')
const zip=new Zip()
for(const [name,bytes] of Object.entries(samples)){
  fs.writeFileSync(path.join(folder,name),bytes)
  zip.addFile(name,bytes)
}
zip.writeZip(archive)
app.once('browser-window-created',(_,win)=>{
  win.webContents.on('console-message',e=>console.log(e.message))
  win.webContents.once('did-finish-load',async()=>{
    const run=s=>win.webContents.executeJavaScript(s)
    try{
      console.log('Electron',process.versions.electron)
      for(const target of [folder,archive]){
        await run('openFiles('+JSON.stringify([target])+')')
        assert.equal(await run('files.length'),5)
        for(const [i,name] of Object.keys(samples).entries()){
          await run('show('+i+');pic.decode()')
          assert.deepEqual(await run('[files[index].name,pic.naturalWidth,pic.naturalHeight]'),[name,width,height])
          assert(await run('snapshot().then(bytes=>bytes.length>0)'))
          console.log('PASS',path.basename(target),name)
        }
      }
      const {sample}=require('./ase-fixtures.cjs')
      const sprite=path.resolve('.runtime/test.aseprite')
      fs.writeFileSync(sprite,sample)
      const packed=path.resolve('.runtime/sprites.zip')
      const sprites=new Zip()
      sprites.addFile('sprites/test.ASE',sample)
      sprites.writeZip(packed)
      for(const target of [sprite,packed]){
        await run('auto.checked=false;openFiles('+JSON.stringify([target])+')')
        for(let i=0;i<80&&!await run('!!animation');i++)await new Promise(r=>setTimeout(r,50))
        assert(await run('!!tick && !spriteCanvas.hidden && !id("animation").hidden'))
        assert(await run('new Promise(resolve=>{const before=frame;const id=setInterval(()=>{if(frame!==before){clearInterval(id);resolve(true)}},15);setTimeout(()=>{clearInterval(id);resolve(false)},1500)})'))
        await run('command("animPlay");renderFrame(0);command("frameNext");command("zoom16")')
        assert.deepEqual(await run('[frame,scale,tick,id("duration").textContent]'),[1,16,null,'220 ms'])
        assert.deepEqual(await run('[...spriteCanvas.getContext("2d").getImageData(1,0,1,1).data]'),[255,0,0,255])
        assert(await run('snapshot().then(bytes=>bytes.length>0)'))
        await run('command("framePrev");command("grid");command("pixel")')
        assert.equal(await run('frame'),0)
        await run('command("grid");command("pixel");if(side.hidden)command("panel");list.querySelector("img").decode()')
        console.log('PASS',path.basename(target))
      }
      await run('openFiles('+JSON.stringify([folder])+').then(()=>pic.decode())')
      assert(await run('!animation && !tick && id("animation").hidden'))
      app.exit(0)
    }catch(e){console.error(e);app.exit(1)}
  })
})
require('../main.cjs')
setTimeout(()=>app.exit(2),30000)
