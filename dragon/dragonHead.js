/** Draws the composer dragon's head. It is a ball that really turns: every feature sits on it in three dimensions, so it can look at you, away, or anywhere between. */
import { HEAD, approach, clamp, ease, lerp, wrapAngle } from './dragonBody.js'
import { fade } from './dragonPalette.js'
import { fillLimb, inkLimbs, limb, round } from './dragonShapes.js'

const SKULL = 19.5
export const SIDEWAYS = 0.66 // how far it turns to look along the page; 0 looks at you
const MOUTH = [0, -10, 25]
const NOSE = [0, -4, 28]

const spring = () => ({ at: 0, speed: 0 })
function pull(joint, to, stiffness, damping, dt) {
  joint.speed += ((to - joint.at) * stiffness - joint.speed * damping) * dt
  joint.at += joint.speed * dt
}

/** Everything that arrives late and overshoots: the head itself, cheek spikes and tail leaf. */
export function createFollowThrough() {
  return {
    yaw: spring(), pitch: spring(), spin: spring(), squish: spring(), dropX: spring(), dropY: spring(),
    frill: spring(), bend: spring(), swingX: spring(), swingY: spring(), swing: { x: 0, y: 0 }, leaf: spring(), fins: 0.4, tailWay: null, last: null, hips: null, pulses: [],
  }
}

export function followThrough(loose, { yaw, pitch, spin, squish, frill, fins, body, scale }, dt) {
  pull(loose.yaw, yaw, 190, 17, dt)
  pull(loose.pitch, pitch, 170, 16, dt)
  // The short way round, however far it has rolled.
  pull(loose.spin, loose.spin.at + wrapAngle(spin - loose.spin.at), 210, 18, dt)
  pull(loose.squish, squish, 330, 13, dt)
  loose.squish.at = clamp(loose.squish.at, -0.3, 0.3)
  // The heavy head is left behind by every start and stop.
  const neck = body.joints[0]
  const moved = loose.last ? [(neck.x - loose.last.x) / dt, (neck.y - loose.last.y) / dt] : [0, 0]
  loose.last = { x: neck.x, y: neck.y }
  pull(loose.dropX, clamp(-moved[0] * 0.012, -5, 5), 150, 11, dt)
  pull(loose.dropY, clamp(-moved[1] * 0.012, -6, 6), 150, 11, dt)

  // Legs and folded wings hang loosest of all.
  const hips = body.rest[12]
  const carried = loose.hips ? [(hips.x - loose.hips.x) / dt, (hips.y - loose.hips.y) / dt] : [0, 0]
  loose.hips = { x: hips.x, y: hips.y }
  pull(loose.swingX, clamp(-carried[0] * 0.035, -9, 9), 75, 6, dt)
  pull(loose.swingY, clamp(-carried[1] * 0.035, -8, 8), 75, 6, dt)
  loose.swing = { x: clamp(loose.swingX.at, -11, 11), y: clamp(loose.swingY.at, -9, 9) }

  pull(loose.frill, frill, 210, 12, dt)
  loose.frill.at = clamp(loose.frill.at, -1.5, 1.5)
  pull(loose.bend, clamp(-loose.frill.speed * 0.08 - loose.yaw.speed * 0.05 + moved[1] * 0.002, -1.2, 1.2), 120, 8, dt)
  loose.fins = lerp(loose.fins, fins, approach(7, dt))
  // Light set off by each letter runs from its nape to its tail.
  loose.pulses = loose.pulses.map(age => age + dt).filter(age => age < 1.2)

  const [end, before] = [body.joints.at(-1), body.joints.at(-3)]
  const way = Math.atan2(end.y - before.y, end.x - before.x)
  const swung = loose.tailWay === null ? 0 : wrapAngle(way - loose.tailWay) / dt
  loose.tailWay = way
  pull(loose.leaf, clamp(-swung * 0.16, -1, 1), 90, 8, dt)
  loose.leaf.at = clamp(loose.leaf.at, -1.1, 1.1)
}

/** Turns a spot on the head, [right, up, towards you] while it faces you, to where it shows now. */
function turned(loose, [x, y, z]) {
  const [sinYaw, cosYaw] = [Math.sin(loose.yaw.at), Math.cos(loose.yaw.at)]
  const [sinPitch, cosPitch] = [Math.sin(loose.pitch.at), Math.cos(loose.pitch.at)]
  const across = x * cosYaw + z * sinYaw
  const depth = z * cosYaw - x * sinYaw
  return [across, -(y * cosPitch + depth * sinPitch), depth * cosPitch - y * sinPitch]
}

