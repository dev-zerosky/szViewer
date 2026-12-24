const test=require('node:test')
const assert=require('node:assert/strict')
const {isDefault}=require('../associations.cjs')

function choices(latest,legacy){
  return async ([,key])=>{
    const value=key.endsWith('UserChoiceLatest\\ProgId')?latest:legacy
    if(!value)throw Error('No registry value')
    return {stdout:'\r\n'+key+'\r\n    ProgId    REG_SZ    '+value+'\r\n'}
  }
}
test('latest association takes priority even when the legacy value conflicts',async()=>{
  assert.equal(await isDefault('.jpg',choices('szViewer.Image','Other')),true)
  assert.equal(await isDefault('.png',choices('Other','szViewer.Image')),false)
})
test('legacy and Open With associations are recognized',async()=>{
  assert.equal(await isDefault('.jpg',choices(null,'SZVIEWER.IMAGE')),true)
  assert.equal(await isDefault('.png',choices('Applications\\szViewer.exe')),true)
  assert.equal(await isDefault('.png',choices('Applications\\szImageViewer.exe')),true)
})
test('a missing or unreadable choice is unknown',async()=>{
  assert.equal(await isDefault('.jpg',choices()),null)
  assert.equal(await isDefault('.png',async()=>({stdout:'invalid'})),null)
})
