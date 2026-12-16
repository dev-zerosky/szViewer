const fs=require('node:fs')
const path=require('node:path')
const crypto=require('node:crypto')
const assert=require('node:assert/strict')
const {version}=require('../package.json')
module.exports=function verify(output){
  const file=name=>path.join(output,name)
  const assets=JSON.parse(fs.readFileSync(file('assets.win.json')))
  const setup=assets.find(a=>a.Type==='Installer')
  const name='szViewerSetup.exe'
  if(setup.RelativeFileName!==name){
    if(fs.existsSync(file(setup.RelativeFileName)))fs.renameSync(file(setup.RelativeFileName),file(name))
    setup.RelativeFileName=name
    fs.writeFileSync(file('assets.win.json'),JSON.stringify(assets))
  }
  for(const asset of assets)assert(fs.statSync(file(asset.RelativeFileName)).size>0)
  const feed=JSON.parse(fs.readFileSync(file('releases.win.json')))
  const packages=feed.Assets.filter(a=>a.Version===version)
  assert(packages.some(a=>a.Type==='Full'&&a.PackageId==='szViewer'))
  for(const asset of packages){
    const bytes=fs.readFileSync(file(asset.FileName))
    assert.equal(bytes.length,asset.Size)
    assert.equal(crypto.createHash('sha256').update(bytes).digest('hex').toUpperCase(),asset.SHA256.toUpperCase())
    console.log('Verified',asset.FileName)
  }
}
