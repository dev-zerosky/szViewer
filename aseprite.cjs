// Aseprite binary file format: https://github.com/aseprite/aseprite/blob/main/docs/ase-file-specs.md
const {inflateSync}=require('node:zlib')
const MAX_PIXELS=16*1024*1024
const check=ok=>{if(!ok)throw Error('Invalid or oversized Aseprite image')}

function blend(mode,d,s){
  switch(mode){
    case 1:return d*s/255
    case 2:return 255-(255-d)*(255-s)/255
    case 3:return d<128?2*d*s/255:255-2*(255-d)*(255-s)/255
    case 4:return Math.min(d,s)
    case 5:return Math.max(d,s)
    case 6:return d===0?0:Math.min(255,255*d/(255-s))
    case 7:return d===255?255:Math.max(0,255-255*(255-d)/s)
    case 8:return blend(3,s,d)
    case 9:{
      const b=d/255
      const f=b<=.25?((16*b-12)*b+4)*b:Math.sqrt(b)
      return s<128?d-(255-2*s)*b*(1-b):d+(2*s-255)*(f-b)
    }
    case 10:return Math.abs(d-s)
    case 11:return d+s-2*d*s/255
    case 16:return Math.min(255,d+s)
    case 17:return Math.max(0,d-s)
    case 18:return s?Math.min(255,d*255/s):d?255:0
    default:return s
  }
}

function composite(dst,width,height,cel,layer,palette,transparent){
  const {pixels,w,h,step}=cel.image
  const opacity=layer.opacity*cel.opacity/(255*255)
  for(let y=Math.max(0,-cel.y);y<Math.min(h,height-cel.y);y++){
    for(let x=Math.max(0,-cel.x);x<Math.min(w,width-cel.x);x++){
      const i=(y*w+x)*step,j=((y+cel.y)*width+x+cel.x)*4
      if(step===1&&pixels[i]===transparent&&!(layer.flags&8))continue
      const src=step===1?palette:pixels
      const offset=step===1?pixels[i]*4:i
      const alpha=opacity*src[offset+(step===2?1:3)]/255
      if(!alpha)continue
      const back=dst[j+3]/255,out=alpha+back*(1-alpha)
      for(let c=0;c<3;c++){
        const s=src[offset+(step===2?0:c)],d=dst[j+c]
        const color=layer.mode?s*(1-back)+back*blend(layer.mode,d,s):s
        dst[j+c]=Math.round((color*alpha+d*back*(1-alpha))/out)
      }
      dst[j+3]=Math.round(out*255)
    }
  }
}

function decode(buffer,firstOnly=false){
  const b=Buffer.from(buffer)
  const u16=p=>b.readUInt16LE(p),u32=p=>b.readUInt32LE(p)
  check(b.length>=128&&u16(4)===0xa5e0&&u32(0)<=b.length)
  const width=u16(8),height=u16(10),step=u16(12)/8,flags=u32(14)
  const count=firstOnly?1:u16(6),area=width*height
  check(u16(6)&&area&&area*count<=MAX_PIXELS&&count<=4096&&[1,2,4].includes(step))
  const palette=Buffer.alloc(1024),layers=[],roots=[],parents=[roots],frames=[]
  for(let i=0;i<256;i++)palette.writeUInt32BE(i*0x01010100+255,i*4)
  let cursor=128,decoded=0,partial=false
  for(let n=0;n<count;n++){
    const end=cursor+u32(cursor)
    check(end<=b.length&&end>=cursor+16&&u16(cursor+4)===0xf1fa)
    const chunks=u32(cursor+12)||u16(cursor+6)
    const duration=u16(cursor+8)||u16(18)||100
    cursor+=16
    const cels=new Map()
    let newPalette=false
    for(let k=0;k<chunks;k++){
      const stop=cursor+u32(cursor),type=u16(cursor+4)
      let p=cursor+6
      check(stop>=p&&stop<=end)
      cursor=stop
      if(type===0x2004){
        check(p+18<=stop&&layers.length<8192)
        const level=u16(p+4),kind=u16(p+2)
        check(level<32&&parents[level]&&kind<=2)
        const layer={index:layers.length,flags:u16(p),kind,mode:u16(p+10),
          opacity:flags&1?b[p+12]:255,children:[],links:new Map()}
        layers.push(layer)
        parents[level].push(layer)
        parents.length=level+1
        if(kind===1)parents.push(layer.children)
      }else if(type===0x2005){
        check(p+16<=stop)
        const id=u16(p),layer=layers[id],kind=u16(p+7)
        check(layer&&kind<=3)
        const cel={x:b.readInt16LE(p+2),y:b.readInt16LE(p+4),opacity:b[p+6],z:b.readInt16LE(p+9)}
        p+=16
        if(kind===3||layer.kind===2){partial=true;continue}
        if(kind===1){
          check(p+2<=stop)
          cel.image=layer.links.get(u16(p))
          check(cel.image)
        }else{
          check(p+4<=stop)
          const w=u16(p),h=u16(p+2),size=w*h*step
          p+=4
          if(!size)continue
          decoded+=size
          check(decoded<=128*1024*1024)
          const raw=b.subarray(p,stop)
          const pixels=kind===2?inflateSync(raw,{maxOutputLength:size}):raw
          check(pixels.length===size)
          cel.image={w,h,step,pixels}
        }
        layer.links.set(n,cel.image)
        cels.set(id,cel)
      }else if(type===0x2019){
        newPalette=true
        const start=u32(p+4),last=u32(p+8)
        p+=20
        check(start<=last&&last<256&&p<=stop)
        for(let i=start;i<=last;i++){
          check(p+6<=stop)
          const named=u16(p)&1
          b.copy(palette,i*4,p+2,p+6)
          p+=6
          if(named)p+=2+u16(p)
          check(p<=stop)
        }
      }else if((type===4||type===17)&&!newPalette){
        const packets=u16(p)
        p+=2
        let i=0
        for(let j=0;j<packets;j++){
          check(p+2<=stop)
          i+=b[p++]
          const len=b[p++]||256
          check(i+len<=256&&p+len*3<=stop)
          for(let m=0;m<len;m++,i++){
            for(let c=0;c<3;c++)palette[i*4+c]=Math.round(b[p++]*(type===17?255/63:1))
            palette[i*4+3]=255
          }
        }
      }
    }
    cursor=end
    const data=new Uint8ClampedArray(area*4)
    function render(group,dst,depth){
      const z=l=>cels.get(l.index)?.z||0
      for(const l of [...group].sort((a,b)=>a.index+z(a)-b.index-z(b)||z(a)-z(b))){
        if(!(l.flags&1))continue
        let cel=cels.get(l.index)
        if(l.kind===1){
          if(!(flags&2)){render(l.children,dst,depth);continue}
          check(area*(depth+1)<=MAX_PIXELS)
          const pixels=new Uint8ClampedArray(data.length)
          render(l.children,pixels,depth+1)
          cel={x:0,y:0,opacity:255,image:{pixels,w:width,h:height,step:4}}
        }
        if(!cel)continue
        if(l.mode>=12&&l.mode<=15||l.mode>18)partial=true
        composite(dst,width,height,cel,l,palette,b[28])
      }
    }
    render(roots,data,0)
    frames.push({duration,data})
  }
  return {width,height,frames,partial}
}
module.exports={decode}
