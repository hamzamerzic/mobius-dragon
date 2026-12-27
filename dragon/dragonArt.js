/** Draws the composer dragon: a soft, dark creature in the theme's colours, every part tapering into the next, with a pair of flaps at the end of its tail. */
import { HIP, JOINTS, SHOULDER, clamp, ease, lerp } from './dragonBody.js'
import { drawHead } from './dragonHead.js'
import { fade } from './dragonPalette.js'
import { fillLimb, follow, inkLimbs, limb, round, spline } from './dragonShapes.js'

const TAIL = JOINTS - 1 // where the flaps at its end begin
const CREST = 18 // last joint the fin along its back reaches
const RADIUS = spline([[7.8], [9.2], [11.6], [12.4], [10.8], [10.6], [7.4], [4.9], [3.5], [2.6], [2]], 3).map(([radius]) => radius)
const radiusAt = index => RADIUS[Math.round(index / TAIL * (RADIUS.length - 1))]

// Wing joints as [span, chord]: outwards from the shoulder, and back towards the tail.
const SPREAD = { elbow: [20, 3], wrist: [41, -8], tips: [[80, 18], [73, 38], [58, 53], [40, 58], [22, 50]], root: [3, 31] }
// Spread flat under it while it sleeps, as [back, up].
const BLANKET = { elbow: [5, 4], wrist: [-6, 7], tips: [[60, 7], [55, 4], [48, 2], [40, 1], [31, 0]], root: [22, -1] }
// The same joints folded along the flank, as [back, up].
const FOLDED = { elbow: [5, 8], wrist: [-3, 13], tips: [[53, 21], [49, 14], [42, 9], [34, 5], [26, 3]], root: [16, 1] }

const towards = (from, to, amount) => [lerp(from[0], to[0], amount), lerp(from[1], to[1], amount)]

function frameAt(body, index) {
  const { joints } = body
  const ahead = joints[Math.max(0, index - 1)]
  const behind = joints[Math.min(JOINTS - 1, index + 1)]
  const length = Math.hypot(ahead.x - behind.x, ahead.y - behind.y)
  const fx = length > 0.01 ? (ahead.x - behind.x) / length : Math.cos(body.heading)
  const fy = length > 0.01 ? (ahead.y - behind.y) / length : Math.sin(body.heading)
  return { x: joints[index].x, y: joints[index].y, fx, fy, nx: fy, ny: -fx, ux: fy * body.roll, uy: -fx * body.roll }
}

