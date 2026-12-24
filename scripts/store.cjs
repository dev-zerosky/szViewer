const fs=require('node:fs')
const path=require('node:path')
const crypto=require('node:crypto')
const {execFileSync}=require('node:child_process')
const {PNG}=require('pngjs')
const pkg=require('../package.json')
const formats=require('../formats.cjs')
const previewIdentity={name:'LocalPreview.szImageViewer',publisher:'CN=szImageViewer Preview',publisherDisplayName:'szImageViewer Preview'}
const xml=s=>s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;')
function versionOf(version){
  const parts=version.split('.').map(Number)
  if(!/^\d+\.\d+\.\d+$/.test(version)||parts[0]<1||parts.some(n=>n>65535))throw Error('Invalid Store version')
  return parts.join('.')+'.0'
}
const machines={x64:0x8664,arm64:0xaa64}
function manifest(identity,preview=false,arch='x64'){
  if(!Object.hasOwn(machines,arch))throw Error('Unsupported architecture')
  const {name,publisher,publisherDisplayName}=identity
  if(![name,publisher,publisherDisplayName].every(s=>typeof s==='string'&&s.trim()===s&&s.length)
      ||!/^[a-zA-Z0-9.-]{3,50}$/.test(name)||!/^CN=.+/.test(publisher)
      ||(!preview&&(name===previewIdentity.name||publisher===previewIdentity.publisher)))
    throw Error('Supply the exact identity values from Partner Center')
  const types=Object.keys(formats).map(ext=>'              <uap:FileType>.'+ext+'</uap:FileType>').join('\n')
  const title=pkg.productName+(preview?' Preview':'')
  return `<?xml version="1.0" encoding="utf-8"?>
<Package xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10"
 xmlns:uap="http://schemas.microsoft.com/appx/manifest/uap/windows10"
 xmlns:rescap="http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities"
 IgnorableNamespaces="uap rescap">
  <Identity Name="${name}" Publisher="${xml(publisher)}" Version="${versionOf(pkg.version)}" ProcessorArchitecture="${arch}"/>
  <Properties>
    <DisplayName>${title}</DisplayName>
    <PublisherDisplayName>${xml(publisherDisplayName)}</PublisherDisplayName>
    <Logo>Assets\\StoreLogo.png</Logo>
  </Properties>
  <Resources>
    <Resource Language="ko-KR"/><Resource Language="en-US"/>
    <Resource Language="ja-JP"/><Resource Language="zh-CN"/>
  </Resources>
  <Dependencies>
    <TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.19041.0" MaxVersionTested="10.0.26100.0"/>
  </Dependencies>
  <Applications>
    <Application Id="${pkg.productName}" Executable="app\\${pkg.productName}.exe" EntryPoint="Windows.FullTrustApplication">
      <uap:VisualElements DisplayName="${title}" Description="${pkg.productName} image viewer"
        BackgroundColor="transparent" Square44x44Logo="Assets\\Square44x44Logo.png"
        Square150x150Logo="Assets\\Square150x150Logo.png"/>
      <Extensions>
        <uap:Extension Category="windows.fileTypeAssociation">
          <uap:FileTypeAssociation Name="szimageviewer.image">
            <uap:DisplayName>${pkg.productName} Image</uap:DisplayName>
            <uap:SupportedFileTypes>
${types}
            </uap:SupportedFileTypes>
          </uap:FileTypeAssociation>
        </uap:Extension>
      </Extensions>
    </Application>
  </Applications>
  <Capabilities><rescap:Capability Name="runFullTrust"/></Capabilities>
</Package>`
}

