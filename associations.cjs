const path=require('node:path')
const {promisify}=require('node:util')
const execute=promisify(require('node:child_process').execFile)
const progId='szViewer.Image'
const capabilities='Software\\szViewer\\Capabilities'
const classes='Software\\Classes\\'+progId

function registration(exe,project,extensions){
  const command='"'+exe+'"'+(project?' "'+project+'"':'')+' -- "%1"'
  const values=[
    [classes,'','szViewer Image'],
    [classes+'\\Application','ApplicationName','szViewer'],
    [classes+'\\shell\\open\\command','',command],
    [capabilities,'ApplicationName','szViewer'],
    [capabilities,'ApplicationDescription','Image viewer for '+extensions.join(', ')]
  ]
  for(const ext of extensions){
    values.push([capabilities+'\\FileAssociations','.'+ext,progId])
    values.push(['Software\\Classes\\.'+ext+'\\OpenWithProgids',progId,'','REG_NONE'])
  }
  values.push(['Software\\RegisteredApplications','szViewer',capabilities])
  return values
}

function reg(args){
  return execute(path.join(process.env.SystemRoot,'System32','reg.exe'),args,{windowsHide:true})
}
async function register(values,run=reg){
  for(const [key,name,data,type='REG_SZ'] of values){
    const args=['add','HKCU\\'+key,...(name?['/v',name]:['/ve']),'/t',type,'/f']
    if(data)args.push('/d',data)
    await run(args)
  }
}
async function isDefault(ext,run=reg){
  const base='HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\FileExts\\'+ext
  for(const key of ['UserChoiceLatest\\ProgId','UserChoice']){
    try{
      const {stdout}=await run(['query',base+'\\'+key,'/v','ProgId'])
      const choice=stdout.match(/^\s*ProgId\s+REG_SZ\s+(.+?)\s*$/im)?.[1]
      if(choice)return [progId,'Applications\\szViewer.exe'].some(id=>id.toLowerCase()===choice.toLowerCase())
    }catch{
      // Older Windows versions only have UserChoice.
    }
  }
  return null
}
// Velopack exits as soon as the uninstall callback returns.
function unregister(exe,extensions){
  const run=args=>require('node:child_process').execFileSync(
    path.join(process.env.SystemRoot,'System32','reg.exe'),args,{windowsHide:true,encoding:'utf8'})
  let stdout
  const command='HKCU\\'+classes+'\\shell\\open\\command'
  try{stdout=run(['query',command,'/ve'])}catch{return}
  if(!stdout.toLowerCase().includes('"'+exe.toLowerCase()+'" -- "%1"'))return
  const entries=[
    ['Software\\RegisteredApplications','szViewer'],
    ...extensions.map(ext=>['Software\\Classes\\.'+ext+'\\OpenWithProgids',progId]),
    [capabilities],[classes]
  ]
  for(const [key,name] of entries){
    try{run(['delete','HKCU\\'+key,...(name?['/v',name]:[]),'/f'])}catch(e){console.warn(e.message)}
  }
}
module.exports={registration,register,isDefault,unregister}