function drawWing(ctx, body, frames, { scale, palette, far, stretch, heat, swing }) {
  const root = frames[SHOULDER]
  const folded = Math.max(ease(body.settle) * (1 - stretch), body.tuck)
  const dozing = ease(body.doze)
  // Wings answer to the sky more than to a dangling body.
  const lean = 0.5 * (1 - Math.min(1, body.spin * 2)) * (1 - body.tuck) * (body.doze > 0.02 ? 0 : 1)
  let ux = lerp(root.ux, 0, lean)
  let uy = lerp(root.uy, -1, lean)
  const length = Math.hypot(ux, uy) || 1
  ux /= length
  uy /= length
  const side = body.roll < 0 ? -1 : 1
  const fx = -uy * side
  const fy = ux * side
  const unit = scale * (far ? 0.94 : 1) * ease(clamp(body.length * 1.6 - 0.6, 0, 1))
  const working = clamp(body.lift * 1.5 - 0.2, 0, 1)
  // Each part follows the one inside it, so a beat rolls out to the tips like a whip.
  const elevation = span => {
    const phase = body.flap - (span / 76) * 1.7 - (far ? 0.3 : 0)
    const beat = Math.sin(phase + 0.4 * Math.sin(phase))
    return stretch > 0.05 ? lerp(0.5, 1.15 + beat * 0.05, stretch) : lerp(0.62 + beat * 0.14, 0.32 + beat * 0.98, working)
  }
  const rootX = root.x + root.ux * 5 * scale
  const rootY = root.y + root.uy * 5 * scale
  /** `pick` chooses the same spot from any of the wing's shapes. */
  const place = pick => {
    const [span, chord] = pick(SPREAD)
    const [foldBack, foldUp] = pick(FOLDED)
    const [flatBack, flatUp] = pick(BLANKET)
    const angle = elevation(span)
    // Folded, it still lifts and settles from the tips inwards.
    const loosely = clamp(foldBack / 45, 0, 1.2)
    const shuffle = ((Math.sin(body.time * 1.7 - foldBack * 0.05) + 0.4) * 1.6 * loosely + swing.y * 0.9 * loosely) * (1 - dozing)
    const up = lerp(span * Math.sin(angle) - span * Math.cos(angle) * 0.16, lerp(foldUp + body.breath * 0.7 + shuffle, flatUp, dozing), folded) * unit
    const back = lerp(chord - span * Math.cos(angle) * 0.2, lerp(foldBack - swing.x * side * loosely * 0.7, flatBack, dozing), folded) * unit - (far ? 7 * scale : 0)
    return [rootX + ux * up - fx * back, rootY + uy * up - fy * back]
  }
  const joint = [rootX + (far ? fx * 7 * scale : 0), rootY + (far ? fy * 7 * scale : 0)]
  const elbow = place(shape => shape.elbow)
  const wrist = place(shape => shape.wrist)
  const hem = place(shape => shape.root)
  // Fingers bow outwards and bend with the air.
  const fingers = SPREAD.tips.map((_, tip) => [0, 0.34, 0.68, 1].map(along => place(shape => {
    const [x, y] = towards(shape.wrist, shape.tips[tip], along)
    const bow = Math.sin(along * Math.PI) * (shape === SPREAD ? 5 : 3)
    return shape === SPREAD ? [x + bow * 0.7, y - bow] : [x, y + bow]
  })))
  const tips = fingers.map(finger => finger[3])
  const billow = (from, to, index) => {
    const depth = lerp(0.3, 0.14, folded) + Math.sin(body.flap * 1.1 - index * 0.9) * 0.09 * (1 - folded) + Math.sin(body.time * 2.2 - index) * 0.02
    const middle = towards(towards(from, to, 0.5), wrist, depth)
    return [0.2, 0.4, 0.6, 0.8, 1].map(t => towards(towards(from, middle, t), towards(middle, to, t), t))
  }

  const skin = far ? palette.hideDark : heat > 0.3 ? palette.membraneTip : palette.wing
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.beginPath()
  follow(ctx, [...spline([joint, elbow, wrist]), ...spline(fingers[0]), ...tips.slice(1).flatMap((tip, index) => billow(tips[index], tip, index)), ...billow(tips.at(-1), hem, 5)])
  ctx.closePath()
  ctx.strokeStyle = palette.contour
  ctx.lineWidth = 1.5 * scale
  ctx.stroke()
  ctx.fillStyle = skin
  ctx.fill()
  if (!far) {
    // Deeper near the arm, lighter towards the hem, where the sky shows through: one clean step of paint.
    ctx.save()
    ctx.clip()
    ctx.beginPath()
    follow(ctx, [...spline([joint, elbow, wrist]), ...spline([...tips, hem].map(tip => towards(wrist, tip, 0.6)), 4)])
    ctx.closePath()
    ctx.fillStyle = palette.membrane
    ctx.fill()
    ctx.restore()
  }
  const thin = Math.min(1, unit / scale) * scale
  for (const finger of fingers) fillLimb(ctx, far ? palette.night : palette.hide, finger.map(([x, y], index) => [x, y, [1.9, 1.4, 1, 0.4][index] * thin]), 3)
  // The arm: thick muscle at the shoulder, melting into the back.
  const arm = [[...joint, 5.4 * thin], [...elbow, 3.8 * thin], [...wrist, 2.4 * thin]]
  const seam = ctx.createLinearGradient(...joint, ...elbow)
  seam.addColorStop(0, fade(palette.contour, 0))
  seam.addColorStop(1, fade(palette.contour, 0.7))
  inkLimbs(ctx, seam, 1.3 * scale, [[far ? palette.hideDark : palette.hide, arm]])
  if (!far) {
    const bared = thin * (1 - folded) // tucked away with the wing
    const thumb = [wrist[0] + ux * 4.5 * thin + fx * 2.5 * thin, wrist[1] + uy * 4.5 * thin + fy * 2.5 * thin]
    fillLimb(ctx, palette.hideLight, [[...wrist, 1.5 * bared], [...towards(wrist, thumb, 0.6), 1.1 * bared], [...thumb, 0.3 * bared]])
  }
}

