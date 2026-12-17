const test=require('node:test')
const assert=require('node:assert/strict')
const {decode}=require('../aseprite.cjs')
const {sample,file,frame,layer,cel,chunk,word,long,join,red,blue}=require('./ase-fixtures.cjs')

test('blends visible cels, reads durations and follows linked cels',()=>{
  const {frames}=decode(sample)
  assert.deepEqual(frames.map(f=>f.duration),[100,220])
  assert.deepEqual([...frames[0].data],[127,0,128,255,0,0,0,0])
  assert.deepEqual([...frames[1].data],[0,0,0,0,255,0,0,255])
  assert.equal(decode(sample,true).frames.length,1)
})
test('handles grayscale, indexed transparency, palette and group opacity',()=>{
  const first=b=>[...decode(b).frames[0].data]
  assert.deepEqual(first(file(16,frame(1,layer(),cel(0,0,Buffer.of(7,128))))).slice(0,4),[7,7,7,128])
  const palette=chunk(0x2019,join(long(2),long(0),long(1),Buffer.alloc(8),word(0),red,word(0),blue))
  assert.deepEqual(first(file(8,frame(1,layer(),layer(),palette,cel(0,0,Buffer.of(0)),cel(1,1,Buffer.of(1))))),[0,0,0,0,0,0,255,255])
  const group=file(32,frame(1,layer(1,128,1),layer(1,255,0,1),cel(1,0,red)))
  assert.deepEqual(first(group).slice(0,4),[255,0,0,128])
})
test('rejects truncated files and oversized frames',()=>{
  assert.throws(()=>decode(sample.subarray(0,150)))
  const big=Buffer.from(sample)
  big.writeUInt32LE(0xffffffff,8)
  assert.throws(()=>decode(big))
})
