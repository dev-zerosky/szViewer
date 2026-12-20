function tga(type,bits,width,height,bytes,flags=32){
  const b=Buffer.alloc(18)
  b[2]=type
  b.writeUInt16LE(width,12)
  b.writeUInt16LE(height,14)
  b[16]=bits
  b[17]=flags
  return Buffer.concat([b,Buffer.from(bytes)])
}
function dds(format,data,width=4,height=4){
  const dx10=typeof format==='number'
  const b=Buffer.alloc(dx10?148:128)
  b.write('DDS ')
  b.writeUInt32LE(124,4)
  b.writeUInt32LE(0x1007,8)
  b.writeUInt32LE(height,12)
  b.writeUInt32LE(width,16)
  b.writeUInt32LE(32,76)
  b.writeUInt32LE(4,80)
  b.write(dx10?'DX10':format,84)
  b.writeUInt32LE(4096,108)
  if(dx10){
    b.writeUInt32LE(format,128)
    b.writeUInt32LE(3,132)
    b.writeUInt32LE(1,140)
  }
  return Buffer.concat([b,Buffer.from(data)])
}
// Mode 6, both endpoints red with full alpha, both endpoint p-bits zero.
const bc7=Buffer.alloc(16)
for(const bit of [6,...Array.from({length:14},(_,i)=>i+7),...Array.from({length:14},(_,i)=>i+49)])
  bc7[bit>>3]|=1<<(bit&7)
module.exports={dds,tga,bc7}