/** Where the joint between two bones goes; `way` picks which side it bends to. */
function bend(from, to, upper, lower, way) {
  const dx = to[0] - from[0]
  const dy = to[1] - from[1]
  const distance = Math.hypot(dx, dy) || 0.01
  const near = Math.min(distance, (upper + lower) * 0.985)
  const along = (upper * upper - lower * lower + near * near) / (2 * near)
  const out = Math.sqrt(Math.max(0, upper * upper - along * along)) * way
  const stretch = distance / near
  return [from[0] + (dx / distance) * along * stretch - (dy / distance) * out, from[1] + (dy / distance) * along * stretch + (dx / distance) * out]
}

// How far through a stride each foot is: diagonal pairs, like a cat.
const STRIDE = 34
const step = (gait, offset) => {
  const phase = ((gait + offset) % 1 + 1) % 1
  // On the ground it slides back with the body's own speed; then it swings through.
  if (phase < 0.6) return { reach: lerp(0.3, -0.3, phase / 0.6) * STRIDE, up: 0 }
  const swing = (phase - 0.6) / 0.4
  return { reach: lerp(-0.3, 0.3, ease(swing)) * STRIDE, up: Math.sin(swing * Math.PI) * 7 }
}

function drawLeg(ctx, body, frames, { index, scale, palette, floor, far, swing, raise = 0 }) {
  const root = frames[index]
  const dozing = ease(body.doze)
  const settled = ease(body.settle) * (1 - dozing)
  const show = ease(clamp(body.length * 2 - 1, 0, 1))
  if (show < 0.05) return
  const rear = index === HIP
  const side = body.roll
  const face = body.face
  const size = scale * show
  const hip = [root.x - root.ux * 2.5 * scale + (far ? 6 * side * scale : 0), root.y - root.uy * 2.5 * scale]
  const paddle = Math.sin(body.time * 5 + (rear ? 2 : 0) + (far ? 1 : 0)) * 3
  // Asleep, its feet stick up in the air; one twitches when the dream gets good.
  const kick = dozing * Math.max(0, Math.sin(body.time * 0.8)) ** 12 * Math.sin(body.time * 26) * 4
  const trail = lerp(rear ? 14 : 8, (rear ? 5 : -4) + kick, dozing) + paddle
  const drop = lerp(rear ? 9 : 10, rear ? 15 : 13, dozing)
  // Off the ground the legs dangle, and are late for every change of course.
  const late = (rear ? 1.5 : 1.1) * (far ? 0.8 : 1) * (1 - dozing)
  const air = [hip[0] - (root.ux * drop + root.fx * trail - swing.x * late) * scale, hip[1] - (root.uy * drop + root.fy * trail - swing.y * late) * scale]
  const walk = step(body.gait, (rear ? 0.55 : 0) + (far ? 0.5 : 0))
  const reach = lerp(rear ? 8 : 7, (rear ? 0 : 3) + walk.reach, body.stand) + (rear ? 0 : body.bow * 15) + raise * 15
  const planted = body.rest[index]
  const ground = [planted.x + (far ? 6 * side * scale : 0) + face * reach * scale, floor - (3.9 + walk.up * body.stand + raise * 10) * scale]
  const foot = towards(air, ground, settled)
  const knee = bend(hip, foot, (rear ? 12 : 10) * scale, (rear ? 11 : 11) * scale, (rear ? -1 : 1) * Math.sign(side || 1) * lerp(1, rear ? 1 : -1, dozing))

  // The paw lies flat on the ground, droops in the air, and turns up to wave.
  const shin = Math.atan2(foot[1] - knee[1], foot[0] - knee[0])
  const lifted = clamp(raise, 0, 1)
  const flatX = lerp(side, side * 0.45, lifted)
  const flatY = -lifted
  let px = lerp(Math.cos(shin) * 0.8 + side * 0.5, flatX, settled)
  let py = lerp(Math.sin(shin) * 0.8, flatY, settled)
  const long = Math.hypot(px, py) || 1
  px /= long
  py /= long
  const skin = far ? palette.hideDark : palette.hide
  const thigh = rear ? [9, 6, 3.4] : [6.6, 4.6, 3.3]
  // Softened between the joints, so the leg is a curve and never two sticks.
  const soft = towards(knee, towards(hip, foot, 0.5), 0.35)
  const bone = [[...hip, thigh[0] * size], [...towards(hip, soft, 0.55), lerp(thigh[0], thigh[1], 0.45) * size], [...soft, thigh[1] * size], [...towards(soft, foot, 0.55), lerp(thigh[1], thigh[2], 0.6) * size], [...foot, thigh[2] * size]]
  const paw = [[foot[0] - px * 1.5 * size, foot[1] - py * 1.5 * size, 3.7 * size], [foot[0] + px * 3.4 * size, foot[1] + py * 3.4 * size, 4.7 * size], [foot[0] + px * 6.4 * size, foot[1] + py * 6.4 * size, 3.8 * size]]
  // No line where the leg joins the body: it only gathers further down.
  let ink = palette.contour
  if (!far) {
    ink = ctx.createLinearGradient(...hip, ...foot)
    ink.addColorStop(0, fade(palette.contour, 0))
    ink.addColorStop(0.35, fade(palette.contour, 0.15))
    ink.addColorStop(1, palette.contour)
  }
  inkLimbs(ctx, ink, 1.4 * scale, [[skin, bone], [skin, paw]])
  const at = (along, across) => [foot[0] + px * along * size - py * across * size, foot[1] + py * along * size + px * across * size]
  if (lifted > 0.6 && settled > 0.5) {
    // Its toe beans.
    ctx.fillStyle = '#e58cc0'
    for (const [along, across, wide] of [[2, 0, 1.9], [6.4, -2.6, 1], [7.4, 0, 1.1], [6.4, 2.6, 1]]) {
      ctx.beginPath()
      ctx.arc(...at(along, across), wide * size, 0, 7)
      ctx.fill()
    }
    return
  }
  const under = Math.sign(side || 1)
  ctx.strokeStyle = fade(palette.contour, 0.7)
  ctx.lineWidth = 0.7 * scale
  ctx.beginPath()
  for (const along of [4.6, 7]) { ctx.moveTo(...at(along, -0.6 * under)); ctx.quadraticCurveTo(...at(along + 1, 1 * under), ...at(along + 0.4, 3 * under)) }
  ctx.stroke()
  ctx.fillStyle = far ? palette.metalDark : palette.claw
  for (const along of [3.6, 6.2, 8.8]) {
    ctx.beginPath()
    ctx.arc(...at(along, 2.7 * under), 0.95 * size, 0, 7)
    ctx.fill()
  }
}

