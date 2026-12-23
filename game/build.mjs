import esbuild from 'esbuild'
import path from 'node:path'
import fs from 'node:fs'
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

await esbuild.build({
  entryPoints:[path.join(__dirname,'main.js')],
  bundle:true,
  minify:true,
  target:'es2022',
  outfile:path.join(__dirname,'../assets/after-rain.js'),
})

await esbuild.build({
  entryPoints:[path.join(__dirname,'winter-bundle.js')],
  bundle:true,
  minify:true,
  target:'es2022',
  loader:{'.webp':'dataurl','.jpeg':'dataurl'},
  plugins:[sharedExternalsPlugin],
  outfile:path.join(__dirname,'../assets/winter-bundle.js'),
})

const mainSize=fs.statSync(path.join(__dirname,'../assets/after-rain.js')).size
const winterSize=fs.statSync(path.join(__dirname,'../assets/winter-bundle.js')).size
console.log(`Built assets/after-rain.js (${(mainSize/1024).toFixed(1)} KB) + assets/winter-bundle.js (${(winterSize/1024).toFixed(1)} KB)`)