const headSize = (body, scale) => scale * HEAD * ease(clamp(body.length * 3, 0, 1))
const lean = loose => clamp(loose.yaw.at / SIDEWAYS, -1, 1) * 5

/** The same, on the canvas. */
function onCanvas(body, loose, scale, spot) {
  const [x, y] = turned(loose, spot)
  const size = headSize(body, scale)
  const [cos, sin] = [Math.cos(loose.spin.at), Math.sin(loose.spin.at)]
  const [localX, localY] = [x + lean(loose), y - 11]
  const neck = body.joints[0]
  return { x: neck.x + loose.dropX.at * scale + (cos * localX - sin * localY) * size, y: neck.y + loose.dropY.at * scale + (sin * localX + cos * localY) * size }
}
/** Where fire or a sneeze leaves the mouth. */
export const mouthOf = (body, loose, scale) => onCanvas(body, loose, scale, MOUTH)
/** The tip of its nose, where a snore blows its bubble. */
export const noseOf = (body, loose, scale) => onCanvas(body, loose, scale, NOSE)
export const crownOf = (body, loose, scale) => onCanvas(body, loose, scale, [0, 30, 0])

function heart(ctx, size) {
  ctx.beginPath()
  ctx.moveTo(0, size)
  ctx.bezierCurveTo(-size * 1.7, -size * 0.2, -size * 0.8, -size * 1.4, 0, -size * 0.45)
  ctx.bezierCurveTo(size * 0.8, -size * 1.4, size * 1.7, -size * 0.2, 0, size)
  ctx.fill()
}

/** One eye, drawn at the origin. `inner` is the side its nose is on: 1 right, -1 left. */
function drawEye(ctx, palette, { gaze, blink, wide, squint, sleepy, pupil, hunting, sad, laughing, loving, smile }, inner) {
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (laughing || squint > 0.5 || blink > 0.86) {
    // Closed eyes are drawn in light, or they would vanish into dark skin.
    const soft = fade(palette.glow, 0.72)
    const line = laughing
      ? [[-5.5 * inner, -4.6], [-0.5 * inner, -1.9], [3.2 * inner, 0], [-0.5 * inner, 1.9], [-5.5 * inner, 4.6]]
      : [-1, -0.55, 0, 0.55, 1].map(u => [u * 7, (squint > 0.5 ? -1 : 1) * (1 - u * u) * 4.8 + (squint > 0.5 ? 1.5 : -1)])
    // Thickest in the middle and gone at the ends, like one stroke of a brush.
    fillLimb(ctx, soft, line.map(([x, y], index) => [x, y, [0.25, 0.85, 1.1, 0.85, 0.25][index]]), 5)
    return
  }
  const [wideX, tallY] = [8.4 * (1 + wide * 0.12), 10 * (1 + wide * 0.16)]
  ctx.save()
  ctx.beginPath()
  // A blink squashes the eye wide before it shuts.
  ctx.ellipse(0, 0, wideX * (1 + blink * 0.12), tallY * (1 - blink * 0.45), 0, 0, 7)
  ctx.lineWidth = 1.6
  ctx.strokeStyle = palette.ink
  ctx.stroke()
  const iris = ctx.createLinearGradient(0, -10, 0, 10)
  iris.addColorStop(0, palette.irisDark)
  iris.addColorStop(0.42, palette.iris)
  iris.addColorStop(1, '#fff6c4')
  ctx.fillStyle = iris
  ctx.fill()
  ctx.clip()
  const [px, py] = [gaze.x * 2.6, gaze.y * 3 + 0.3]
  if (loving) {
    ctx.fillStyle = palette.heart
    ctx.save()
    ctx.translate(px * 0.6, py * 0.6 + 0.6)
    heart(ctx, 6)
    ctx.restore()
  } else {
    ctx.fillStyle = palette.ink
    ctx.beginPath()
    // Round when it is fond or curious, narrow when it hunts, a dot when it is shocked.
    ctx.ellipse(px, py, lerp(1.7, 6, pupil) * (1 - wide * 0.4), lerp(7, 7.4, pupil) * (1 - wide * 0.4), 0, 0, 7)
    ctx.fill()
    // Light pooled in the bottom of the eye.
    ctx.fillStyle = fade(palette.ember, 0.55)
    ctx.beginPath()
    ctx.ellipse(px, py + 4.4, 3.4 * pupil, 1.9, 0, 0, 7)
    ctx.fill()
  }
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.arc(px + 2.3, py - 3.5, 2.7, 0, 7)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(px - 2.7, py + 2.7, 1.25, 0, 7)
  ctx.fill()
  // Lids do half the acting: slanted in when it means it, out when it is sad, and pushed up from below by a grin.
  const shut = Math.max(sleepy * 0.42, blink, hunting * 0.15, sad * 0.2)
  const slant = (hunting * 2.4 - sad * 3.6) * inner
  ctx.strokeStyle = fade(palette.ink, 0.75)
  ctx.lineWidth = 1.5
  if (shut > 0.02) {
    const low = -tallY + shut * tallY * 1.7
    ctx.fillStyle = palette.lid
    ctx.beginPath()
    ctx.moveTo(-12, low + 3 - slant)
    ctx.quadraticCurveTo(0, low - 3.6, 12, low + 3 + slant)
    ctx.lineTo(14, -20)
    ctx.lineTo(-14, -20)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  }
  const cheek = clamp(smile, 0, 1) * 1.7 + blink * 4
  ctx.fillStyle = palette.lid
  ctx.beginPath()
  ctx.moveTo(-13, tallY + 3)
  ctx.quadraticCurveTo(0, tallY - cheek * 1.9, 13, tallY + 3)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
  // A thick upper lash line that flicks out at the far corner.
  if (blink < 0.3) {
    ctx.strokeStyle = palette.ink
    ctx.lineWidth = 1.9
    ctx.beginPath()
    ctx.ellipse(0, 0, wideX + 0.6, tallY + 0.6, 0, Math.PI * 1.12, Math.PI * 1.88)
    ctx.stroke()
  }
}

