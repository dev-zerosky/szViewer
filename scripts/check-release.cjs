// Do not print matched values or filenames in public Actions logs.
const {execFileSync}=require('node:child_process')
const fs=require('node:fs')
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:32*1024*1024})
const files=git('ls-files','-z').split('\0').filter(Boolean)
const blocked=/(^|\/)(?:\.env(?:\..*)?|\.npmrc|\.runtime|\.aws|\.ssh|id_rsa|id_ed25519|[^/]+\.(?:pfx|p12|pem|key|kdbx))($|\/)/i
const mail=/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi
const noreply=/^[\w.+-]+@(?:users\.)?noreply\.github\.com$/i
const privateText=/(?:[a-z]:[\\/]+Users[\\/]+|\/Users\/|\/home\/)[^\\/\s]+[\\/]|-----BEGIN (?:[\w ]+ )?PRIVATE KEY-----|github_pat_[\w]{30,}|gh[pousr]_[\w]{30,}|(?:AKIA|ASIA)[A-Z0-9]{16}|https?:\/\/[^\s/@]+:[^\s/@]+@/i
const literal=/(?:token|password|api[_-]?key|secret)\s*["']?\s*[:=]\s*["'][^"'\r\n]{8,}["']/i
function inspect(text){
  return privateText.test(text)||literal.test(text)||(text.match(mail)||[]).some(value=>!noreply.test(value))
}
const emails=git('log','--format=%ae%n%ce').trim().split(/\r?\n/)
if(emails.some(value=>!noreply.test(value)))throw Error('Review Git author and committer privacy before publishing.')
if(inspect(git('log','--format=%B')))throw Error('Review commit messages before publishing.')
let flagged=0
for(const file of files){
  if(blocked.test(file)){flagged++;continue}
  const data=fs.readFileSync(file)
  if(data.includes(0))continue
  let text=data.toString('utf8')
  if(file==='package-lock.json'){
    // npm embeds the maintainer's public support address in glob's deprecation notice.
    const lock=JSON.parse(text)
    for(const [name,pkg] of Object.entries(lock.packages)){
      if(name.endsWith('node_modules/glob')&&pkg.deprecated)
        pkg.deprecated=pkg.deprecated.replace(/\bi@izs\.me\b/g,'[public support]')
    }
    text=JSON.stringify(lock)
  }
  if(inspect(text))flagged++
}
if(flagged)throw Error('Review '+flagged+' tracked file(s) locally before publishing.')
console.log('Release privacy checks passed for '+files.length+' tracked files.')
