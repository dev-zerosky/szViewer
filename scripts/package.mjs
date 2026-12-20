import {packager} from '@electron/packager'
import {readFileSync} from 'node:fs'
import path from 'node:path'

const pkg=JSON.parse(readFileSync('package.json','utf8'))
const [output]=await packager({
  dir:process.cwd(),out:'dist',overwrite:true,platform:'win32',arch:'x64',
  name:pkg.productName,appVersion:pkg.version,electronVersion:pkg.devDependencies.electron,
  icon:path.resolve('assets/szViewer.ico'),
  asar:{unpack:'**/*.node'},
  ignore:[
    /^\/(?!node_modules(?:\/|$)|assets(?:\/|$)|locales(?:\/|$)|(?:aseprite|associations|main|preload|preview|textures|updates)\.cjs$|viewer\.js$|index\.html$|style\.css$|package\.json$|LICENSE$)/,
    /^\/node_modules\/velopack\/lib\/native\/(?!velopack_nodeffi_win_x64_msvc\.node$)/,
    /^\/node_modules\/lucide-static\/(?:font|sprite|dist|icons-.*)(?:\/|$)/
  ]
})
if(!output)throw Error('Windows packaging failed')
console.log('Packaged',output)
