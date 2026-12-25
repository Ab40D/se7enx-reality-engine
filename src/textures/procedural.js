// Procedural canvas textures — self-contained, no external downloads.
// Each returns { map, roughnessMap?, bumpMap? } ready for PBR materials.
import * as THREE from 'three'

function makeCanvas(size) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  return [c, c.getContext('2d')]
}

function toTexture(c, { srgb = true, repeat = [1, 1], aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(repeat[0], repeat[1])
  t.anisotropy = aniso
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.needsUpdate = true
  return t
}

function grain(ctx, size, alpha, mono = true) {
  const img = ctx.getImageData(0, 0, size, size)
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 255 * alpha
    d[i] += n
    if (mono) { d[i + 1] += n; d[i + 2] += n }
  }
  ctx.putImageData(img, 0, 0)
}

function rand(seed) {
  let s = seed
  return () => {
    s = (s * 16807 + 19) % 2147483647
    return (s & 0xffff) / 0xffff
  }
}

// ---- floor planks (light oak, image-1 palette) ----------------------------
export function woodFloor(size = 1024, planks = 8, hue = { h: 32, s: 30, l: 68 }) {
  const [c, ctx] = makeCanvas(size)
  const r = rand(7)
  const pw = size / planks
  for (let p = 0; p < planks; p++) {
    const l = hue.l + (r() - 0.5) * 14
    ctx.fillStyle = `hsl(${hue.h + (r() - 0.5) * 8}, ${hue.s + (r() - 0.5) * 8}%, ${l}%)`
    ctx.fillRect(0, p * pw, size, pw)
    // grain lines
    for (let g = 0; g < 26; g++) {
      const y = p * pw + r() * pw
      ctx.strokeStyle = `hsla(${hue.h}, ${hue.s}%, ${l - 12 - r() * 10}%, ${0.12 + r() * 0.2})`
      ctx.lineWidth = 0.6 + r() * 1.4
      ctx.beginPath()
      ctx.moveTo(0, y)
      for (let x = 0; x <= size; x += 64) ctx.lineTo(x, y + Math.sin(x * 0.02 + g) * 2.5)
      ctx.stroke()
    }
    // plank ends (staggered butt joints)
    const joint = (p * 379) % size
    ctx.fillStyle = 'rgba(0,0,0,0.35)'
    ctx.fillRect(joint - 1, p * pw, 2, pw)
    ctx.fillStyle = 'rgba(255,255,255,0.12)'
    ctx.fillRect(joint + 1, p * pw, 1, pw)
    // plank seams
    ctx.fillStyle = 'rgba(0,0,0,0.45)'
    ctx.fillRect(0, p * pw - 1, size, 2)
  }
  grain(ctx, size, 0.045)
  return { map: toTexture(c, { repeat: [1, 1] }), color: '#cbb694' }
}

// ---- plaster / painted wall ------------------------------------------------
export function plaster(size = 512, tint = '#e4e0d8') {
  const [c, ctx] = makeCanvas(size)
  ctx.fillStyle = tint
  ctx.fillRect(0, 0, size, size)
  const r = rand(23)
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = `rgba(0,0,0,${r() * 0.012})`
    ctx.beginPath()
    ctx.arc(r() * size, r() * size, 6 + r() * 16, 0, 7)
    ctx.fill()
  }
  grain(ctx, size, 0.03)
  const map = toTexture(c)
  return { map }
}

// ---- marble accent (image-3 wall) -----------------------------------------
export function marble(size = 1024, dark = false) {
  const [c, ctx] = makeCanvas(size)
  const r = rand(91)
  ctx.fillStyle = dark ? '#26262a' : '#f2f1ee'
  ctx.fillRect(0, 0, size, size)
  for (let v = 0; v < 26; v++) {
    const w = 1 + r() * 3
    ctx.strokeStyle = dark
      ? `rgba(200,196,185,${0.05 + r() * 0.16})`
      : `rgba(120,120,130,${0.05 + r() * 0.2})`
    ctx.lineWidth = w
    ctx.beginPath()
    let x = r() * size
    let y = -20
    ctx.moveTo(x, y)
    while (y < size + 20) {
      y += 30 + r() * 50
      x += (r() - 0.5) * 130
      ctx.lineTo(x, y)
    }
    ctx.stroke()
    // vein branches
    if (r() > 0.5) {
      ctx.lineWidth = w * 0.5
      ctx.stroke()
    }
  }
  grain(ctx, size, 0.025)
  return { map: toTexture(c) }
}

