const {deflateSync}=require('node:zlib')
const join=(...parts)=>Buffer.concat(parts)
const word=n=>{const b=Buffer.alloc(2);b.writeUInt16LE(n&65535);return b}
const long=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b}
const chunk=(type,payload)=>join(long(payload.length+6),word(type),payload)
function layer(flags=1,opacity=255,kind=0,level=0){
  return chunk(0x2004,join(word(flags),word(kind),word(level),Buffer.alloc(6),Buffer.of(opacity,0,0,0),word(1),Buffer.from('x')))
}
function cel(id,x,bytes,kind=0){
  const body=kind===1?word(0):join(word(1),word(1),kind===2?deflateSync(bytes):bytes)
  return chunk(0x2005,join(word(id),word(x),word(0),Buffer.of(255),word(kind),Buffer.alloc(7),body))
}
function frame(ms,...chunks){
  const data=join(...chunks)
  return join(long(data.length+16),word(0xf1fa),word(chunks.length),word(ms),word(0),long(chunks.length),data)
}
function file(depth,...frames){
  const data=join(...frames)
  return join(long(128+data.length),word(0xa5e0),word(frames.length),word(2),word(1),word(depth),long(3),Buffer.alloc(110),data)
}
const red=Buffer.of(255,0,0,255),blue=Buffer.of(0,0,255,255)
const sample=file(32,frame(100,layer(),layer(1,128),layer(0),cel(0,0,red,2),cel(1,0,blue),cel(2,1,red)),
  frame(220,cel(0,1,null,1)))
module.exports={sample,file,frame,layer,cel,chunk,word,long,join,red,blue}
