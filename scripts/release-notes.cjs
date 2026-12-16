const {execFileSync}=require('node:child_process')
const fs=require('node:fs')
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).replaceAll('\r','')
const areas=[
  [/^assets\/szViewer\./,'앱 아이콘을 변경했습니다.','Updated the app icon.'],
  [/^associations\.cjs$/,'Windows 파일 연결 처리를 변경했습니다.','Updated Windows file association handling.'],
  [/^updates\.cjs$/,'자동 업데이트 처리를 변경했습니다.','Updated automatic update handling.'],
  [/^locales\//,'화면에 표시되는 번역을 수정했습니다.','Revised interface translations.'],
  [/^(index\.html|style\.css)$/,'이미지 뷰어의 화면 구성을 변경했습니다.','Updated the viewer layout.'],
  [/^viewer\.js$/,'이미지 뷰어의 조작 방식을 변경했습니다.','Updated viewer controls.'],
  [/^(main|preload)\.cjs$/,'앱의 내부 동작을 변경했습니다.','Updated application internals.'],
  [/^scripts\/(installer|verify)\.cjs$/,'Windows 설치본 생성 절차를 변경했습니다.','Updated Windows installer packaging.']
]

function generate(log,files){
  const pairs=[]
  for(const message of log.split('\0')){
    const lines=message.split('\n')
    const values=lang=>lines.filter(s=>s.startsWith('Release-'+lang+': ')).map(s=>s.slice(12).trim())
    const ko=values('KO'),en=values('EN')
    if(ko.length!==en.length)throw Error('Incomplete bilingual release entry')
    ko.forEach((k,i)=>{
      if(!/[가-힣]/.test(k)||!/[a-z]/i.test(en[i]))throw Error('Empty release entry')
      if(!pairs.some(([a,b])=>a===k&&b===en[i]))pairs.push([k,en[i]])
    })
  }
  if(!pairs.length){
    for(const [pattern,k,e] of areas)if(files.some(f=>pattern.test(f)))pairs.push([k,e])
    if(!pairs.length){
      if(files.some(f=>/^README/.test(f)))pairs.push(['사용 설명서를 수정했습니다.','Revised the user guide.'])
      else if(files.includes('package-lock.json'))pairs.push(['배포 패키지 정보를 갱신했습니다.','Updated package metadata.'])
      else pairs.push(['배포 구성을 변경했습니다.','Updated the release configuration.'])
    }
  }
  return ['🇰🇷 변경 사항','🇺🇸 Changes'].map((title,i)=>
    '## '+title+'\n\n'+pairs.map(p=>'- '+p[i]).join('\n')).join('\n\n')+'\n'
}

if(require.main===module){
  const [tag,previous]=process.argv.slice(2)
  const valid=/^v\d+\.\d+\.\d+$/
  if(!valid.test(tag)||(previous&&!valid.test(previous)))throw Error('Invalid release range')
  const range=previous?previous+'..'+tag:tag
  const log=git('log','--reverse','--format=%B%x00',range,'--')
  const files=previous?git('diff','--name-only',range,'--'):git('ls-tree','-r','--name-only',tag)
  fs.writeFileSync('release-notes.md',generate(log,files.split('\n')))
}
module.exports={generate}
