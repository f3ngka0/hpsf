import test from 'node:test'
import assert from 'node:assert/strict'
import '../data/campus.js'
import {campusLightField} from './campus-lightfield.js'

test('inhabited façades cast warm spill onto the lower snow field',async()=>{
  const data=await globalThis.__HEPU_CAMPUS_DATA_READY__
  const light=campusLightField(data),again=campusLightField(data)
  assert.equal(light.size,512)
  assert.deepEqual(light.data,again.data)
  assert.ok(light.near(-58.5,61)>.12,'teaching block front')
  assert.ok(light.near(123,-96)>.15,'training block entrance')
  assert.ok(light.near(-58.5,32)>.06,'teaching block rear')
  assert.equal(light.near(5000,5000),0)
  const lit=light.data.reduce((n,v)=>n+(v>2?1:0),0)
  assert.ok(lit>20000,`only ${lit} cells carry glow`)
  let peak=0
  for(const value of light.data)if(value>peak)peak=value
  assert.ok(peak>=220)
})
