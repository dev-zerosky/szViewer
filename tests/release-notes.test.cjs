const test=require('node:test')
const assert=require('node:assert/strict')
const {generate}=require('../scripts/release-notes.cjs')

test('groups matching changes by language without repeating entries',()=>{
  const msg='Release-KO: 아이콘을 변경했습니다.\nRelease-EN: Updated the icon.'
  const notes=generate(msg+'\0'+msg,['main.cjs'])
  assert.equal(notes,'## 🇰🇷 변경 사항\n\n- 아이콘을 변경했습니다.\n\n## 🇺🇸 Changes\n\n- Updated the icon.\n')
})
test('falls back to the changed areas without exposing commit text',()=>{
  const notes=generate('internal details',['assets/szViewer.ico','assets/szViewer.png','associations.cjs'])
  assert.equal(notes.match(/^- /gm).length,4)
  assert.doesNotMatch(notes,/internal details/)
})
test('rejects unpaired translations',()=>{
  assert.throws(()=>generate('Release-KO: 항목',[]),/Incomplete/)
})