/** A fin along the back whose edge ripples from nape to tail. */
function drawCrest(ctx, body, frames, { scale, palette, grown, heat }) {
  const edge = []
  const foot = []
  const moving = clamp(Math.hypot(body.vx, body.vy) / 200, 0, 1) * (1 - body.settle)
  for (let half = 1; half <= CREST * 2; half += 1) {
    const index = half / 2
    const [a, b] = [frames[Math.floor(index)], frames[Math.min(TAIL, Math.ceil(index))]]
    const part = index % 1
    const mix = key => lerp(a[key], b[key], part)
    const along = index / CREST
    const tall = 11 * Math.sin(Math.min(1, along * 1.7 + 0.18) * Math.PI / 2) * (1 - along) ** 0.7
    const ripple = Math.sin(body.time * lerp(2.4, 9, moving) - index * 0.9)
    const height = tall * (half % 2 ? 0.62 : 1.08) * (1 + ripple * lerp(0.1, 0.24, moving)) * scale * grown
    const base = radiusAt(index) * 0.7 * scale * grown
    const back = (half % 2 ? 1 : 5 + ripple * 2) * (1 - along * 0.5) * scale
    foot.push([mix('x') + mix('ux') * base, mix('y') + mix('uy') * base])
    edge.push([mix('x') + mix('ux') * (base * 1.36 + height) - mix('fx') * back, mix('y') + mix('uy') * (base * 1.36 + height) - mix('fy') * back])
  }
  ctx.beginPath()
  follow(ctx, [...spline(edge, 3), ...foot.reverse()])
  ctx.closePath()
  ctx.strokeStyle = palette.contour
  ctx.lineWidth = 1.3 * scale
  ctx.stroke()
  ctx.fillStyle = heat > 0.05 ? palette.membraneTip : palette.hideLight
  ctx.fill()
}

