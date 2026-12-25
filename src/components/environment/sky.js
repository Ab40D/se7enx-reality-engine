// Shared sun/sky math — one source of truth for lighting + exterior.
import * as THREE from 'three'

const _dir = new THREE.Vector3()
const _zen = new THREE.Color()
const _hor = new THREE.Color()
const _sun = new THREE.Color()
const _tmp = new THREE.Color()

export const SKY = {
  dayZen: new THREE.Color('#6fa7e0'),
  dayHor: new THREE.Color('#d9e8f6'),
  setZen: new THREE.Color('#243a5f'),
  setHor: new THREE.Color('#f0a05a'),
  nightZen: new THREE.Color('#04060d'),
  nightHor: new THREE.Color('#121a2c')
}

export function sunState(time, weather = 'clear') {
  const t = THREE.MathUtils.clamp(time, 0, 24)
  const dayT = (t - 6) / 13.5
  const elev = Math.sin(Math.PI * THREE.MathUtils.clamp(dayT, 0, 1)) * 64 - (dayT < 0 || dayT > 1 ? 18 : 0)
  const elevRad = THREE.MathUtils.degToRad(Math.max(elev, -22))
  const azDeg = THREE.MathUtils.lerp(78, -78, THREE.MathUtils.clamp(dayT, 0, 1))
  const az = THREE.MathUtils.degToRad(azDeg)
  const cosE = Math.cos(elevRad)
  _dir.set(Math.sin(az) * cosE, Math.sin(elevRad), Math.cos(az) * cosE)

  const daylight = THREE.MathUtils.smoothstep(Math.sin(elevRad), -0.06, 0.22)
  const sunsetness = 1 - THREE.MathUtils.smoothstep(Math.sin(elevRad), 0.05, 0.45)

  _sun.set('#fff5e6').lerp(_tmp.set('#ff9a4a'), sunsetness)
  _zen.copy(SKY.nightZen).lerp(SKY.dayZen, daylight)
  if (sunsetness > 0.4 && daylight > 0.05) _zen.lerp(SKY.setZen, sunsetness * 0.5)
  _hor.copy(SKY.nightHor).lerp(SKY.dayHor, daylight)
  if (sunsetness > 0.35 && daylight > 0.03) _hor.lerp(SKY.setHor, sunsetness * 0.85)
  if (weather === 'rain') {
    _hor.lerp(_tmp.set('#6d7684'), 0.55)
    _zen.lerp(_tmp.set('#59616d'), 0.5)
  } else if (weather === 'cloudy') {
    _hor.lerp(_tmp.set('#aab4c0'), 0.4)
    _zen.lerp(_tmp.set('#8d99a8'), 0.45)
  }

  const cloudCover = weather === 'rain' ? 0.95 : weather === 'cloudy' ? 0.7 : 0.25
  return {
    dir: _dir,
    daylight,
    sunsetness,
    night: 1 - daylight,
    sunColor: _sun,
    zen: _zen,
    hor: _hor,
    cloudCover,
    weather
  }
}
