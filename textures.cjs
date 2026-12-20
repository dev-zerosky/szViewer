const invalid=()=>{throw Error('Invalid or unsupported texture')}
function dimensions(width,height){
  if(!width||!height||width>65535||height>65535||width*height>50_000_000)invalid()
}
const expand5=v=>(v<<3)|(v>>2)
function tga(bytes){
  const b=Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  if(b.length<18)invalid()
  const type=b[2],indexed=(type&7)===1,gray=(type&7)===3,rle=type>=9
  const width=b.readUInt16LE(12),height=b.readUInt16LE(14),bits=b[16],flags=b[17]
  dimensions(width,height)
  if(![1,2,3,9,10,11].includes(type)||b[1]>1||(indexed&&!b[1])||(flags&192)===192)invalid()
  if(!(indexed||gray?[8,16]:[15,16,24,32]).includes(bits))invalid()
  let offset=18+b[0]
  const first=b.readUInt16LE(3),length=b.readUInt16LE(5),depth=b[7]
  const palette=offset
  if(b[1]){
    if(!length||![15,16,24,32].includes(depth))invalid()
    offset+=length*Math.ceil(depth/8)
  }
  const stride=Math.ceil(bits/8),count=width*height
  if(offset+(rle?Math.ceil(count/128)*(1+stride):count*stride)>b.length)invalid()
  const data=Buffer.alloc(count*4)
  const rows=new Uint16Array(height),passes=1<<(flags>>6)
  let k=0
  for(let pass=0;pass<passes;pass++)for(let row=pass;row<height;row+=passes)
    rows[k++]=flags&32?row:height-1-row
  function pixel(p,out){
    if(gray){
      data[out]=data[out+1]=data[out+2]=b[p]
      data[out+3]=bits===16?b[p+1]:255
      return
    }
    if(indexed){
      const slot=(bits===8?b[p]:b.readUInt16LE(p))-first
      if(slot<0||slot>=length)invalid()
      p=palette+slot*Math.ceil(depth/8)
    }
    const size=indexed?depth:bits
    if(size<=16){
      const v=b.readUInt16LE(p)
      data[out]=expand5(v>>10&31)
      data[out+1]=expand5(v>>5&31)
      data[out+2]=expand5(v&31)
      data[out+3]=size===16&&(flags&15)&&!(v&32768)?0:255
    }else{
      data[out]=b[p+2]
      data[out+1]=b[p+1]
      data[out+2]=b[p]
      data[out+3]=size===32?b[p+3]:255
    }
  }
  let i=0
  while(i<count){
    const header=rle?b[offset++]:0
    const run=rle?(header&127)+1:count,repeat=header&128
    if(i+run>count||offset+stride*(repeat?1:run)>b.length)invalid()
    for(let j=0;j<run;j++,i++){
      const x=i%width,y=Math.floor(i/width)
      const col=flags&16?width-1-x:x
      pixel(offset+(repeat?0:j*stride),(rows[y]*width+col)*4)
    }
    offset+=stride*(repeat?1:run)
  }
  return {width,height,data}
}

// Legacy DDS stores little-endian channel masks. DX10 uses DXGI format IDs.
const formats={
  DXT1:1,DXT3:2,DXT5:3,ATI1:4,BC4U:4,BC4S:-4,ATI2:5,BC5U:5,BC5S:-5,
  70:1,71:1,72:1,73:2,74:2,75:2,76:3,77:3,78:3,
  79:4,80:4,81:-4,82:5,83:5,84:-5,97:7,98:7,99:7
}
const rgba=[32,255,65280,16711680,0xff000000],bgra=[32,16711680,65280,255,0xff000000]
const bgrx=[32,16711680,65280,255,0]
const rawFormats={27:rgba,28:rgba,29:rgba,87:bgra,88:bgrx,90:bgra,91:bgra,92:bgrx,93:bgrx,
  85:[16,63488,2016,31,0],86:[16,31744,992,31,32768],61:[8,255,0,0,0],49:[16,255,65280,0,0]}
