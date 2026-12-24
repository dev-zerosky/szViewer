const path=require('node:path')
const {promisify}=require('node:util')
const execute=promisify(require('node:child_process').execFile)
const {productName}=require('./package.json')
// Keep the registered IDs stable for existing Windows file associations.
const progId='szViewer.Image'
const capabilities='Software\\szViewer\\Capabilities'
const classes='Software\\Classes\\'+progId

function registration(exe,project,extensions){
  const command='"'+exe+'"'+(project?' "'+project+'"':'')+' -- "%1"'
  const values=[
    [classes,'',productName+' Image'],
    [classes+'\\Application','ApplicationName',productName],
    [classes+'\\shell\\open\\command','',command],
    [capabilities,'ApplicationName',productName],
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
      if(choice)return [progId,'Applications\\'+productName+'.exe','Applications\\szViewer.exe'].some(id=>id.toLowerCase()===choice.toLowerCase())
    }catch{
      // Older Windows versions only have UserChoice.
    }
  }
  return null
}
module.exports={registration,register,isDefault}
