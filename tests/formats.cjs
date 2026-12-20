const {app,Menu}=require('electron')
let menu
Menu.prototype.popup=function(){menu=this}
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
const {dds,tga,bc7}=require('./texture-fixtures.cjs')
function gif(count){
  const frames=['00','01'].slice(0,count).map((color,i)=>
    '21f90400'+(i?'1e':'14')+'0000002c0000000001000100000202'+(i?'4c':'44')+'0100')
  return Buffer.from('47494638396101000100800000ffffff000000'+frames.join('')+'3b','hex')
}
function webp(frames){
  function block(name,data){
    const head=Buffer.alloc(8)
    head.write(name)
    head.writeUInt32LE(data.length,4)
    return Buffer.concat([head,data,Buffer.alloc(data.length%2)])
  }
  const flags=Buffer.alloc(10)
  flags[0]=2
  return block('RIFF',Buffer.concat([Buffer.from('WEBP'),block('VP8X',flags),block('ANIM',Buffer.alloc(6)),
    ...frames.map((bytes,i)=>{
      const head=Buffer.alloc(16)
      head.writeUIntLE(i?300:200,12,3)
      const start=bytes.indexOf('VP8 ')
      assert(start>=12)
      return block('ANMF',Buffer.concat([head,bytes.subarray(start)]))
    })]))
}
const samples={
  '1.svg':Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="18" height="12"><rect width="18" height="12" fill="white"/></svg>'),
  '2.apng':animated,'3.TIF':tiff,'4.tiff':tiff,
  '5.psd':require('ag-psd').writePsdBuffer({width,height,imageData:{width,height,data}}),
  '6.TGA':tga(2,32,width,height,Buffer.alloc(width*height*4,Buffer.of(17,64,200,0)),40),
  '7.dds':dds(98,Buffer.alloc(Math.ceil(width/4)*Math.ceil(height/4)*16,bc7),width,height)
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
        assert.equal(await run('files.length'),Object.keys(samples).length)
        for(const [i,name] of Object.keys(samples).entries()){
          await run('show('+i+')')
          assert.deepEqual(await run('[files[index].name,dimensions().width,dimensions().height,!!animation]'),[name,width,height,name==='2.apng'])
          assert(await run('snapshot().then(bytes=>bytes.length>0)'))
          const pixel=async channel=>{
            await run('setChannel('+JSON.stringify(channel)+')')
            const png=await run('snapshot().then(bytes=>Array.from(bytes))')
            return [...require('pngjs').PNG.sync.read(Buffer.from(png)).data.slice(0,4)]
          }
          if(name==='6.TGA'){
            assert.deepEqual(await pixel('RGB'),[200,64,17,255])
            for(const [c,v] of Object.entries({R:200,G:64,B:17,A:0}))
              assert.deepEqual(await pixel(c),[v,v,v,255])
          }
          if(name==='7.dds')assert.deepEqual(await pixel('R'),[254,254,254,255])
          if(name==='2.apng')assert.deepEqual(await pixel('A'),[255,255,255,255])
          await run('setChannel("RGBA")')
          console.log('PASS',path.basename(target),name)
        }
      }
      const stills=(await run(`['white','black'].map(color=>{
        const c=document.createElement('canvas')
        c.width=c.height=1
        const ctx=c.getContext('2d')
        ctx.fillStyle=color
        ctx.fillRect(0,0,1,1)
        return c.toDataURL('image/webp').split(',')[1]
      })`)).map(s=>Buffer.from(s,'base64'))
      for(const [name,bytes] of Object.entries({'motion.gif':gif(2),'motion.webp':webp(stills),'motion.png':animated,'still.gif':gif(1),'still.webp':stills[0]})){
        const target=path.resolve('.runtime',name)
        fs.writeFileSync(target,bytes)
        await run('auto.checked=false;openFiles('+JSON.stringify([target])+')')
        if(name.startsWith('still'))assert(await run('!animation&&!pic.hidden&&id("animation").hidden'))
        else{
          assert(await run('!!tick&&animation.count===2&&!id("animation").hidden'),name)
          await run('command("menu");viewer.translations()')
          assert(menu.items.some(i=>i.submenu?.items.some(j=>j.accelerator==='Shift+Space')))
          assert(await run(`new Promise(resolve=>{
            const start=frame
            const poll=setInterval(()=>{if(frame!==start){clearInterval(poll);resolve(true)}},20)
            setTimeout(()=>{clearInterval(poll);resolve(false)},1500)
          })`))
          await run('playback(false);renderFrame(0)')
          assert(await run('spriteCanvas.getContext("2d").getImageData(0,0,1,1).data[0]>240'))
          await run('command("frameNext")')
          assert.deepEqual(await run('[frame,timeline.value,animation.duration]'),[1,'1',name.endsWith('png')?200:300])
          assert(await run('spriteCanvas.getContext("2d").getImageData(0,0,1,1).data[0]<15'))
          await run('setChannel("A")')
          const point=await run(`new Promise(resolve=>{
            zoom(16)
            requestAnimationFrame(()=>requestAnimationFrame(()=>{
              const r=surface().getBoundingClientRect()
              resolve({x:Math.floor(r.left+r.width/2),y:Math.floor(r.top+r.height/2),width:1,height:1})
            }))
          })`)
          const screen=await win.webContents.capturePage(point)
          assert(screen.toBitmap()[0]>245,'alpha on screen')
          const alpha=await run('snapshot().then(bytes=>Array.from(bytes))')
          assert.deepEqual([...require('pngjs').PNG.sync.read(Buffer.from(alpha)).data.slice(0,4)],[255,255,255,255])
          await run('setChannel("RGBA")')
          await run('command("framePrev")')
          assert.equal(await run('frame'),0)
          await run('for(const n of [1,0,1]){timeline.value=n;timeline.dispatchEvent(new Event("input"))}')
          for(let i=0;i<40&&await run('animation.decoding');i++)await new Promise(r=>setTimeout(r,25))
          assert(await run('frame===1&&!tick&&!animation.decoding'))
          assert(await run('snapshot().then(bytes=>bytes.length>0)'))
        }
        console.log('PASS',name)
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
      for(const layout of ['spread','strip']){
        await run('options.layout='+JSON.stringify(layout)+';rebuild(1)')
        assert(await run('animation.count===2&&page.parentElement.dataset.index==="1"&&!spriteCanvas.hidden'))
        await run('playback(false);renderFrame(0)')
        await run('command("frameNext")')
        assert(await run('frame===1&&!tick&&spriteCanvas.getContext("2d").getImageData(0,0,1,1).data[0]===0'))
        await run('show(0)')
        assert(await run('!animation&&!pic.hidden&&page.parentElement.dataset.index==="0"'))
        console.log('PASS animation in',layout)
      }
      await run('command("clear")')
      app.exit(0)
    }catch(e){console.error(e);app.exit(1)}
  })
})
require('../main.cjs')
setTimeout(()=>app.exit(2),30000)