// ---- brick facade (exterior, image-2 loft) --------------------------------
export function brick(size = 512) {
  const [c, ctx] = makeCanvas(size)
  const r = rand(5)
  const rows = 16
  const bh = size / rows
  const bw = size / 8
  ctx.fillStyle = '#3a3531'
  ctx.fillRect(0, 0, size, size)
  for (let y = 0; y < rows; y++) {
    const off = (y % 2) * (bw / 2)
    for (let x = -1; x < 9; x++) {
      const bx = x * bw + off
      const l = 28 + r() * 22
      const h = 12 + r() * 14
      ctx.fillStyle = `hsl(${h}, ${28 + r() * 25}%, ${l}%)`
      ctx.fillRect(bx + 2, y * bh + 2, bw - 4, bh - 4)
    }
  }
  grain(ctx, size, 0.07)
  return { map: toTexture(c, { repeat: [1, 1] }) }
}

// ---- concrete facade panel -------------------------------------------------
export function concrete(size = 512) {
  const [c, ctx] = makeCanvas(size)
  ctx.fillStyle = '#8f8d88'
  ctx.fillRect(0, 0, size, size)
  const r = rand(41)
  for (let i = 0; i < 240; i++) {
    ctx.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},${r() * 0.05})`
    ctx.beginPath()
    ctx.arc(r() * size, r() * size, r() * 46, 0, 7)
    ctx.fill()
  }
  // panel seams
  ctx.strokeStyle = 'rgba(0,0,0,0.28)'
  ctx.lineWidth = 3
  ctx.strokeRect(0, 0, size, size)
  grain(ctx, size, 0.05)
  return { map: toTexture(c, { repeat: [1, 1] }) }
}

// ---- building windows: albedo + emissive (lit windows at night) -----------
export function buildingFacade(size = 512, seed = 1, cols = 8, rows = 12) {
  const [ca, ctxA] = makeCanvas(size)
  const [ce, ctxE] = makeCanvas(size)
  const r = rand(seed)
  const base = 34 + r() * 30
  ctxA.fillStyle = `hsl(${20 + r() * 30}, 6%, ${base}%)`
  ctxA.fillRect(0, 0, size, size)
  ctxE.fillStyle = '#000'
  ctxE.fillRect(0, 0, size, size)
  const cw = size / cols
  const ch = size / rows
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const wx = x * cw + cw * 0.22
      const wy = y * ch + ch * 0.2
      const ww = cw * 0.56
      const wh = ch * 0.55
      const glassL = 24 + r() * 26
      ctxA.fillStyle = `hsl(210, 24%, ${glassL}%)`
      ctxA.fillRect(wx, wy, ww, wh)
      ctxA.strokeStyle = 'rgba(0,0,0,0.5)'
      ctxA.lineWidth = 2
      ctxA.strokeRect(wx, wy, ww, wh)
      if (r() > 0.42) {
        const warm = r()
        const col =
          warm > 0.7 ? `rgba(190,225,255,${0.5 + r() * 0.5})`
          : warm > 0.35 ? `rgba(255,214,150,${0.5 + r() * 0.5})`
          : `rgba(255,238,200,${0.4 + r() * 0.5})`
        ctxE.fillStyle = col
        ctxE.fillRect(wx, wy, ww, wh)
      }
    }
  }
  grain(ctxA, size, 0.04)
  return {
    map: toTexture(ca),
    emissiveMap: toTexture(ce),
    litRatio: 0.55
  }
}

// ---- asphalt road with markings -------------------------------------------
export function road(size = 1024) {
  const [c, ctx] = makeCanvas(size)
  ctx.fillStyle = '#4a4a4c'
  ctx.fillRect(0, 0, size, size)
  grain(ctx, size, 0.1)
  // lane dashes along X
  ctx.fillStyle = 'rgba(235,230,215,0.85)'
  for (let x = 0; x < size; x += 128) ctx.fillRect(x, size / 2 - 4, 70, 8)
  ctx.fillStyle = 'rgba(235,230,215,0.55)'
  ctx.fillRect(0, 30, size, 6)
  ctx.fillRect(0, size - 36, size, 6)
  return { map: toTexture(c, { repeat: [6, 1] }) }
}

// ---- fabric (duvet / bedding) ----------------------------------------------
export function fabric(size = 512, tint = '#cfd6dd') {
  const [c, ctx] = makeCanvas(size)
  ctx.fillStyle = tint
  ctx.fillRect(0, 0, size, size)
  const r = rand(63)
  ctx.globalAlpha = 0.16
  for (let i = 0; i < size; i += 3) {
    ctx.fillStyle = i % 6 === 0 ? 'rgba(255,255,255,1)' : 'rgba(0,0,0,1)'
    ctx.fillRect(i, 0, 1, size)
    ctx.fillRect(0, i, size, 1)
  }
  ctx.globalAlpha = 1
  grain(ctx, size, 0.05)
  return { map: toTexture(c, { repeat: [2, 2] }) }
}

// ---- rug -------------------------------------------------------------------
export function rug(size = 512) {
  const [c, ctx] = makeCanvas(size)
  ctx.fillStyle = '#b9b3a8'
  ctx.fillRect(0, 0, size, size)
  const r = rand(12)
  for (let i = 0; i < 5200; i++) {
    const x = r() * size
    const y = r() * size
    ctx.strokeStyle = `hsla(${35 + r() * 20}, ${10 + r() * 25}%, ${45 + r() * 35}%, 0.35)`
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + (r() - 0.5) * 10, y + (r() - 0.5) * 10)
    ctx.stroke()
  }
  // border
  ctx.strokeStyle = 'rgba(80,74,64,0.6)'
  ctx.lineWidth = 14
  ctx.strokeRect(8, 8, size - 16, size - 16)
  grain(ctx, size, 0.05)
  return { map: toTexture(c) }
}

// ---- sheer curtain (soft vertical gradient + weave) ------------------------
export function curtain(size = 512) {
  const [c, ctx] = makeCanvas(size)
  const g = ctx.createLinearGradient(0, 0, 0, size)
  g.addColorStop(0, '#f6f6f4')
  g.addColorStop(1, '#ececea')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  const r = rand(88)
  ctx.globalAlpha = 0.12
  for (let i = 0; i < size; i += 2) {
    ctx.fillStyle = r() > 0.5 ? '#ffffff' : '#d8d8d6'
    ctx.fillRect(i, 0, 1, size)
  }
  ctx.globalAlpha = 1
  grain(ctx, size, 0.03)
  return { map: toTexture(c, { repeat: [1, 1] }) }
}

// ---- abstract art canvas ---------------------------------------------------
export function art(size = 512, variant = 0) {
  const [c, ctx] = makeCanvas(size)
  ctx.fillStyle = variant ? '#14161a' : '#efece6'
  ctx.fillRect(0, 0, size, size)
  const r = rand(100 + variant)
  const palette = variant
    ? ['#d4a24c', '#8d99ae', '#e5e5e5', '#3d405b']
    : ['#c98b62', '#5b7b7a', '#e0c9a6', '#313d4a']
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = palette[Math.floor(r() * palette.length)]
    ctx.globalAlpha = 0.55 + r() * 0.4
    ctx.beginPath()
    if (r() > 0.5) {
      ctx.ellipse(r() * size, r() * size, 30 + r() * 160, 20 + r() * 120, r() * 3, 0, 7)
    } else {
      ctx.moveTo(r() * size, r() * size)
      ctx.bezierCurveTo(r() * size, r() * size, r() * size, r() * size, r() * size, r() * size)
      ctx.lineWidth = 8 + r() * 40
      ctx.strokeStyle = ctx.fillStyle
      ctx.stroke()
    }
    ctx.fill()
  }
  ctx.globalAlpha = 1
  grain(ctx, size, 0.04)
  return { map: toTexture(c, { srgb: true }) }
}

// ---- soft radial sprite (clouds, glow, light pools) ------------------------
export function softDisc(size = 256, inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const [c, ctx] = makeCanvas(size)
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  g.addColorStop(0, inner)
  g.addColorStop(1, outer)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

// ---- cloud billboard --------------------------------------------------------
export function cloudSprite(size = 512) {
  const [c, ctx] = makeCanvas(size)
  const r = rand(31)
  for (let i = 0; i < 46; i++) {
    const x = size * (0.18 + r() * 0.64)
    const y = size * (0.3 + r() * 0.4)
    const rad = size * (0.05 + r() * 0.13)
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad)
    g.addColorStop(0, `rgba(255,255,255,${0.16 + r() * 0.2})`)
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(x, y, rad, 0, 7)
    ctx.fill()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

// ---- fine normal-ish bump from grayscale noise ------------------------------
export function noiseBump(size = 256, strength = 1) {
  const [c, ctx] = makeCanvas(size)
  ctx.fillStyle = '#808080'
  ctx.fillRect(0, 0, size, size)
  grain(ctx, size, 0.5 * strength)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}
