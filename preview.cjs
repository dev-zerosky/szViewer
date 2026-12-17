const {Worker,isMainThread,parentPort,workerData}=require('node:worker_threads')

function checkSize(w,h){
  if(!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<1||h<1||w*h>50_000_000)
    throw Error('Invalid or oversized preview')
}

function tiff(buffer){
  const utif=require('utif')
  const pages=utif.decode(buffer)
  const page=pages.find(p=>p.t256&&p.t257&&!(p.t254?.[0]&1))||pages[0]
  const width=page.t256[0],height=page.t257[0]
  checkSize(width,height)
  utif.decodeImage(buffer,page,pages)
  if(!page.data?.length)throw Error('Missing TIFF data')
  return {width,height,data:utif.toRGBA8(page)}
}

function psd(buffer){
  const header=new DataView(buffer)
  checkSize(header.getUint32(18),header.getUint32(14))
  const ps=require('ag-psd')
  ps.initializeCanvas(()=>{throw Error('Unexpected canvas request')},(width,height)=>{
    checkSize(width,height)
    return {width,height,data:new Uint8ClampedArray(width*height*4)}
  })
  const {imageData}=ps.readPsd(buffer,{
    useImageData:true,skipLayerImageData:true,skipThumbnail:true,
    skipLinkedFilesData:true,totalMemoryLimit:512*1024*1024
  })
  if(!imageData)throw Error('No PSD composite')
  const {data}=imageData
  if(data instanceof Uint16Array)imageData.data=Uint8Array.from(data,v=>v>>>8)
  if(data instanceof Float32Array)imageData.data=Uint8ClampedArray.from(data,v=>v*255)
  return imageData
}

function convert(ext,buffer){
  if(ext==='animation')return require('./aseprite.cjs').decode(buffer)
  let image
  if(ext==='ase'||ext==='aseprite'){
    const {width,height,frames}=require('./aseprite.cjs').decode(buffer,true)
    image={width,height,data:frames[0].data}
  }else image=ext==='psd'?psd(buffer):tiff(buffer)
  const {width,height,data}=image
  if(data.length!==width*height*4)throw Error('Incomplete preview')
  return require('pngjs').PNG.sync.write({width,height,data:Buffer.from(data.buffer,data.byteOffset,data.byteLength)},{deflateLevel:2})
}

if(!isMainThread){
  const result=convert(workerData.ext,workerData.buffer)
  parentPort.postMessage(result)
}

// Serialize large conversions and share simultaneous thumbnail and viewer requests.
let tail=Promise.resolve()
const thumbnails=new WeakMap(),animations=new WeakMap()
function preview(item,ext,read,isCurrent){
  const pending=ext==='animation'?animations:thumbnails
  if(pending.has(item))return pending.get(item)
  const job=tail.then(async()=>{
    if(!isCurrent())throw Error('Expired preview')
    const bytes=await read(item)
    const buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length)
    return new Promise((resolve,reject)=>{
      const worker=new Worker(__filename,{
        workerData:{ext,buffer},transferList:[buffer],resourceLimits:{maxOldGenerationSizeMb:384}
      })
      const timeout=setTimeout(()=>worker.terminate(),30000)
      worker.once('message',resolve)
      worker.once('error',reject)
      worker.once('exit',code=>{
        clearTimeout(timeout)
        if(code)reject(Error('Preview worker stopped'))
      })
    })
  })
  pending.set(item,job)
  tail=job.catch(()=>{}).finally(()=>pending.delete(item))
  return job
}
module.exports={preview}
