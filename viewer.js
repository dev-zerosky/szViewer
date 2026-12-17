const $=s=>document.querySelector(s), id=s=>document.getElementById(s)
const stage=$('section'),side=$('aside'),list=id('list'),auto=$('input')
let pic=id('photo'),pending=null,loading=false
let files=[],index=0,scale=1,x=0,y=0,angle=0,fit=true,timer,toast,drag
let t
let flipX=1,flipY=1
const spriteCanvas=id('sprite'),timeline=id('timeline'),magnify=id('magnify')
let animation=null,frame=0,tick=null,revision=0
const surface=()=>animation?spriteCanvas:pic
const dimensions=()=>animation||{width:pic.naturalWidth,height:pic.naturalHeight}
function translate(data){
  t=data.t
  document.documentElement.lang=data.locale
  $('h1').textContent=t.welcome
  $('#welcome p').textContent=t.hint
  $('h2').textContent=t.help
  $('#details h2').textContent=t.info
  id('done').textContent=t.ok
  id('listTitle').textContent=t.list
  id('autoLabel').textContent=t.auto
  for(const key of ['open','folder','ok'])id(key).textContent=t[key]
  const hints={help:'F1',pin:'T',browse:'Ctrl+O',play:'Space',rotate:'R',panel:'Ctrl+P',full:'Enter',fit:'F',actual:'2',
    framePrev:'[',frameNext:']',animPlay:'Space',pixel:'P',grid:'B'}
  document.querySelectorAll('button[data-icon],#actual').forEach(btn=>{
    const key=btn.id, shortcut=hints[key]
    btn.title=t[key==='browse'?'open':key]+(shortcut?' ('+shortcut+')':'')
    btn.setAttribute('aria-label',btn.title)
  })
  const rows=[
    ['Ctrl+O / Ctrl+W',t.open+' / '+t.clear],
    ['Ctrl+P',t.list],['Ctrl+Shift+D',t.defaults],
    ['Ctrl+C',t.copy],['Ctrl+E',t.reveal],['I',t.info],['T',t.pin],
    ['Home / End',t.first+' / '+t.last],
    ['H / V',t.horizontal+' / '+t.vertical],['Shift+R',t.left],
    ['Ctrl+Delete',t.trash],
    ['← → / PgUp PgDn',t.prev+' / '+t.next],['Space / Shift+Space',t.slides],
    [t.animation+' · Space',t.animPlay],['[ / ]',t.framePrev+' / '+t.frameNext],
    ['P / B',t.pixel+' / '+t.grid],['3 · 4 · 5 · 6','200% · 400% · 800% · 1600%'],
    [t.wheel,t.zoomPan],['1 · 2 · 3','50% · 100% · 200%'],
    ['F / R',t.fit+' / '+t.rotate],['Enter / '+t.double,t.full],['Delete',t.remove]
  ]
  if(navigator.maxTouchPoints)rows.push([t.touch,t.gestures])
  id('shortcuts').replaceChildren(...rows.flat().map(value=>{
    const span=document.createElement('span')
    span.textContent=value
    return span
  }))
  $('output').hidden=true
  timeline.setAttribute('aria-label',t.frame)
  magnify.setAttribute('aria-label',t.in)
  if(animation)updateFrameLabels()
}
const initial=viewer.translations()
id('appName').textContent=document.title='szViewer '+initial.version
translate(initial)
viewer.onLanguage(translate)
function icon(el,name){
  const dir=name==='pin'?'./assets':'./node_modules/lucide-static/icons'
  el.style.setProperty('--icon','url("'+dir+'/'+name+'.svg")')
}
document.querySelectorAll('[data-icon]').forEach(el=>icon(el,el.dataset.icon))
auto.checked=localStorage.auto!=='false'
auto.onchange=()=>localStorage.auto=auto.checked
side.style.setProperty('--w',localStorage.width||'260px')
function message(t){
  const out=$('output')
  out.textContent=t
  out.hidden=false
  clearTimeout(toast)
  toast=setTimeout(()=>out.hidden=true,3000)
}
function updateFrameLabels(){
  id('frameCount').textContent=t.frame+' '+(frame+1)+' / '+animation.count
  id('duration').textContent=animation.duration+' ms'
  id('play').title=t.play+' (Shift+Space)'
  id('play').setAttribute('aria-label',id('play').title)
}
// Keep compressed data in ImageDecoder and release each decoded frame after drawing.
async function loadAnimation(file,request){
  const source=await viewer.fileAction('animation',file.url)
  if(request!==revision)return
  if(source?.frames?.length)return {...source,count:source.frames.length}
  if(/\.(aseprite|ase)$/i.test(file.name))throw Error()
  if(!source?.bytes||!window.ImageDecoder)return
  let decoder
  try{
    decoder=new ImageDecoder({type:source.type,data:source.bytes,preferAnimation:true})
    await decoder.tracks.ready
    const count=decoder.tracks.selectedTrack?.frameCount
    if(count>1&&request===revision){
      const {image}=await decoder.decode({frameIndex:0})
      if(request===revision)return {decoder,count,width:image.displayWidth,height:image.displayHeight,first:image}
      image.close()
    }
  }catch{
    // Fall back to the browser image element for unsupported streams.
  }
  decoder?.close()
}
async function renderFrame(n){
  const active=animation
  const {width,height,count,decoder,frames}=active
  const target=active.target=(n+count)%count
  const ctx=spriteCanvas.getContext('2d')
  if(decoder){
    const ticket=++active.ticket
    let image
    try{
      if(active.first){
        image=active.first
        active.first=null
      }else{
        if(active.decoding)decoder.reset()
        active.decoding=true
        image=(await decoder.decode({frameIndex:target})).image
      }
      if(animation!==active||ticket!==active.ticket)return
      ctx.globalCompositeOperation='copy'
      ctx.drawImage(image,0,0)
      active.duration=Math.max(1,(image.duration||100000)/1000)
    }catch{
      if(animation===active&&ticket===active.ticket){playback(false);message(t.decode)}
      return
    }finally{
      if(ticket===active.ticket)active.decoding=false
      image?.close()
    }
  }else{
    const pixels=frames[target].data
    const data=new Uint8ClampedArray(pixels.buffer,pixels.byteOffset,pixels.byteLength)
    ctx.putImageData(new ImageData(data,width,height),0,0)
    active.duration=frames[target].duration
  }
  frame=target
  timeline.value=frame
  updateFrameLabels()
}
let playId=0
function playback(start){
  const session=++playId
  clearTimeout(tick)
  tick=null
  if(start&&animation?.count>1){
    let deadline=performance.now()+animation.duration
    async function advance(){
      if(session!==playId)return
      if(performance.now()>=deadline){
        await renderFrame(frame+1)
        if(session!==playId)return
        const now=performance.now(),duration=animation.duration
        deadline=deadline+duration>now?deadline+duration:now+duration
      }
      tick=setTimeout(advance,Math.max(1,Math.ceil(deadline-performance.now())))
    }
    tick=setTimeout(advance,animation.duration)
  }
  icon(id('animPlay'),tick?'pause':'play')
}
function spriteOptions(){
  const pixel=localStorage.pixel!=='false',grid=localStorage.grid!=='false'
  spriteCanvas.classList.toggle('crisp',pixel)
  stage.classList.toggle('checker',grid&&!!animation)
  for(const [key,on] of Object.entries({pixel,grid})){
    id(key).classList.toggle('on',on)
    id(key).setAttribute('aria-pressed',String(on))
  }
}
function displaySprite(result){
  animation=result
  animation.ticket=0
  spriteCanvas.width=result.width
  spriteCanvas.height=result.height
  timeline.max=result.count-1
  for(const key of ['framePrev','frameNext','animPlay','timeline'])id(key).disabled=!Number(timeline.max)
  id('animation').hidden=false
  spriteCanvas.hidden=false
  id('size').textContent=result.width+' × '+result.height
  spriteOptions()
  renderFrame(0)
  draw()
  playback(true)
  if(result.partial)message(t.partial)
}
timeline.oninput=()=>{playback(false);renderFrame(Number(timeline.value))}
magnify.onchange=()=>{if(magnify.selectedIndex)zoom(parseInt(magnify.value)/100);magnify.blur()}
function fitScale(){
  const {width,height}=dimensions()
  return angle%180?Math.min(1,stage.clientWidth/height,stage.clientHeight/width)
    :Math.min(1,stage.clientWidth/width,stage.clientHeight/height)
}
function draw(){
  const {width,height}=dimensions()
  if(!width)return
  const flip=angle%180!==0
  const w=flip?height:width,h=flip?width:height
  if(fit)scale=fitScale()
  const clamp=(v,n)=>Math.sign(v)*Math.min(Math.abs(v),Math.max(0,n/2))
  x=clamp(x,w*scale-stage.clientWidth)
  y=clamp(y,h*scale-stage.clientHeight)
  surface().style.transform='translate('+x+'px,'+y+'px) scale('+flipX*scale+','+flipY*scale+') rotate('+angle+'deg)'
  id('actual').textContent=+(scale*100).toFixed(1)+'%'
  if(animation){
    magnify.options[0].textContent=id('actual').textContent
    magnify.options[0].hidden=true
    magnify.selectedIndex=Math.max(0,[0,1,2,4,8,16].indexOf(scale))
  }
}
new ResizeObserver(draw).observe(stage)
function zoom(s,a=0,b=0){
  if(!dimensions().width)return
  fit=false
  s=Math.max(.001,Math.min(32,s))
  x=a+(x-a)*s/scale
  y=b+(y-b)*s/scale
  scale=s
  draw()
}
function slideshow(start){
  clearInterval(timer)
  timer=start&&files.length>1?setInterval(()=>show(index+1),3000):null
  icon(id('play'),timer?'pause':'play')
}
function resetView(){
  cancelTouch()
  playback(false)
  animation?.decoder?.close()
  animation=null
  spriteCanvas.hidden=id('animation').hidden=true
  spriteCanvas.width=0
  stage.classList.remove('checker')
  id('play').title=t.play+' (Space)'
  id('play').setAttribute('aria-label',id('play').title)
  x=y=angle=0
  flipX=flipY=1
  fit=true
  id('size').textContent=''
  id('actual').textContent='100%'
  pic.hidden=true
  pic.removeAttribute('src')
}
async function show(n){
  const request=++revision
  if(pending)pending.removeAttribute('src')
  pending=null
  const len=files.length
  index=len?(n+len)%len:0
  id('welcome').hidden=!!len
  stage.classList.toggle('loaded',!!len)
  id('title').textContent=files[index]?.name||''
  id('pos').textContent=(len?index+1:0)+' / '+len
  id('count').textContent=len
  for(const k of ['prev','next','play','rotate','in','out','fit','actual'])
    id(k).disabled=len<(['prev','next','play'].includes(k)?2:1)
  loading=!!len
  if(!len)return resetView()
  list.querySelector('.on')?.classList.remove('on')
  const row=list.children[index]
  row.classList.add('on')
  row.scrollIntoView({block:'nearest'})
  // Keep the current surface and transform intact until the replacement is ready.
  const file=files[index]
  try{
    const result=/\.(aseprite|ase|gif|webp|a?png)$/i.test(file.name)?await loadAnimation(file,request):null
    if(request!==revision)return
    if(result){
      resetView()
      displaySprite(result)
    }else{
      const next=pending=new Image()
      next.crossOrigin='anonymous'
      next.draggable=false
      next.src=file.url
      await next.decode()
      if(request!==revision)return
      resetView()
      next.id='photo'
      pic.replaceWith(next)
      pic=next
      id('size').textContent=pic.naturalWidth+' × '+pic.naturalHeight
      draw()
    }
  }catch{
    if(request===revision){resetView();message(t.decode)}
  }finally{
    if(request===revision){pending=null;loading=false}
  }
}
function rebuild(n){
  slideshow(false)
  list.replaceChildren(...files.map(({name,url},i)=>{
    const row=document.createElement('button'),thumb=new Image(),label=document.createElement('span')
    thumb.loading='lazy'
    thumb.src=url
    label.textContent=row.title=name
    row.append(thumb,label)
    row.onclick=()=>show(i)
    return row
  }))
  return show(n)
}
async function openFiles(source){
  const result=await viewer.open(source,auto.checked)
  if(!result)return
  if(result.error)return message(t[result.error])
  files=result.list
  return rebuild(result.index)
}
function showInfo(file,result){
  const ex=result.exif||{}
  const {width,height}=dimensions()
  const rows=[
    [t.filename,file.name],[t.location,result.location],
    [t.dimensions,width?width+' × '+height+' px':'—'],
    [t.bytes,result.size.toLocaleString(document.documentElement.lang)+' B'],
    [t.camera,[ex.Make,ex.Model].filter(Boolean).join(' ')],
    [t.taken,ex.DateTimeOriginal instanceof Date?ex.DateTimeOriginal.toLocaleString(document.documentElement.lang):ex.DateTimeOriginal],
    [t.lens,ex.LensModel],['ISO',ex.ISO],
    [t.exposure,ex.ExposureTime&&(ex.ExposureTime<1?'1/'+Math.round(1/ex.ExposureTime):ex.ExposureTime)+' s'],
    [t.aperture,ex.FNumber&&'ƒ/'+ex.FNumber],[t.focal,ex.FocalLength&&ex.FocalLength+' mm']
  ]
  if(animation)rows.push([t.frame,animation.count])
  else if(!rows.slice(4).some(([,value])=>value))rows.push(['EXIF',t.noExif])
  const dl=$('#details dl')
  dl.replaceChildren()
  for(const [key,value] of rows){
    if(!value)continue
    const dt=document.createElement('dt'),dd=document.createElement('dd')
    dt.textContent=key
    dd.textContent=value
    dl.append(dt,dd)
  }
  id('details').showModal()
}
async function snapshot(){
  const {width,height}=dimensions()
  if(surface().hidden||!width)throw Error()
  const canvas=document.createElement('canvas')
  const sideways=angle%180!==0
  canvas.width=sideways?height:width
  canvas.height=sideways?width:height
  const ctx=canvas.getContext('2d')
  ctx.translate(canvas.width/2,canvas.height/2)
  ctx.scale(flipX,flipY)
  ctx.rotate(angle*Math.PI/180)
  ctx.drawImage(surface(),-width/2,-height/2)
  const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
  return new Uint8Array(await png.arrayBuffer())
}
async function fileCommand(key){
  const file=files[index]
  if(!file||loading)return
  if(key==='trash'||key==='info')slideshow(false)
  try{
    const data=key==='copy'?await snapshot():undefined
    const result=await viewer.fileAction(key,file.url,data)
    if(result.error)return message(t[result.error])
    if(result.copied)message(t.copied)
    if(key==='info'&&files[index]===file&&!$('dialog[open]'))showInfo(file,result)
    if(result.removed&&files.includes(file)){
      const active=files[index]
      files=files.filter(f=>!result.removed.includes(f.url))
      rebuild(files.includes(active)?files.indexOf(active):Math.max(0,Math.min(index,files.length-1)))
      if(!files.length)viewer.action('clear')
    }
  }catch{message(t.actionError)}
}
function command(k){
  switch(k){
    case 'pixel':case 'grid':
      if(animation){localStorage[k]=localStorage[k]==='false';spriteOptions()}
      break
    case 'framePrev':case 'frameNext':
      if(animation){playback(false);return renderFrame(animation.target+(k==='frameNext'?1:-1))}
      break
    case 'animPlay':if(animation)playback(!tick);break
    case 'zoom2':case 'zoom4':case 'zoom8':case 'zoom16':zoom(Number(k.slice(4)));break
    case 'copy':case 'info':case 'reveal':case 'trash':return fileCommand(k)
    case 'menu':return viewer.action('menu',files[index]?.url,!!animation&&!loading)
    case 'open':case 'browse':return openFiles('file')
    case 'folder':return openFiles('folder')
    case 'panel':case 'hide':
      side.hidden=!side.hidden
      id('panel').classList.toggle('on',!side.hidden)
      list.children[index]?.scrollIntoView({block:'nearest'})
      break
    case 'clear':files=[];rebuild(0);viewer.action('clear');break
    case 'remove':
      files.splice(index,1)
      rebuild(Math.max(0,Math.min(index,files.length-1)))
      if(!files.length)viewer.action('clear')
      break
    case 'prev':show(index-1);break
    case 'next':show(index+1);break
    case 'first':show(0);break
    case 'last':show(files.length-1);break
    case 'play':slideshow(!timer);break
    case 'left':case 'rotate':
      angle=(angle+(k==='left'?270:90))%360
      ;[flipX,flipY]=[flipY,flipX]
      draw();break
    case 'horizontal':flipX*=-1;draw();break
    case 'vertical':flipY*=-1;draw();break
    case 'fit':fit=true;x=y=0;draw();break
    case 'actual':zoom(1);break
    case 'in':zoom(scale*1.25);break
    case 'out':zoom(scale/1.25);break
    case 'help':$('dialog').showModal();break
    case 'ok':$('dialog').close();break
    case 'enter-full-screen':case 'leave-full-screen':
      document.body.classList.toggle('full',k.startsWith('enter'));break
    default:viewer.action(k)
  }
}
viewer.listen(command)
viewer.onPin(pinned=>id('pin').setAttribute('aria-pressed',String(pinned)))
viewer.onFiles(openFiles)
document.querySelectorAll('button:not(#done)').forEach(btn=>btn.onclick=()=>command(btn.id))
window.oncontextmenu=e=>{e.preventDefault();if(!$('dialog[open]'))command('menu')}
window.onkeydown=e=>{
  if($('dialog[open]')||e.altKey||e.metaKey)return
  // Korean input can report a jamo or "Process" instead of the shortcut letter.
  const key=/^Key[A-Z]$/.test(e.code)&&!/^[a-z]$/i.test(e.key)
    ? e.code.slice(3).toLowerCase():e.key.toLowerCase()
  if(e.ctrlKey&&e.shiftKey&&key==='d'){
    e.preventDefault()
    return command('defaults')
  }
  if(key==='escape'){
    slideshow(false)
    if(animation)playback(false)
    if(document.body.classList.contains('full'))command('full')
    return
  }
  if(e.target===auto&&key===' ')return
  if(e.target===magnify||e.target===timeline&&key.startsWith('arrow'))return
  if(!e.ctrlKey&&animation&&!e.shiftKey){
    const action={' ':'animPlay','[':'framePrev',']':'frameNext',p:'pixel',b:'grid'}[key]
    if(action){e.preventDefault();return command(action)}
  }
  if(!e.ctrlKey&&['1','2','3','4','5','6'].includes(key))return zoom(2**(Number(key)-2))
  if(key==='delete'&&(e.repeat||e.shiftKey))return
  const action=e.ctrlKey?{o:'open',p:'panel',w:'clear',c:'copy',e:'reveal',delete:'trash'}[key]:
    {home:'first',end:'last',h:'horizontal',v:'vertical',t:'pin',i:'info',
      arrowleft:'prev',arrowright:'next',pageup:'prev',pagedown:'next',' ':'play',enter:'full',f:'fit',r:e.shiftKey?'left':'rotate',delete:'remove',f1:'help','+':'in','=':'in','-':'out'}[key]
  if(action){e.preventDefault();command(action)}
}
stage.ondblclick=e=>{if(!e.sourceCapabilities?.firesTouchEvents&&!e.target.closest('button'))command('full')}
stage.onwheel=e=>zoom(scale*(e.deltaY<0?1.15:1/1.15),e.clientX-stage.clientWidth/2,e.clientY-stage.getBoundingClientRect().top-stage.clientHeight/2)
stage.onpointerdown=e=>{
  if(e.pointerType==='touch'||e.button||surface().hidden)return
  stage.setPointerCapture(e.pointerId)
  drag=[e.clientX-x,e.clientY-y]
}
stage.onpointermove=e=>{if(drag&&e.pointerType!=='touch'){x=e.clientX-drag[0];y=e.clientY-drag[1];draw()}}
stage.onlostpointercapture=e=>{if(e.pointerType!=='touch')drag=null}
let gesture,lastTap
function cancelTouch(){gesture=lastTap=null}
function touchPoint(a,b=a){
  const rect=stage.getBoundingClientRect()
  return {cx:(a.clientX+b.clientX-rect.left-rect.right)/2,
    cy:(a.clientY+b.clientY-rect.top-rect.bottom)/2,
    span:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)}
}
function beginTouch(touches,multi){
  const p=touchPoint(...touches)
  gesture={...p,x,y,scale,multi,moved:false,pan:scale>fitScale(),time:performance.now()}
  if(multi)lastTap=null
}
stage.addEventListener('touchstart',e=>{
  if(surface().hidden||e.target.closest('button'))return
  e.preventDefault()
  if(e.touches.length>2||e.targetTouches.length!==e.touches.length)return cancelTouch()
  beginTouch(e.targetTouches,e.touches.length===2)
},{passive:false})
stage.addEventListener('touchmove',e=>{
  const g=gesture
  if(!g)return
  const p=touchPoint(...e.targetTouches)
  const dx=p.cx-g.cx,dy=p.cy-g.cy
  if(Math.hypot(dx,dy)>10)g.moved=true
  if(e.targetTouches.length===2){
    // Keep the same image point under the moving midpoint of the fingers.
    const minimum=fitScale()
    scale=Math.max(minimum,Math.min(32,g.scale*p.span/Math.max(1,g.span)))
    fit=scale===minimum
    x=p.cx+(g.x-g.cx)*scale/g.scale
    y=p.cy+(g.y-g.cy)*scale/g.scale
    draw()
  }else if(g.pan&&g.moved){
    x=g.x+dx
    y=g.y+dy
    draw()
  }
})
stage.addEventListener('touchend',e=>{
  const g=gesture
  if(!g)return
  // A finger left after pinching may pan, but must never trigger a swipe or tap.
  if(e.targetTouches.length)return beginTouch(e.targetTouches,true)
  gesture=null
  if(g.multi)return
  const {cx,cy}=touchPoint(e.changedTouches[0])
  const dx=cx-g.cx,dy=cy-g.cy,now=performance.now()
  const previous=lastTap
  lastTap=null
  if(!g.moved&&Math.hypot(dx,dy)<=10&&now-g.time<300){
    if(previous&&now-previous.time<350&&Math.hypot(cx-previous.cx,cy-previous.cy)<32){
      if(g.pan)command('fit')
      else zoom(Math.max(1,fitScale()*2),cx,cy)
    }else lastTap={cx,cy,time:now}
  }else if(!g.pan&&files.length>1&&Math.abs(dx)>=56&&Math.abs(dx)>1.5*Math.abs(dy)){
    command(dx<0?'next':'prev')
  }
})
stage.addEventListener('touchcancel',cancelTouch)
window.addEventListener('blur',cancelTouch)
id('grip').onpointerdown=e=>e.target.setPointerCapture(e.pointerId)
id('grip').onpointermove=e=>{
  if(e.target.hasPointerCapture(e.pointerId))
    side.style.setProperty('--w',localStorage.width=Math.max(210,Math.min(innerWidth*.44,innerWidth-e.clientX))+'px')
}
window.ondragover=e=>{e.preventDefault();stage.classList.add('drag')}
window.ondragleave=e=>{if(!e.relatedTarget)stage.classList.remove('drag')}
window.ondrop=e=>{
  e.preventDefault()
  stage.classList.remove('drag')
  openFiles(Array.from(e.dataTransfer.files,f=>viewer.path(f)).filter(Boolean))
}
show(0)