// Average premultiplied pixels so the icon edges stay clean at tile sizes.
function logo(src,size){
  const out=new PNG({width:size,height:size})
  const ratio=src.width/size
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const sum=[0,0,0,0]
    let count=0
    for(let j=Math.floor(y*ratio);j<Math.floor((y+1)*ratio);j++)
      for(let i=Math.floor(x*ratio);i<Math.floor((x+1)*ratio);i++){
        const off=(j*src.width+i)*4,a=src.data[off+3]
        for(let c=0;c<3;c++)sum[c]+=src.data[off+c]*a
        sum[3]+=a
        count++
      }
    const d=(y*size+x)*4
    for(let c=0;c<3;c++)out.data[d+c]=Math.round(sum[c]/(sum[3]||1))
    out.data[d+3]=Math.round(sum[3]/count)
  }
  return PNG.sync.write(out)
}
const exe=path.resolve('.runtime/store-sdk/makeappx.exe')
const dest=path.resolve('dist/store')
const prefix=pkg.productName+'-'+versionOf(pkg.version)
function packagePath(arch,preview=false){
  return path.join(dest,prefix+'-'+arch+(preview?'-preview':'')+'.msix')
}
function build(preview,arch='x64'){
  const identityFile='.runtime/store-identity.json'
  if(!preview&&!fs.existsSync(identityFile))throw Error('Missing '+identityFile+' (see STORE.md)')
  const identity=preview?previewIdentity:JSON.parse(fs.readFileSync(identityFile,'utf8').replace(/^\uFEFF/,''))
  const content=manifest(identity,preview,arch)
  if(!fs.existsSync(exe))throw Error('Run npm run setup:store first')
  const app=path.resolve('dist',pkg.productName+'-win32-'+arch)
  const fd=fs.openSync(path.join(app,pkg.productName+'.exe'),'r')
  try{
    const header=Buffer.alloc(4096)
    fs.readSync(fd,header)
    const offset=header.readUInt32LE(0x3c)
    if(header.readUInt32LE(offset)!==0x4550||header.readUInt16LE(offset+4)!==machines[arch])
      throw Error('Executable architecture does not match '+arch)
  }finally{fs.closeSync(fd)}
  const dir=fs.mkdtempSync(path.resolve('.runtime/msix-'))
  fs.mkdirSync(dest,{recursive:true})
  const output=packagePath(arch,preview)
  const lines=['[Files]']
  function add(src,target){
    if(!fs.statSync(src).isFile())throw Error('Invalid input')
    lines.push('"'+src+'" "'+target+'"')
  }
  fs.writeFileSync(path.join(dir,'AppxManifest.xml'),content)
  add(path.join(dir,'AppxManifest.xml'),'AppxManifest.xml')
  const icon=PNG.sync.read(fs.readFileSync('assets/szViewer.png'))
  for(const [name,size] of Object.entries({StoreLogo:50,Square44x44Logo:44,Square150x150Logo:150})){
    const filename=name+'.png'
    fs.writeFileSync(path.join(dir,filename),logo(icon,size))
    add(path.join(dir,filename),'Assets\\'+filename)
  }
  for(const f of fs.readdirSync(app,{recursive:true,withFileTypes:true})){
    if(f.isSymbolicLink())throw Error('Unexpected link in package')
    if(f.isDirectory())continue
    const src=path.join(f.parentPath,f.name)
    add(src,path.join('app',path.relative(app,src)))
  }
  const map=path.join(dir,'files.txt')
  fs.writeFileSync(map,'\uFEFF'+lines.join('\r\n')+'\r\n')
  execFileSync(exe,['pack','/o','/f',map,'/p',output],{stdio:'inherit'})
  checksum(output)
}
function bundle(){
  const output=path.join(dest,prefix+'-x64-arm64.msixbundle')
  const map=path.join(fs.mkdtempSync(path.resolve('.runtime/bundle-')),'files.txt')
  const lines=['[Files]']
  for(const arch of Object.keys(machines)){
    const file=packagePath(arch)
    const expected=fs.readFileSync(file+'.sha256','utf8').split(' ')[0]
    if(crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')!==expected)
      throw Error('Checksum mismatch: '+file)
    lines.push('"'+file+'" "'+path.basename(file)+'"')
  }
  fs.writeFileSync(map,'\uFEFF'+lines.join('\r\n')+'\r\n')
  execFileSync(exe,['bundle','/o','/bv',versionOf(pkg.version),'/f',map,'/p',output],{stdio:'inherit'})
  checksum(output)
}
function checksum(output){
  const sha=crypto.createHash('sha256').update(fs.readFileSync(output)).digest('hex')
  fs.writeFileSync(output+'.sha256',sha+'  '+path.basename(output)+'\n')
  console.log(output,sha)
}
if(require.main===module){
  if(process.argv.includes('--bundle'))bundle()
  else build(process.argv.includes('--preview'),process.argv.includes('--arm64')?'arm64':'x64')
}
module.exports={versionOf,manifest,previewIdentity}
