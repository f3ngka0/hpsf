import esbuild from 'esbuild'
import path from 'node:path'
import fs from 'node:fs'
import crypto from 'node:crypto'
import {fileURLToPath} from 'node:url'

const __dirname=path.dirname(fileURLToPath(import.meta.url))
const SHARED_MODULES=new Set([
  'three/webgpu',
  'three/tsl',
  'three/addons/utils/BufferGeometryUtils.js',
  './breeze.js',
  './solstice.js',
  './world.js',
  './life.js',
  './light.js',
  './soil.js',
  './meadow.js',
  './weathering.js',
  './water.js',
  './branch-snow.js',
])

const sharedExternalsPlugin={
  name:'hepu-shared-externals',
  setup(build){
    build.onResolve({filter:/.*/},args=>{
      if(SHARED_MODULES.has(args.path)){
        return {path:args.path,namespace:'hepu-shared'}
      }
      if(args.path.startsWith('.')){
        const resolved=path.resolve(args.resolveDir,args.path)
        const rel='./'+path.relative(__dirname,resolved).replace(/\\/g,'/')
        if(SHARED_MODULES.has(rel)){
          return {path:rel,namespace:'hepu-shared'}
        }
      }
    })
    build.onLoad({filter:/.*/,namespace:'hepu-shared'},args=>({
      contents:`module.exports = window.__HEPU_SHARED__[${JSON.stringify(args.path)}];`,
      loader:'js',
    }))
  }
}

const hashFile=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').slice(0,8)
const winterOut=path.join(__dirname,'../assets/winter-bundle.js')
const mainOut=path.join(__dirname,'../assets/after-rain.js')
const cssOut=path.join(__dirname,'../assets/after-rain.css')
const htmlPath=path.join(__dirname,'../index.html')

await esbuild.build({
  entryPoints:[path.join(__dirname,'winter-bundle.js')],
  bundle:true,
  minify:true,
  target:'es2022',
  loader:{'.webp':'dataurl','.jpeg':'dataurl'},
  plugins:[sharedExternalsPlugin],
  outfile:winterOut,
})

const winterHash=hashFile(winterOut)

await esbuild.build({
  entryPoints:[path.join(__dirname,'main.js')],
  bundle:true,
  minify:true,
  target:'es2022',
  define:{__HEPU_WINTER_VER__:JSON.stringify(winterHash)},
  outfile:mainOut,
})

const mainHash=hashFile(mainOut)
const cssHash=hashFile(cssOut)

let html=fs.readFileSync(htmlPath,'utf8')
html=html
  .replace(/href="\.\/assets\/after-rain\.css(?:\?v=[^"]*)?"/,`href="./assets/after-rain.css?v=${cssHash}"`)
  .replace(/src="\.\/assets\/after-rain\.js(?:\?v=[^"]*)?"/,`src="./assets/after-rain.js?v=${mainHash}"`)
fs.writeFileSync(htmlPath,html,'utf8')

const mainSize=fs.statSync(mainOut).size
const winterSize=fs.statSync(winterOut).size
console.log(`Built assets/after-rain.js (${(mainSize/1024).toFixed(1)} KB, v=${mainHash}) + assets/winter-bundle.js (${(winterSize/1024).toFixed(1)} KB, v=${winterHash})`)