function drawTorso(ctx, body, frames, { scale, palette, grown, heat, swallow, pulses }) {
  // A full belly, and fuller with each breath.
  const radius = index => radiusAt(index) * scale * grown * (1 + (body.settle > 0.5 ? 0.05 * (1 + body.breath) * Math.max(0, 1 - Math.abs(index - 8) / 5) * (1 + body.doze) : 0))
  const at = (index, lift) => [frames[index].x + frames[index].ux * radius(index) * lift, frames[index].y + frames[index].uy * radius(index) * lift]
  ctx.save()
  ctx.beginPath()
  round(ctx, limb(frames.map(({ x, y }, index) => [x, y, radius(index)]), 1))
  ctx.lineWidth = 1.5 * scale
  ctx.strokeStyle = palette.contour
  ctx.stroke()
  ctx.fillStyle = palette.hide
  ctx.fill()
  ctx.clip()
  /** A band of colour along the body that thins out at both ends. */
  const ribbon = (color, from, to, low, high) => {
    const middle = (low + high) / 2
    const line = way => Array.from({ length: to - from + 1 }, (_, index) => at(from + index, lerp(middle, way, Math.sin(Math.PI * clamp((index + 0.6) / (to - from + 1.2), 0, 1)) ** 0.4)))
    ctx.fillStyle = color
    ctx.beginPath()
    round(ctx, [...line(low), ...line(high).reverse()])
    ctx.fill()
  }
  // One shadow below, one light along the back, and a pale belly.
  ribbon(palette.hideDark, 0, TAIL, -1.4, -0.3)
  ribbon(palette.belly, 0, 17, -1.6, -0.52)
  ribbon(fade(palette.hideLight, 0.7), 1, TAIL, 0.62, 1.2)
  // Soft folds across the belly.
  ctx.lineCap = 'round'
  ctx.strokeStyle = fade(palette.hideDark, 0.55)
  ctx.lineWidth = 0.9 * scale
  ctx.beginPath()
  for (let index = 1; index < 16; index += 2) {
    const { fx, fy } = frames[index]
    const [x, y] = at(index, -0.78)
    ctx.moveTo(...at(index, -1))
    ctx.quadraticCurveTo(x - fx * 0.6 * scale, y - fy * 0.6 * scale, ...at(index, -0.52).map((value, axis) => value - [fx, fy][axis] * 2.2 * scale))
  }
  ctx.stroke()
  ctx.restore()

  // Lights along its flank, like a deep-sea creature's: each letter typed sends a wave down them.
  const spot = (index, lift, size) => {
    const wave = pulses.reduce((most, age) => Math.max(most, Math.exp(-(((index - age * 26) / 2) ** 2))), 0)
    const lit = clamp(0.3 + Math.sin(body.time * 1.8 - index * 0.55) * 0.16 + wave + heat * 0.6, 0, 1)
    const [x, y] = at(index, lift)
    const wide = size * radius(index) * (0.85 + lit * 0.4)
    if (lit > 0.55) {
      ctx.fillStyle = fade(palette.ember, (lit - 0.55) * 0.8)
      ctx.beginPath()
      ctx.arc(x, y, wide * 2.2, 0, 7)
      ctx.fill()
    }
    ctx.fillStyle = fade(lit > 0.75 ? palette.spark : palette.rim, 0.35 + lit * 0.65)
    ctx.beginPath()
    ctx.arc(x, y, wide, 0, 7)
    ctx.fill()
  }
  for (let index = 2; index < TAIL; index += 1) {
    if (index % 2 === 0) spot(index, 0.3, 0.13)
  }
  // Before it breathes out, the fire climbs from belly to throat.
  if (swallow > 0 && swallow < 1) {
    const { x, y } = frames[Math.round(lerp(HIP, 0, swallow))]
    const size = radius(Math.round(lerp(HIP, 0, swallow))) * 1.5
    const light = ctx.createRadialGradient(x, y, 0, x, y, size)
    light.addColorStop(0, fade(palette.spark, 0.95))
    light.addColorStop(0.4, fade(palette.ember, 0.75))
    light.addColorStop(1, fade(palette.accent, 0))
    ctx.fillStyle = light
    ctx.beginPath()
    ctx.arc(x, y, size, 0, 7)
    ctx.fill()
  }
}

