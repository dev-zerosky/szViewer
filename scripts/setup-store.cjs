const fs=require('node:fs')
const crypto=require('node:crypto')
const {execFileSync}=require('node:child_process')
const Zip=require('adm-zip')
const version='10.0.28000.3231'
const sha='8a4264ae5b6294fbe74718f954fe276a5ee88c0df2b2483a6e5f53ce2be963d0'
const file='.runtime/sdk-'+version+'.nupkg'
const dir='.runtime/store-sdk'
fs.mkdirSync(dir,{recursive:true})
if(!fs.existsSync(file)){
  const url='https://api.nuget.org/v3-flatcontainer/microsoft.windows.sdk.buildtools/'+version+'/microsoft.windows.sdk.buildtools.'+version+'.nupkg'
  execFileSync('curl.exe',['-fsSL','--retry','2',url,'-o',file],{stdio:'inherit'})
}
const bytes=fs.readFileSync(file)
if(crypto.createHash('sha256').update(bytes).digest('hex')!==sha)throw Error('Windows SDK package hash mismatch')
const zip=new Zip(bytes)
for(const name of ['makeappx.exe','appxpackaging.dll','appxsip.dll','opcservices.dll',
  'Microsoft.Windows.Build.Appx.AppxPackaging.dll.manifest',
  'Microsoft.Windows.Build.Appx.AppxSip.dll.manifest',
  'Microsoft.Windows.Build.Appx.OpcServices.dll.manifest']){
  const data=zip.readFile('bin/10.0.28000.0/x64/'+name)
  if(!data)throw Error('Incomplete Windows SDK package')
  fs.writeFileSync(dir+'/'+name,data)
}
console.log('Verified Windows SDK BuildTools '+version)