/** Points on the head, [right, up, towards you, radius], as a limb on the page. */
const placed = (loose, side, points) => points.map(([x, y, z, radius]) => [...turned(loose, [x * side, y, z]).slice(0, 2), radius])

/** Somewhere between horns and ears: tall soft paddles, narrow where they grow and widest past the middle, and a small nub inside each. */
const PLATES = [
  { sway: 1, points: [[13, 10, -4, 3.3], [15.8, 15, -5, 4.7], [18.6, 20, -7.2, 5.5], [20.8, 24.8, -9.8, 4.9], [22, 28.8, -12.2, 3.2]] },
  { sway: 0.4, points: [[6.6, 14.5, 1, 3.4], [7.4, 18.2, -0.5, 2.9], [8, 20.8, -2.2, 2.4], [8.3, 22.2, -3.4, 2]] },
]
function drawPlates(ctx, palette, loose, side) {
  for (const { sway, points } of PLATES) {
    // They stand up when it is glad and sink outwards when it is sad, a little late.
    const [[rootX, rootY]] = points
    const tip = clamp(loose.frill.at * (loose.frill.at < 0 ? 0.62 : 0.1) + loose.bend.at * 0.16, -0.75, 0.3) * sway
    const spine = placed(loose, side, points.map(([x, y, z, radius], index) => {
      const turn = tip * index / (points.length - 1)
      const [out, up] = [x - rootX, y - rootY]
      return [rootX + out * Math.cos(turn) - up * Math.sin(turn), rootY + up * Math.cos(turn) + out * Math.sin(turn), z, radius]
    }))
    // One solid colour, growing out of the head: a lighter middle would make it a rabbit's ear.
    const [[fromX, fromY], [toX, toY]] = [spine[0], spine.at(-2)]
    const skin = ctx.createLinearGradient(fromX, fromY, toX + 0.01, toY)
    skin.addColorStop(0.15, palette.hide)
    skin.addColorStop(1, palette.horn)
    inkLimbs(ctx, palette.contour, 1.4, [[skin, spine]])
    // A crease where it folds back.
    if (sway === 1) fillLimb(ctx, palette.contour, spine.slice(1, 4).map(([x, y], index) => [x + side * 0.6, y, [0.2, 0.65, 0.15][index]]))
  }
}