// One flap at the tail's end, as [back, out]: where it grows, its three points and where it rejoins the tail.
const FLAP = { root: [-5, 0], tips: [[4.5, 18], [13, 16.2], [16.8, 8.6]], end: [4.5, 0] }
/** Two flaps at the end of its tail, small cousins of its wings: they bend behind every swing and open as the dragon slows. */
function drawTailFlaps(ctx, body, frames, { scale, palette, grown, open, curl }) {
  const end = frames[TAIL]
  const unit = scale * grown
  /** Curls more the further back it is. */
  const place = (back, out) => {
    const turn = (curl * 0.9 + Math.sin(body.time * 3 - back * 0.08) * 0.12) * clamp(back / 22, 0, 1)
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
    return [end.x - ((end.fx * cos - end.fy * sin) * back - end.ux * out) * unit, end.y - ((end.fy * cos + end.fx * sin) * back - end.uy * out) * unit]
  }
  for (const side of [-1, 1]) {
    const spread = lerp(0.76, 1.05, open) * (1 + Math.sin(body.time * 2.6 + side) * 0.05) * (side < 0 ? 0.86 : 1)
    const spot = ([back, out]) => place(back + (1 - spread) * out * 0.6, out * spread * side)
    const [root, hem] = [spot(FLAP.root), spot(FLAP.end)]
    const tips = FLAP.tips.map(spot)
    const hub = spot([1, 1.5])
    const scallop = (from, to) => {
      const middle = towards(towards(from, to, 0.5), hub, 0.34)
      return [0.25, 0.5, 0.75, 1].map(t => towards(towards(from, middle, t), towards(middle, to, t), t))
    }
    const lead = spot([-2.2, 9.4])
    ctx.beginPath()
    follow(ctx, [...spline([root, lead, tips[0]]), ...scallop(tips[0], tips[1]), ...scallop(tips[1], tips[2]), ...scallop(tips[2], hem)])
    ctx.closePath()
    ctx.strokeStyle = palette.contour
    ctx.lineWidth = 1.4 * scale
    ctx.stroke()
    ctx.fillStyle = side < 0 ? palette.membrane : palette.wing
    ctx.fill()
    for (const tip of tips) fillLimb(ctx, palette.hide, [[...hub, 1.1 * unit], [...towards(hub, tip, 0.55), 0.75 * unit], [...tip, 0.3 * unit]], 3)
  }
  // The tail comes to a soft end between them.
  fillLimb(ctx, palette.hide, [[...place(-6, 0), 2.3 * unit], [...place(1, 0), 2.2 * unit], [...place(6, 0), 1.6 * unit], [...place(10, 0), 0.9 * unit]])
}

