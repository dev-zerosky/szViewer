import {packager} from '@electron/packager'
import {readFileSync} from 'node:fs'
import path from 'node:path'

const pkg=JSON.parse(readFileSync('package.json','utf8'))
const arch=process.argv[2]??'x64'
if(!['x64','arm64'].includes(arch))throw Error('Expected x64 or arm64')
const [output]=await packager({
  dir:process.cwd(),out:'dist',overwrite:true,platform:'win32',arch,
  download:{cacheRoot:path.resolve('.runtime/electron-cache'),checksums:JSON.parse(readFileSync('node_modules/electron/checksums.json','utf8'))},
  name:pkg.productName,appVersion:pkg.version,electronVersion:pkg.devDependencies.electron,
  icon:path.resolve('assets/szViewer.ico'),
  asar:{unpack:'**/*.node'},
  ignore:[
    /^\/node_modules\/.*(?:\.v8-cache|\.package-lock\.json)(?:\/|$)/,
    /^\/node_modules\/ag-psd\/(?!(?:dist|LICENSE|package\.json)(?:\/|$))/,
    /^\/node_modules\/(?:.*\/)?(?:README(?:_[^/]+)?\.md|CHANGELOG\.md)$/i,
    /^\/(?!node_modules(?:\/|$)|assets(?:\/|$)|locales(?:\/|$)|(?:aseprite|associations|main|preload|preview|textures|formats)\.cjs$|viewer\.js$|index\.html$|style\.css$|package\.json$|LICENSE$)/,
    /^\/node_modules\/lucide-static\/(?:font|sprite|dist|icons-.*)(?:\/|$)/
  ]
})
if(!output)throw Error('Windows packaging failed')
console.log('Packaged',output)