/** Two round lobes at each cheek. They do what ears would: perk up, droop, and arrive late. */
function drawFrill(ctx, palette, loose, side, near) {
  const lift = loose.frill.at
  for (const [up, long, wide, way] of [[-9.5, 8, 3.5, -0.3], [-1.5, 11, 4, 0.3]]) {
    const angle = way + lift * 0.42 + loose.bend.at * 0.35
    const root = [18.6, up, -8.5]
    const spine = placed(loose, side, [-0.25, 0.3, 0.7, 1].map((along, index) => {
      const turn = angle + along * 0.35
      return [root[0] + Math.cos(turn) * long * along, root[1] + Math.sin(turn) * long * along, root[2] - long * 0.55 * along, wide * [0.9, 1, 0.92, 0.66][index]]
    }))
    let ink = palette.contour
    if (near) {
      // It grows out of the cheek, with no line across its root.
      ink = ctx.createLinearGradient(spine[0][0], spine[0][1], spine[2][0] + 0.01, spine[2][1])
      ink.addColorStop(0.25, fade(palette.contour, 0))
      ink.addColorStop(1, palette.contour)
    }
    inkLimbs(ctx, ink, 1.4, [[near ? palette.hide : palette.horn, spine]])
  }
}

/** A row of tiny scales from its crown down to its brow, smaller as they go. */
function drawRidge(ctx, palette, loose) {
  for (let step = 0; step < 5; step++) {
    const turn = 1.28 - step * 0.2
    const [x, y, depth] = turned(loose, [0, -1 + 19 * Math.sin(turn), 19 * Math.cos(turn)])
    if (depth < 2) continue
    const size = 2.3 - step * 0.28
    fillLimb(ctx, palette.hornLight, [[x - size, y + size * 0.55, 0.2], [x, y - size * 0.35, size * 0.36], [x + size, y + size * 0.55, 0.2]], 3)
  }
}

/** The mouth wraps round the muzzle; it can smile, pout, gasp, or open wide on a tongue and two small fangs. */
function drawMouth(ctx, palette, loose, { open, smile, oh, charge }) {
  const half = 1.2 * (1 - oh * 0.62)
  const lip = (u, drop) => {
    const turn = u * half
    const lifted = smile * 5.4 * u * u - smile * 1.6
    return turned(loose, [15 * Math.sin(turn), -10.5 + lifted * (1 - oh) - drop, 9 + 14 * Math.cos(turn)])
  }
  const steps = Array.from({ length: 17 }, (_, index) => index / 8 - 1)
    // Only the part that has not gone round the far side.
    .filter(u => turned(loose, [Math.sin(u * half), 0, Math.cos(u * half)])[2] > 0.12)
  const upper = steps.map(u => lip(u, 0))
  if (open > 0.06) {
    const [first, last] = [steps[0], steps.at(-1)]
    const gape = u => open * lerp(10.5, 9, oh) * Math.max(0, 1 - ((u - (first + last) / 2) / ((last - first) / 2)) ** 2) ** 0.55
    const lower = steps.map(u => lip(u, gape(u)))
    ctx.save()
    ctx.beginPath()
    round(ctx, [...upper, ...lower.reverse()].map(([x, y]) => [x, y]))
    ctx.lineWidth = 1.2
    ctx.strokeStyle = palette.contour
    ctx.stroke()
    ctx.fillStyle = charge > 0.05 ? palette.accent : '#3d0b38'
    ctx.fill()
    ctx.clip()
    const [tongueX, tongueY] = lip((first + last) / 2, open * 10)
    ctx.fillStyle = '#ff86b9'
    ctx.beginPath()
    ctx.ellipse(tongueX, tongueY, 6.6, 4.6 * open + 1, 0, 0, 7)
    ctx.fill()
    ctx.restore()
  }
  const last = steps.length - 1
  fillLimb(ctx, fade(palette.rim, 0.6), upper.map(([x, y], index) => [x, y, index === 0 || index === last ? 0.3 : 0.8]), 2)
  // Two little fangs, which stay out when it shuts its mouth.
  if (oh < 0.5 && smile > 0) {
    for (const u of [-0.44, 0.44]) {
      if (u < steps[0] || u > steps.at(-1)) continue
      const [x, y] = lip(u, 0.4)
      const long = 2.1 + open * 0.9
      fillLimb(ctx, '#ffffff', [[x, y, 1.3], [x, y + long * 0.6, 0.95], [x, y + long, 0.4]])
    }
  }
}