function unpack(b,pos,w,h,layout){
  const [bits,...masks]=layout
  if(![8,16,24,32].includes(bits)||!masks.some(Boolean))invalid()
  const step=bits/8,pitch=b.readUInt32LE(8)&8?b.readUInt32LE(20):w*step
  if(pitch<w*step||pos+pitch*(h-1)+w*step>b.length)invalid()
  const fields=masks.map(mask=>{
    if(!mask)return null
    const shift=31-Math.clz32(mask&-mask),max=mask>>>shift
    if((max&(max+1))||mask>=2**bits)invalid()
    return {shift,max}
  })
  const data=Buffer.alloc(w*h*4)
  for(let y=0,d=0;y<h;y++)for(let x=0;x<w;x++){
    const v=b.readUIntLE(pos+y*pitch+x*step,step)
    for(let c=0;c<4;c++){
      const f=fields[c]
      const component=f?((v>>>f.shift)&f.max)>>>0:0
      data[d++]=f?Math.round(component*255/f.max):c===3?255:0
    }
  }
  return data
}
function color565(v){
  const g=v>>5&63
  return [expand5(v>>11),g<<2|g>>4,expand5(v&31),255]
}
function colors(b,p,bc1){
  const a=b.readUInt16LE(p),z=b.readUInt16LE(p+2)
  const table=[color565(a),color565(z),[0,0,0,255],[0,0,0,0]]
  if(!bc1||a>z)table[3][3]=255
  for(let c=0;c<3;c++){
    const u=table[0][c],v=table[1][c]
    if(table[3][3]){
      table[2][c]=Math.floor((2*u+v)/3)
      table[3][c]=Math.floor((u+2*v)/3)
    }else table[2][c]=(u+v)>>1
  }
  return table
}
function scalar(b,p,signed){
  const a=signed?Math.max(-127,b.readInt8(p)):b[p]
  const z=signed?Math.max(-127,b.readInt8(p+1)):b[p+1]
  const table=[a,z,0,0,0,0,signed?-127:0,signed?127:255]
  const n=a>z?7:5
  for(let i=1;i<n;i++)table[i+1]=((n-i)*a+i*z)/n
  return table.map(v=>signed?Math.round((v+127)*255/254):Math.floor(v))
}
function selector(b,p,i){
  const bit=i*3,off=p+2+(bit>>3)
  return ((b[off]|b[off+1]<<8)>>(bit&7))&7
}
async function blocks(b,pos,w,h,format){
  const bc=Math.abs(format),step=bc===1||bc===4?8:16
  const size=Math.ceil(w/4)*Math.ceil(h/4)*step
  if(pos+size>b.length)invalid()
  if(bc===7){
    const data=await require('texture2ddecoder-wasm').decode_bc7(b.subarray(pos,pos+size),w,h)
    if(data?.length!==w*h*4)invalid()
    for(let d=0;d<data.length;d+=4){
      const blue=data[d]
      data[d]=data[d+2]
      data[d+2]=blue
    }
    return data
  }
  const data=Buffer.alloc(w*h*4)
  for(let y=0;y<h;y+=4)for(let x=0;x<w;x+=4,pos+=step){
    const cp=pos+(bc===1?0:8)
    const table=bc<=3?colors(b,cp,bc===1):null
    const mask=bc<=3?b.readUInt32LE(cp+4):0
    const first=bc>=3?scalar(b,pos,format<0):null
    const second=bc===5?scalar(b,pos+8,format<0):null
    for(let i=0;i<16;i++){
      const col=x+(i&3),row=y+(i>>2)
      if(col>=w||row>=h)continue
      const d=(row*w+col)*4
      if(table){
        const color=table[mask>>>(2*i)&3]
        data[d]=color[0];data[d+1]=color[1];data[d+2]=color[2]
        data[d+3]=bc===1?color[3]:bc===2?((b[pos+(i>>1)]>>((i&1)*4))&15)*17:first[selector(b,pos,i)]
      }else{
        data[d]=first[selector(b,pos,i)]
        if(second)data[d+1]=second[selector(b,pos+8,i)]
        data[d+3]=255
      }
    }
  }
  return data
}
async function dds(bytes){
  const b=Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  if(b.length<128||b.toString('latin1',0,4)!=='DDS '||b.readUInt32LE(4)!==124||b.readUInt32LE(76)!==32)invalid()
  const width=b.readUInt32LE(16),height=b.readUInt32LE(12),flags=b.readUInt32LE(80)
  dimensions(width,height)
  let pos=128,layout,format
  if(flags&4){
    let code=b.toString('latin1',84,88)
    if(code==='DX10'){
      if(b.length<148||!b.readUInt32LE(140))invalid()
      pos=148
      code=b.readUInt32LE(128)
      layout=rawFormats[code]
    }
    format=formats[code]
    if(!format&&!layout)invalid()
  }else{
    if(!(flags&(64|0x20000|2)))invalid()
    layout=[88,92,96,100,104].map(offset=>b.readUInt32LE(offset))
    if(flags&0x20000)layout[2]=layout[3]=layout[1]
  }
  const data=layout?unpack(b,pos,width,height,layout):await blocks(b,pos,width,height,format)
  return {width,height,data}
}
module.exports={tga,dds}