/** Hides what is behind the logo: past its middle, on the right, everything has gone through the ring. */
export function maskBehindLogo(ctx, { x, y, size, image }, { turn, scale }, { whole = false } = {}) {
  if (!image?.complete || !image.naturalWidth) return
  ctx.save()
  ctx.beginPath()
  ctx.rect(whole ? x - size : x, y - size, whole ? size * 2 : size, size * 2)
  ctx.clip()
  ctx.globalCompositeOperation = 'destination-out'
  ctx.translate(x, y)
  ctx.rotate(turn * Math.PI / 180)
  ctx.scale(scale, scale)
  ctx.drawImage(image, -size / 2, -size / 2, size, size)
  ctx.restore()
}

/** The way through the logo: a dark pool that opens before the dragon shows, with its eyes in it. */
export function drawPortal(ctx, { x, y }, { scale, palette, open, eyes, blink, time }) {
  if (open <= 0) return
  const radius = 20 * scale * ease(open)
  const pool = ctx.createRadialGradient(x, y, 0, x, y, radius)
  pool.addColorStop(0, palette.ink)
  pool.addColorStop(0.72, palette.night)
  pool.addColorStop(1, fade(palette.accent, 0))
  ctx.fillStyle = pool
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, 7)
  ctx.fill()
  ctx.lineCap = 'round'
  for (let arm = 0; arm < 3; arm += 1) {
    const turn = time * 3.4 + arm * 2.09
    ctx.strokeStyle = fade(palette.glow, 0.55 * open)
    ctx.lineWidth = 1.4 * scale
    ctx.beginPath()
    ctx.arc(x, y, radius * 0.82, turn, turn + 0.9)
    ctx.stroke()
  }
  if (eyes <= 0) return
  ctx.fillStyle = palette.iris
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.ellipse(x + side * 6.4 * scale, y, 4.1 * scale * eyes, 4.6 * scale * eyes * (1 - blink), side * -0.2, 0, 7)
    ctx.fill()
  }
  ctx.fillStyle = palette.ink
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.ellipse(x + side * 6 * scale, y + 0.5 * scale, 1.5 * scale * eyes, 3.6 * scale * eyes * (1 - blink), 0, 0, 7)
    ctx.fill()
  }
}

export function drawDragon(ctx, body, { scale, floor, palette, expression, loose }) {
  const frames = body.joints.map((_, index) => frameAt(body, index))
  const grown = ease(clamp(body.length * 1.5, 0, 1))
  const look = { scale, palette, grown, heat: expression.charge, swallow: expression.swallow, pulses: loose.pulses, swing: loose.swing }
  const legs = { scale, palette, floor, swing: loose.swing }
  ctx.lineJoin = 'round'

  drawWing(ctx, body, frames, { ...look, far: true, stretch: expression.stretch })
  // On its back it lies on both wings.
  const onBack = body.doze > 0.45
  if (onBack) drawWing(ctx, body, frames, { ...look, stretch: 0 })
  drawLeg(ctx, body, frames, { ...legs, index: HIP, far: true })
  drawLeg(ctx, body, frames, { ...legs, index: SHOULDER, far: true })
  drawTailFlaps(ctx, body, frames, { ...look, open: loose.fins, curl: loose.leaf.at })
  drawCrest(ctx, body, frames, look)
  drawTorso(ctx, body, frames, look)
  drawLeg(ctx, body, frames, { ...legs, index: HIP })
  // A lifted paw comes in front of the chin, so a wave is never hidden by it.
  const lifted = expression.paw > 0.3
  const nearPaw = () => drawLeg(ctx, body, frames, { ...legs, index: SHOULDER, raise: expression.paw })
  if (!lifted) nearPaw()
  if (!onBack) drawWing(ctx, body, frames, { ...look, stretch: expression.stretch })
  // Its face is the point of it, so nothing passes in front.
  drawHead(ctx, body, { scale, palette, expression, loose })
  if (lifted) nearPaw()
}