export function drawHead(ctx, body, { scale, palette, expression, loose }) {
  const { open, tilt, hunting, puffed, sad, wide, blush } = expression
  const size = headSize(body, scale)
  const nearSide = loose.yaw.at > 0 ? -1 : 1
  ctx.save()
  ctx.translate(body.joints[0].x + loose.dropX.at * scale, body.joints[0].y + loose.dropY.at * scale)
  ctx.rotate(loose.spin.at + tilt)
  const squish = loose.squish.at
  ctx.scale(size * (1 + squish * 0.6), size * (1 - squish))
  ctx.translate(lean(loose), -11)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  const flat = spot => turned(loose, spot).slice(0, 2)

  for (const side of [-nearSide, nearSide]) drawPlates(ctx, palette, loose, side)
  const inFront = side => side === nearSide && Math.abs(loose.yaw.at) > 0.3
  for (const side of [-nearSide, nearSide]) if (!inFront(side)) drawFrill(ctx, palette, loose, side, false)

  // Skull, muzzle, cheeks and jaw are one soft lump.
  const cheeks = puffed * 5
  const lump = [
    [[-7 * Math.cos(loose.yaw.at), -1, SKULL], [7 * Math.cos(loose.yaw.at), -1, SKULL]],
    [[...flat([0, -5, 6]), 13], [...flat([0, -7, 19]), 9.4 + puffed * 2]],
    [[...flat([-7, -7.4, 15]), 8.6 + puffed * 2], [...flat([7, -7.4, 15]), 8.6 + puffed * 2]],
    [[...flat([-15, -7, 4]), 9.4 + cheeks], [...flat([15, -7, 4]), 9.4 + cheeks]],
    ...(open > 0.06 ? [[[...flat([-5, -9 - open * 4.5, 13]), 8.6], [...flat([5, -9 - open * 4.5, 13]), 8.6]]] : []),
  ].map(part => limb(part, 3))
  const trace = () => { ctx.beginPath(); for (const outline of lump) round(ctx, outline) }
  trace()
  ctx.lineWidth = 1.7
  ctx.strokeStyle = palette.contour
  ctx.stroke()
  ctx.fillStyle = palette.hide
  ctx.fill()
  ctx.save()
  ctx.clip()
  // One curved shadow under the face.
  ctx.fillStyle = palette.hideDark
  ctx.beginPath()
  ctx.rect(-60, -60, 120, 120)
  ctx.ellipse(-4, -8, 27.5, 24.5, 0.1, 0, 7)
  ctx.fill('evenodd')
  ctx.restore()

  for (const side of [-nearSide, nearSide]) if (inFront(side)) drawFrill(ctx, palette, loose, side, true)
  // It only blushes when it is in love.
  if (blush > 0.02) for (const side of [-1, 1]) {
    const [x, y, depth] = turned(loose, [20.5 * side, -7, 9])
    if (depth < 3) continue
    ctx.fillStyle = fade('#ff7fb8', 0.5 * blush)
    ctx.beginPath()
    ctx.ellipse(x, y, 4.6 * clamp(depth / 11, 0.4, 1), 2.9, 0, 0, 7)
    ctx.fill()
  }
  drawRidge(ctx, palette, loose)
  drawMouth(ctx, palette, loose, expression)
  for (const side of [-1, 1]) {
    const [x, y, depth] = turned(loose, [3 * side, -4.4, 27])
    if (depth < 8) continue
    ctx.fillStyle = palette.ink
    ctx.beginPath()
    ctx.ellipse(x, y, 1.35, 1, side * 0.5, 0, 7)
    ctx.fill()
  }

  for (const side of [-nearSide, nearSide]) {
    const [x, y, depth] = turned(loose, [13.2 * side, 2.6, 17])
    const narrow = clamp(depth / 17 * 1.08, 0.5, 1)
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(narrow, 1)
    drawEye(ctx, palette, expression, -side)
    ctx.restore()
    // Brows: together and down when it means it, up in the middle when it is sad.
    const raised = Math.max(0, loose.frill.at) * 1.6 + wide * 3
    const slope = hunting * 2.6 - sad * 4
    const middle = y - 13.6 - raised + hunting * 2
    const brow = [[-6.5, 0.6 - slope, 0.5], [0, -1.8, 1.8], [6.5, 0.6 + slope, 0.7]]
    // Kept on the head, or the far one sticks out like a hair.
    ctx.save()
    trace()
    ctx.clip()
    fillLimb(ctx, palette.hideLight, brow.map(([across, drop, radius]) => [x + (across * -side - side * (1 - narrow) * 7) * narrow, middle + drop, radius * (0.4 + narrow * 0.6)]))
    ctx.restore()
  }
  ctx.restore()
}
