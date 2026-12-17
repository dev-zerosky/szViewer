const fs=require('node:fs')
const path=require('node:path')
const {execFileSync}=require('node:child_process')
const {version,productName,author}=require('../package.json')
const output=path.resolve('dist/velopack',version)
const vpk=path.resolve('.runtime/vpk/vpk.exe')
if(!fs.existsSync(vpk))throw Error('Run npm run setup:vpk first')
execFileSync(vpk,[
  'pack','--packId',productName,'--packTitle',productName,'--packAuthors',author,
  '--packVersion',version,'--packDir',path.resolve('dist',productName+'-win32-x64'),
  '--mainExe',productName+'.exe','--runtime','win-x64','--channel','win',
  '--icon',path.resolve('assets/szViewer.ico'),
  '--outputDir',output,'--noPortable'
],{stdio:'inherit'})
require('./verify.cjs')(output)
