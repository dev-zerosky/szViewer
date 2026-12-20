const test=require('node:test')
const assert=require('node:assert/strict')
const decode=require('../textures.cjs')
const {tga,dds,bc7}=require('./texture-fixtures.cjs')
const pixel=async bytes=>[...(await decode.dds(bytes)).data.slice(0,4)]
test('TGA RLE, right to left and bottom to top, alpha and grayscale',()=>{
  const raw=tga(10,32,2,2,[130,3,2,1,0,0,6,5,4,255],24)
  assert.deepEqual([...decode.tga(raw).data],[4,5,6,255,1,2,3,0,1,2,3,0,1,2,3,0])
  assert.deepEqual([...decode.tga(tga(11,16,1,1,[128,120,45])).data],[120,120,120,45])
  assert.deepEqual([...decode.tga(tga(2,16,1,1,[0,124])).data],[255,0,0,255])
  assert.deepEqual([...decode.tga(tga(3,8,1,4,[1,3,2,4],96)).data.filter((_,i)=>!(i%4))],[1,2,3,4])
})
test('TGA palette with nonzero base index and image ID',()=>{
  const b=tga(1,8,1,1,[42,1,2,3,5])
  b.set([1,1,1,5,0,1,0,24])
  assert.deepEqual([...decode.tga(b).data],[3,2,1,255])
})
test('DDS BC1 to BC5 and signed BC4, cropped edge blocks',async()=>{
  const red=[0,248,0,0,0,0,0,0],alpha=[123,0,0,0,0,0,0,0]
  assert.deepEqual(await pixel(dds('DXT1',red,1,1)),[255,0,0,255])
  assert.deepEqual(await pixel(dds('DXT1',[0,0,0,0,3,0,0,0])),[0,0,0,0])
  assert.deepEqual(await pixel(dds('DXT3',[...alpha,...red])),[255,0,0,187])
  assert.deepEqual(await pixel(dds('DXT5',[...alpha,...red])),[255,0,0,123])
  assert.deepEqual(await pixel(dds('ATI1',alpha)),[123,0,0,255])
  assert.deepEqual(await pixel(dds(81,Buffer.alloc(8))),[128,0,0,255])
  assert.deepEqual(await pixel(dds(83,[...alpha,45,0,0,0,0,0,0,0])),[123,45,0,255])
})
test('DDS BC7 uses RGBA output and handles partial blocks',async()=>{
  assert.deepEqual(await pixel(dds(98,bc7,3,2)),[254,0,0,254])
})
test('DDS uncompressed DX10 and legacy padded rows',async()=>{
  assert.deepEqual(await pixel(dds(28,[5,6,7,8],1,1)),[5,6,7,8])
  const b=dds('    ',[1,2,3,0,4,5,6,0],1,2)
  b[8]|=8
  b[20]=4
  b[80]=64
  b[88]=24
  b[94]=b[97]=b[100]=255
  assert.deepEqual([...(await decode.dds(b)).data],[3,2,1,255,6,5,4,255])
})
test('rejects short, unsupported and oversized textures',async()=>{
  assert.throws(()=>decode.tga(tga(10,32,1,1,[129,1,2,3,4])))
  assert.throws(()=>decode.tga(tga(2,24,65535,65535,[])))
  await assert.rejects(decode.dds(dds(98,bc7.subarray(0,15))))
  await assert.rejects(decode.dds(dds(95,bc7)))
  await assert.rejects(decode.dds(dds(98,bc7,65535,65535)))
})
