const $=s=>document.querySelector(s), id=s=>document.getElementById(s)
const stage=$('section'),pic=id('photo'),side=$('aside'),list=id('list'),auto=$('input')
let files=[],index=0,scale=1,x=0,y=0,angle=0,fit=true,timer,toast,drag
let t
function translate(data){
  t=data.t
  document.documentElement.lang=data.locale
  $('h1').textContent=t.welcome
  $('#welcome p').textContent=t.hint
  $('h2').textContent=t.help
  id('listTitle').textContent=t.list
  id('autoLabel').textContent=t.auto
  for(const key of ['open','folder','ok'])id(key).textContent=t[key]
  const hints={help:'F1',browse:'Ctrl+O',play:'Space',rotate:'R',panel:'Ctrl+P',full:'Enter',fit:'F',actual:'2'}
  document.querySelectorAll('button[data-icon],#actual').forEach(btn=>{
    const key=btn.id, shortcut=hints[key]
    btn.title=t[key==='browse'?'open':key]+(shortcut?' ('+shortcut+')':'')
    btn.setAttribute('aria-label',btn.title)
  })
  const rows=[
    ['Ctrl+O / Ctrl+W',t.open+' / '+t.clear],
    ['Ctrl+P',t.list],['Ctrl+Shift+D',t.defaults],
    ['← → / PgUp PgDn',t.prev+' / '+t.next],['Space',t.slides],
    [t.wheel,t.zoomPan],['1 · 2 · 3','50% · 100% · 200%'],
    ['F / R',t.fit+' / '+t.rotate],['Enter / '+t.double,t.full],['Delete',t.remove]
  ]
  id('shortcuts').replaceChildren(...rows.flat().map(value=>{
    const span=document.createElement('span')
    span.textContent=value
    return span
  }))
  $('output').hidden=true
}
translate(viewer.translations())
viewer.onLanguage(translate)
function icon(el,name){
  el.style.setProperty('--icon','url("./node_modules/lucide-static/icons/'+name+'.svg")')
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
function draw(){
  if(!pic.naturalWidth)return
  const flip=angle%180!==0
  const w=flip?pic.naturalHeight:pic.naturalWidth,h=flip?pic.naturalWidth:pic.naturalHeight
  if(fit)scale=Math.min(1,stage.clientWidth/w,stage.clientHeight/h)
  const clamp=(v,n)=>Math.sign(v)*Math.min(Math.abs(v),Math.max(0,n/2))
  x=clamp(x,w*scale-stage.clientWidth)
  y=clamp(y,h*scale-stage.clientHeight)
  pic.style.transform='translate('+x+'px,'+y+'px) rotate('+angle+'deg) scale('+scale+')'
  id('actual').textContent=+(scale*100).toFixed(1)+'%'
}
new ResizeObserver(draw).observe(stage)
function zoom(s,a=0,b=0){
  if(!pic.naturalWidth)return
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
function show(n){
  const len=files.length
  index=len?(n+len)%len:0
  x=y=angle=0
  fit=true
  id('welcome').hidden=!!len
  stage.classList.toggle('loaded',!!len)
  id('title').textContent=files[index]?.name||''
  id('size').textContent=''
  id('pos').textContent=(len?index+1:0)+' / '+len
  id('count').textContent=len
  id('actual').textContent='100%'
  for(const k of ['prev','next','play','rotate','in','out','fit','actual'])
    id(k).disabled=len<(['prev','next','play'].includes(k)?2:1)
  pic.hidden=true
  if(!len){pic.removeAttribute('src');return}
  pic.src=files[index].url
  list.querySelector('.on')?.classList.remove('on')
  const row=list.children[index]
  row.classList.add('on')
  row.scrollIntoView({block:'nearest'})
}
pic.onload=()=>{
  pic.hidden=false
  id('size').textContent=pic.naturalWidth+' × '+pic.naturalHeight
  draw()
}
pic.onerror=()=>{if(files.length)message(t.decode)}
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
  show(n)
}
async function openFiles(source){
  const result=await viewer.open(source,auto.checked)
  if(!result)return
  if(result.error)return message(t[result.error])
  files=result.list
  rebuild(result.index)
}
function command(k){
  switch(k){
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
    case 'play':slideshow(!timer);break
    case 'rotate':angle=(angle+90)%360;draw();break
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
viewer.onFiles(openFiles)
document.querySelectorAll('button').forEach(btn=>btn.onclick=()=>command(btn.id))
window.oncontextmenu=e=>{e.preventDefault();command('menu')}
window.onkeydown=e=>{
  if($('dialog').open)return
  const key=e.key.toLowerCase()
  if(e.ctrlKey&&e.shiftKey&&key==='d'){
    e.preventDefault()
    return command('defaults')
  }
  if(key==='escape'){
    slideshow(false)
    if(document.body.classList.contains('full'))command('full')
    return
  }
  if(e.target===auto&&key===' ')return
  if(['1','2','3'].includes(key))return zoom(2**(Number(key)-2))
  const action=e.ctrlKey?{o:'open',p:'panel',w:'clear'}[key]:
    {arrowleft:'prev',arrowright:'next',pageup:'prev',pagedown:'next',' ':'play',enter:'full',f:'fit',r:'rotate',delete:'remove',f1:'help','+':'in','=':'in','-':'out'}[key]
  if(action){e.preventDefault();command(action)}
}
stage.ondblclick=e=>{if(!e.target.closest('button'))command('full')}
stage.onwheel=e=>zoom(scale*(e.deltaY<0?1.15:1/1.15),e.clientX-stage.clientWidth/2,e.clientY-stage.getBoundingClientRect().top-stage.clientHeight/2)
stage.onpointerdown=e=>{
  if(e.button||pic.hidden)return
  stage.setPointerCapture(e.pointerId)
  drag=[e.clientX-x,e.clientY-y]
}
stage.onpointermove=e=>{if(drag){x=e.clientX-drag[0];y=e.clientY-drag[1];draw()}}
stage.onlostpointercapture=()=>drag=null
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
