import {Vector3} from 'three/webgpu'
import {uniform} from 'three/tsl'

// Hepu, Dec 24 (day 358), China Standard Time. NOAA fractional-year
// approximation. Campus east = +X, south = +Z, elevation = +Y.
export function hepuSun(hour=15+10/60){
  const rad=Math.PI/180,lat=21.66*rad
  const g=2*Math.PI/365*(357+(hour-12)/24)
  const {sin,cos}=Math
  const equation=229.18*(.000075+.001868*cos(g)-.032077*sin(g)-.014615*cos(2*g)-.040849*sin(2*g))
  const dec=.006918-.399912*cos(g)+.070257*sin(g)-.006758*cos(2*g)
    +.000907*sin(2*g)-.002697*cos(3*g)+.00148*sin(3*g)
  const h=rad*((hour-12)*15+109.20-120+equation/4)
  return new Vector3(-cos(dec)*sin(h),sin(lat)*sin(dec)+cos(lat)*cos(dec)*cos(h),
    sin(lat)*cos(dec)*cos(h)-cos(lat)*sin(dec))
}

export const sunDir=uniform(hepuSun()),clearDay=uniform(0)
