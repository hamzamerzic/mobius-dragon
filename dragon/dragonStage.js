/** Runs the composer dragon: turns its decisions into flight paths, small scenes and expressions, and paints each frame. */
import { FIRE_SECONDS, createDragonMind } from './dragonMind.js'
import { approach, clamp, createDragonBody, ease, lerp, wrapAngle } from './dragonBody.js'
import { drawDragon, drawPortal, maskBehindLogo } from './dragonArt.js'
import { SIDEWAYS, createFollowThrough, crownOf, followThrough, mouthOf, noseOf } from './dragonHead.js'
import { createDragonEffects } from './dragonEffects.js'

// Flights that may point it straight up, down or over backwards.
const ACROBATIC = new Set(['emerge', 'infinity', 'chase', 'loop', 'hunt', 'swoop', 'thread', 'leave'])
const PEEK_SECONDS = 0.95
const CROUCH_SECONDS = 0.24
const FLAMES_FROM = FIRE_SECONDS * 0.72 // of the seconds left, after the breath in
const MAX_CANVAS_PIXELS = 4_000_000

/**
 * `measure()` returns the scene in canvas pixels: { width, height, floor,
 * perch: [left, right], home: {x, y, size, image} | null }, or null
 * while it has no size. `onLogo({turn, scale})` says how far the logo is knocked
 * round, in degrees, and swollen, each time that changes.
 * `caret()` returns where the words are being written, or null. `colors()`
 * returns the theme's dragonPalette.
 */
export function createDragonStage({ canvas, seed, measure, caret, colors, still = false, onLogo, onGone }) {
  const ctx = canvas.getContext('2d')
  const mind = createDragonMind(seed)
  const body = createDragonBody()
  const { random } = mind
  const effects = createDragonEffects({ ctx, random })
  const loose = createFollowThrough()
  let palette = colors()
  let scene = null
  let detail = 1 // sharpness, which gives way when the device cannot keep up
  let strain = 0
  let base = 1
  let depth = 1 // nearer or further from the glass
  let scale = 1
  let frame = 0
  let previous = 0
  let paused = false
  let action = ''
  let plan = {}
  let seat = { x: 0, y: 0 }
  let hop = null
  let crouch = 0
  let walk = null
  let squash = 0
  let squashSpeed = 0
  let portal = 0
  let firefly = null
  let words = null // the caret, re-read after each edit
  let wordsStale = true
  let pointer = null
  let blinkIn = 2
  let headAngle = 0
  let nextSnore = 0
  let sneezed = false
  let hiccups = 0
  let threading = 0 // seconds it still counts as woven through the logo
  let dream = 0
  let bubble = 0
  let wondering = false
  let meeting = 0 // 1 when it looks straight at you
  let glanceIn = 3
  let felt = ''
  let blaze = null // the logo alight
  let edge = null // the composer's edge alight
  const logo = { turn: 0, spin: 0, swell: 0, puff: 0, shown: '0 1', pose: { turn: 0, scale: 1 } }
  let burning = false
  const face = { gaze: { x: 0, y: 0 }, open: 0, wide: 0, tilt: 0, stretch: 0, paw: 0, sleepy: 0, hunting: 0, pupil: 0.7, charge: 0, blink: 0, squint: 0, puffed: 0, swallow: 0, smile: 0.7, oh: 0, sad: 0, blush: 0, laughing: false, loving: false }

  const point = () => words || { x: lerp(scene.perch[0], scene.perch[1], 0.2), y: scene.floor + 20 }
  const doorway = () => scene.home || { x: scene.width / 2, y: sky().top }
  const sky = () => {
    const side = 52 * base
    const top = 62 * base
    return { left: side, right: scene.width - side, top, bottom: Math.max(top + 10, scene.floor - 60 * base) }
  }
  const within = ({ x, y }) => {
    const { left, right, top, bottom } = sky()
    return { x: clamp(x, left, right), y: clamp(y, top, bottom) }
  }
  // Room for the whole tail, whichever way it faces.
  const seats = () => {
    const low = Math.max(scene.perch[0] + 34 * base, 94 * base)
    return [low, Math.max(low, Math.min(scene.perch[1] - 40 * base, scene.width - 94 * base))]
  }
  const distanceTo = target => Math.hypot(target.x - body.x, target.y - body.y)

  function resize() {
    const hadLogo = !!scene?.home
    scene = measure()
    if (!scene) return
    if (hadLogo && !scene.home) { effects.quenchLogo(); blaze = null; portal = 0 }
    base = clamp(scene.width / 430, 0.88, 1.15)
    const density = detail * Math.min(window.devicePixelRatio || 1, 2.25, Math.sqrt(MAX_CANVAS_PIXELS / (scene.width * scene.height || 1)))
    const width = Math.round(scene.width * density)
    const height = Math.round(scene.height * density)
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    ctx.setTransform(density, 0, 0, density, 0, 0)
    wordsStale = true
    palette = colors()
  }

  function begin(next) {
    const from = action
    action = next
    const airborne = body.settle < 0.4
    hop = null
    walk = null
    if (next !== 'hunt' && firefly) firefly.leaving = true
    // It gathers itself before leaving the composer.
    crouch = !airborne && next !== 'perch' && next !== 'nap' ? CROUCH_SECONDS : 0
    const side = random() < 0.5 ? -1 : 1
    const home = doorway()
    const { left, right, top, bottom } = sky()
    if (next === 'emerge') {
      body.placeInside(home.x, home.y)
      effects.clear()
      Object.assign(body, { face: side, turn: side, roll: side, heading: -Math.PI / 2 + side * 0.5 })
      headAngle = body.heading
      plan = within({ x: home.x + side * scene.width * 0.3, y: home.y - 120 * base })
    } else if (next === 'watch') {
      plan = { side, drift: random() * 6 }
    } else if (next === 'wander') {
      plan = { a: random() * 9, b: random() * 9 }
    } else if (next === 'infinity') {
      const width = Math.min((right - left) / 2, 170 * base)
      plan = { x: scene.width / 2, y: clamp(home.y, top + width * 0.4, bottom - width * 0.4), width, along: random() < 0.5 ? 0 : Math.PI, swept: 0 }
    } else if (next === 'thread') {
      plan = { ...home, width: Math.min(home.x - left, right - home.x, 150 * base), along: Math.PI, swept: 0, passed: false }
    } else if (next === 'ignite') {
      const from = body.x < home.x ? -1 : 1
      plan = { from, x: home.x + from * 128 * base, y: home.y - 26 * base, lit: false }
    } else if (next === 'breathe') {
      plan = { a: random() * 9, b: random() * 9 }
    } else if (next === 'orbit') {
      plan = { ...home, along: Math.atan2(body.y - home.y, body.x - home.x), turn: side }
    } else if (next === 'chase' || next === 'loop') {
      const radius = (next === 'chase' ? 30 : 44) * base
      plan = { ...within({ x: body.x, y: body.y - radius }), radius, turn: -body.face, along: Math.PI / 2 }
    } else if (next === 'hunt') {
      plan = within({ x: lerp(left, right, 0.25 + random() * 0.5), y: lerp(top, bottom, 0.2 + random() * 0.45) })
    } else if (next === 'swoop') {
      const start = body.x < scene.width / 2 ? left : right
      plan = { start, end: start === left ? right : left, top, bottom, along: -1, rolled: false }
    } else if (next === 'startle') {
      const away = body.x > point().x ? 1 : -1
      effects.mark({ x: body.x, y: body.y - 40 * base }, '!', palette.rim, base)
      plan = within({ x: body.x + away * 130 * base, y: body.y - 140 * base })
    } else if (next === 'perch' && from !== 'nap') {
      // Lands near the words, but not always in the same spot.
      plan = { x: clamp(point().x + (random() - 0.35) * 190 * base, ...seats()) }
      if (airborne) seat = { x: plan.x, y: scene.floor }
    } else if (next === 'leave') {
      plan = { x: body.x + (body.x < scene.width / 2 ? 1 : -1) * scene.width * 0.7, y: -280 * base }
    } else plan = {}
  }

  /** Follows a point moving round a circle. */
  function circle(dt, speed) {
    const turned = plan.turn * dt * speed * scale / plan.radius
    plan.along += turned
    body.steer({ x: plan.x + Math.cos(plan.along) * plan.radius, y: plan.y + Math.sin(plan.along) * plan.radius },
      dt, { speed: speed * 1.2 * scale, grip: 16, arrive: false })
    return Math.abs(turned)
  }

  /** A firefly drifts in, and it cannot help itself. */
  function hunt(dt) {
    if (plan.caught) return null
    if (!firefly) {
      firefly = { x: plan.x, y: plan.y, vx: 0, vy: -60, age: 0, drift: random() * 9 }
      effects.mark({ x: body.x, y: body.y - 44 * base }, '!', palette.rim, base)
    }
    const gap = distanceTo(firefly)
    if (firefly.age < 0.7) {
      // Astonished.
      body.steer({ x: firefly.x - body.face * 78 * base, y: firefly.y + 10 }, dt, { speed: 120 * scale })
      return firefly
    }
    const surge = 0.75 + 0.45 * Math.sin(firefly.age * 2.6)
    body.steer({ x: firefly.x + firefly.vx * 0.1, y: firefly.y + firefly.vy * 0.1 }, dt, { speed: 275 * surge * scale, grip: 5.5, arrive: false })
    if (firefly.age > 2.4 && gap < 30 * scale) {
      effects.burst(firefly, { count: 16, speed: 120 * base, color: palette.glow, size: 1.7 * base })
      effects.ring(firefly, palette.glow, 30 * base)
      firefly = null
      plan.caught = true
      mind.affection = 0.75
      mind.finishFlight()
    }
    return firefly
  }

  function moveFirefly(dt) {
    if (!firefly) return
    firefly.age += dt
    const t = firefly.age + firefly.drift
    const gapX = firefly.x - body.x
    const gapY = firefly.y - body.y
    const gap = Math.hypot(gapX, gapY) || 1
    // It dodges less as it tires.
    const dodge = clamp(1 - gap / (110 * base), 0, 1) * clamp(1.4 - firefly.age * 0.2, 0.25, 1)
    const { left, right, top, bottom } = sky()
    firefly.vx += (Math.sin(t * 2.3) * 260 + (gapX / gap) * dodge * 1500 + (clamp(firefly.x, left, right) - firefly.x) * 30 - firefly.vx * 2) * dt
    firefly.vy += (Math.cos(t * 3.1) * 240 + (gapY / gap) * dodge * 1300 + (firefly.leaving ? 0 : clamp(firefly.y, top, bottom) - firefly.y) * 30 - firefly.vy * 2 - (firefly.leaving ? 900 : 0)) * dt
    firefly.x += firefly.vx * dt
    firefly.y += firefly.vy * dt
    if (firefly.leaving && firefly.y < -20) firefly = null
  }

  /** An ∞ whose crossing is the hole in the logo: in front on the left, behind on the right. */
  function thread(dt) {
    if (!scene.home) { mind.finishFlight(); return }
    const { x, y } = scene.home
    const bend = 1 + Math.sin(plan.along) ** 2
    const carrot = { x: x + plan.width * Math.cos(plan.along) / bend, y: y + plan.width * 1.25 * Math.sin(plan.along) * Math.cos(plan.along) / bend }
    if (distanceTo(carrot) < 40 * base) {
      const turned = dt * 250 * base / (plan.width / Math.sqrt(bend))
      plan.along += turned
      plan.swept += turned
    }
    body.steer(carrot, dt, { speed: 262 * base, grip: 13, arrive: false })
    if (plan.swept > 0.3) threading = 1.1
    const inside = distanceTo(scene.home) < 15 * base
    if (inside && !plan.passed && plan.swept > 0.3) {
      effects.ring(scene.home, palette.rim, 62 * base)
      effects.burst(scene.home, { count: 14, speed: 150 * base, color: palette.glow, size: 1.6 * base })
      knock(70 * Math.sign(body.vx || 1), 0.4)
    }
    plan.passed = inside
    if (plan.swept > Math.PI * 4) mind.finishFlight()
  }

  const knock = (spin, puff) => { logo.spin += spin; logo.puff += puff }

  /** The logo hangs on springs: it stretches round the dragon, is knocked round
   *  as the dragon goes by, and settles. */
  function swayLogo(dt) {
    const stretched = threading > 0 && scene.home && body.length > 0
      && body.joints.some(joint => Math.hypot(joint.x - scene.home.x, joint.y - scene.home.y) < 14 * base)
    logo.spin += (-logo.turn * 130 - logo.spin * 7) * dt
    logo.turn += logo.spin * dt
    logo.puff += (((stretched ? 0.04 : 0) - logo.swell) * 240 - logo.puff * 10) * dt
    logo.swell += logo.puff * dt
    if (!stretched && Math.abs(logo.turn) + Math.abs(logo.spin) / 12 < 0.15 && Math.abs(logo.swell) + Math.abs(logo.puff) / 16 < 0.002) {
      Object.assign(logo, { turn: 0, spin: 0, swell: 0, puff: 0 })
    }
    const turn = Math.round(logo.turn * 10) / 10
    const size = Math.round((1 + clamp(logo.swell, -0.15, 0.2)) * 1000) / 1000
    logo.pose = { turn, scale: size }
    if (logo.shown === `${turn} ${size}`) return
    logo.shown = `${turn} ${size}`
    onLogo?.(logo.pose)
  }

  /** It squares up to the logo, sets it alight, and then of course has to fly through it. */
  function ignite(dt) {
    if (!scene.home) { mind.finishFlight(); return null }
    const float = Math.sin(body.time * 2.4) * 5 * base
    body.steer({ x: plan.x, y: plan.y + float }, dt, { speed: 290 * scale, grip: 6 })
    if (!plan.lit && distanceTo(plan) < 24 * base) {
      plan.lit = true
      mind.fire = FIRE_SECONDS
    }
    if (plan.lit && !blaze && mind.fire < FLAMES_FROM - 0.32) blaze = { age: 0, from: plan.from > 0 ? 0 : Math.PI }
    if (plan.lit && mind.fire === 0) mind.finishFlight('thread')
    return scene.home
  }

  /** Fire runs both ways round the logo from where it was hit, burns, and gutters out; so does the composer's edge. */
  function tendFires(dt) {
    if (blaze) {
      blaze.age += dt
      const spread = clamp(blaze.age / 0.75, 0, 1) * Math.PI
      const strength = clamp((11 - blaze.age) / 3, 0, 1)
      if (strength === 0 || !scene.home) blaze = null
      else {
        blaze.strength = strength * clamp(blaze.age / 0.5, 0, 1)
        for (let count = 160 * dt * strength * (0.3 + 0.7 * spread / Math.PI); count > random(); count -= 1) {
          const angle = blaze.from + (random() * 2 - 1) * spread
          effects.lickLogo(scene.home, angle)
          if (random() < 0.035) effects.ember({ x: scene.home.x + Math.cos(angle) * 34 * base, y: scene.home.y + Math.sin(angle) * 34 * base }, -Math.PI / 2, 70 * base, base)
        }
      }
    }
    if (edge) {
      edge.age += dt
      const [low, high] = scene.perch
      const front = edge.x + edge.way * Math.min(edge.age * 330, 260) * base
      const burnt = edge.x + edge.way * Math.max(0, edge.age - 1.5) * 260 * base
      if ((front - burnt) * edge.way <= 4) edge = null
      else {
        for (let count = 65 * dt; count > random(); count -= 1) {
          const x = lerp(burnt, front, random())
          if (x > low + 14 * base && x < high - 14 * base) effects.lick({ x, y: scene.floor }, base * 0.95)
        }
      }
    }
  }

  function fly(dt) {
    const energy = mind.energy
    const beat = Math.sin(body.flap) * 2.5 * scale
    if (action === 'ignite') return ignite(dt)
    if (action === 'emerge') {
      if (mind.actionAge < PEEK_SECONDS) return null
      if (body.length === 0) {
        effects.burst(doorway(), { count: 18, speed: 170 * base, color: palette.glow, size: 1.6 * base })
        effects.ring(doorway(), palette.hideLight, 58 * base)
        knock(40 * (Math.sign(plan.x - doorway().x) || 1), 0.7)
      }
      body.steer(plan, dt, { speed: 300 * scale, grip: 4.5 })
      if (body.length === 1 && distanceTo(plan) < 34 * scale) mind.finishEmerging()
    } else if (action === 'watch') {
      const at = point()
      const side = at.x < sky().left + 90 * base ? 1 : at.x > sky().right - 90 * base ? -1 : plan.side
      const float = body.time + plan.drift
      body.steer(within({
        x: at.x + side * (74 + Math.sin(float * 0.9) * 16) * base,
        y: scene.floor - (108 + Math.sin(float * 1.7) * 12) * base + beat,
      }), dt, { speed: (170 + energy * 90) * scale })
      return at
    } else if (action === 'thread') {
      thread(dt)
    } else if (action === 'wander' || action === 'breathe') {
      const { left, right, top, bottom } = sky()
      const t = body.time * (0.5 + energy * 0.35)
      const noise = offset => (Math.sin(t + offset) + Math.sin(t * 1.73 + offset * 2.1) * 0.6 + Math.sin(t * 0.61 + offset * 3.7) * 0.5) / 2.1
      body.steer({ x: lerp(left, right, noise(plan.a) / 2 + 0.5), y: lerp(top, bottom, noise(plan.b) / 2 + 0.5) + beat },
        dt, { speed: (160 + energy * 90) * scale, grip: 3 })
    } else if (action === 'infinity') {
      const bend = 1 + Math.sin(plan.along) ** 2
      const carrot = { x: plan.x + plan.width * Math.cos(plan.along) / bend, y: plan.y + plan.width * 1.15 * Math.sin(plan.along) * Math.cos(plan.along) / bend }
      if (distanceTo(carrot) < 48 * scale) {
        const turned = dt * 235 * scale / (plan.width / Math.sqrt(bend))
        plan.along += turned
        plan.swept += turned
      }
      body.steer(carrot, dt, { speed: 245 * scale, grip: 11, arrive: false })
    } else if (action === 'orbit') {
      plan.along += plan.turn * dt * 2.3
      body.steer(within({ x: plan.x + Math.cos(plan.along) * 108 * base, y: plan.y + Math.sin(plan.along) * 82 * base }),
        dt, { speed: 270 * scale, grip: 7 })
    } else if (action === 'chase' || action === 'loop') {
      circle(dt, action === 'chase' ? 200 : 300)
    } else if (action === 'hunt') {
      return hunt(dt)
    } else if (action === 'swoop') {
      // Up into a corner, a wings-in dive across the page, and a roll out of it.
      if (plan.along < 0) {
        const start = { x: plan.start, y: plan.top }
        body.steer(start, dt, { speed: 260 * scale, grip: 6 })
        if (distanceTo(start) < 40 * scale) plan.along = 0
      } else {
        plan.along += dt / 1.55
        const t = clamp(plan.along, 0, 1)
        body.steer({ x: lerp(plan.start, plan.end, ease(t)), y: lerp(plan.top, plan.bottom, Math.sin(Math.PI * t) ** 1.3) },
          dt, { speed: 620 * scale, grip: 10 })
        if (t > 0.6 && !plan.rolled) { plan.rolled = true; body.spin = Math.PI * 2 }
        if (plan.along > 1.05) mind.finishFlight()
      }
    } else if (action === 'startle') {
      body.steer(plan, dt, { speed: 430 * scale, grip: 9 })
      if (mind.actionAge > 0.35) return point()
    } else if (action === 'leave') {
      body.steer(plan, dt, { speed: 860 * scale, grip: 4.5, arrive: false })
    } else if (action === 'home') {
      const home = doorway()
      const distance = distanceTo(home)
      if (plan.entering || distance < 12 * scale) {
        plan.entering = true
        Object.assign(body, { x: home.x, y: home.y, vx: 0, vy: 0 })
        body.length = Math.max(0, body.length - dt * 1.7)
        if (body.length === 0) { knock(-30, 0.6); mind.finishGoingHome() }
      } else body.steer(home, dt, { speed: 230 * scale, grip: 6, arrive: distance > 60 * scale })
    } else if (action === 'perch' || action === 'nap') land(dt)
    return null
  }

  function land(dt) {
    const above = { x: seat.x + body.face * 17 * base, y: seat.y - 46 * base }
    const distance = distanceTo(above)
    if (body.settle === 0 && distance > 10 * scale) {
      // Approach from above, then drop the last stretch.
      const lift = clamp((Math.abs(above.x - body.x) - 12 * base) * 0.5, 0, 50 * base)
      body.steer({ x: above.x, y: above.y - lift }, dt, { speed: 215 * scale, grip: 6 })
      return
    }
    if (body.settle < 0.7 && body.settle + dt * 3 >= 0.7) {
      squashSpeed += 5
      effects.dust(seat, palette.belly, base)
    }
    body.settle = Math.min(1, body.settle + dt * 3)
    body.vx *= 1 - approach(10, dt)
    body.vy *= 1 - approach(10, dt)
  }

  /** The cat in it: eyes something along the composer, wriggles, and leaps. */
  function pounce(age) {
    if (!hop && age < 0.2) {
      const [low, high] = seats()
      const prey = clamp(point().x + 30 * base, low, high)
      const far = Math.abs(prey - seat.x) > 50 * base ? prey : seat.x + (seat.x > (low + high) / 2 ? -1 : 1) * 95 * base
      hop = { from: seat.x, to: clamp(far, low, high), landed: false }
      body.face = Math.sign(hop.to - hop.from) || body.face
    }
    if (!hop) return { sway: 0, up: 0 }
    if (age < 0.85) return { sway: Math.sin(age * 34) * 2.2 * clamp(age * 2, 0, 1), up: 0 }
    const t = clamp((age - 0.85) / 0.36, 0, 1)
    seat.x = lerp(hop.from, hop.to, t)
    if (t === 1 && !hop.landed) {
      hop.landed = true
      squashSpeed += 6
      effects.dust(seat, palette.belly, base)
    }
    return { sway: 0, up: Math.sin(Math.PI * t) * 38 * base }
  }

  /** Up on all fours for a wander along the composer. */
  function stroll(age, dt) {
    if (!walk && mind.gesture === 'stroll' && age < 0.3) {
      const [low, high] = seats()
      const way = seat.x > (low + high) / 2 ? -1 : 1
      walk = { to: clamp(seat.x + way * (70 + random() * 90) * base, low, high), way, pace: 0 }
      body.face = way
    }
    const left = walk ? (walk.to - seat.x) * walk.way : 0
    const walking = walk && left > 1
    body.stand = lerp(body.stand, walking || (walk && walk.pace > 4) ? 1 : 0, approach(6, dt))
    if (!walk) return
    walk.pace = lerp(walk.pace, walking && body.stand > 0.6 ? Math.min(52 * base, left * 4) : 0, approach(7, dt))
    seat.x += walk.way * walk.pace * dt
    // One stride carries it exactly as far as its feet slide back.
    body.gait += walk.pace * dt / (34 * base)
  }

  function express(lookAt, dt) {
    const settled = body.settle > 0.5
    const gesture = settled ? mind.gesture : null
    const asleep = mind.action === 'nap'
    const age = mind.gestureAge
    const { feeling } = mind
    const speed = Math.hypot(body.vx, body.vy)
    const pouncing = gesture === 'pounce' && age < 0.85
    body.doze = clamp(body.doze + dt * (asleep && body.settle === 1 ? 0.9 : -2.4), 0, 1)

    let target = lookAt
    if (pointer && performance.now() - pointer.at < 2500 && mind.idle > 0.7 && distanceTo(pointer) < 210 * base) target = pointer
    if (settled && !target) {
      if (gesture === 'look') target = { x: body.x + Math.sin(age * 3.4) * 160, y: body.y - 40 }
      else if (gesture === 'stroll' && walk) target = { x: body.x + walk.way * 90, y: body.y + Math.sin(age * 2.2) * 40 }
      else if (hop) target = { x: hop.to + body.face * 40, y: seat.y }
      else target = mind.idle < 2 || gesture === 'peek' || gesture === 'bat' ? point() : { x: body.x + body.face * 120, y: body.y - 12 }
    }
    if (settled && !asleep && !hop && gesture !== 'stroll' && target && Math.abs(target.x - seat.x) > 38 * base && mind.actionAge > 0.6) body.face = Math.sign(target.x - seat.x)

    const forward = body.face > 0 ? 0 : Math.PI
    const from = body.joints[0]
    const lean = (reach, origin) => {
      const toward = target ? Math.atan2(target.y - origin.y, target.x - origin.x) : forward
      return forward + clamp(wrapAngle(toward - forward), -reach, reach)
    }
    let wanted = body.heading
    if (!settled && body.hover > 0.5) wanted = lean(0.8, body)
    else if (settled) {
      wanted = lean(gesture === 'peek' ? 0.95 : 0.6, from) + mind.nod * 0.16 * body.face
      if (gesture === 'bow') wanted = forward - body.face * (0.35 + Math.sin(age * 9) * 0.12)
      if (gesture === 'wave') wanted = forward - body.face * (0.32 + Math.sin(age * 6.5) * 0.08)
      if (gesture === 'stroll') wanted += Math.sin(body.gait * Math.PI * 4) * 0.07
      if (gesture === 'yawn') wanted -= body.face * 0.45 * Math.sin(Math.PI * clamp(age / 1.7, 0, 1))
      if (gesture === 'sneeze') wanted += body.face * (age < 0.5 ? -age : 0.45)
      if (gesture === 'hiccup') wanted -= body.face * 0.5 * Math.max(0, Math.cos((age % 0.6) * 9)) * (age % 0.6 < 0.18 ? 1 : 0)
      if (gesture === 'shake') wanted += Math.sin(age * 42) * 0.3 * (1 - age / 0.8)
      // Nose to the sky.
      if (body.doze > 0) wanted = lerp(wanted, forward - body.face * 0.95, ease(body.doze))
    }
    const blasting = mind.fire > 0
    if (blasting && settled) wanted = forward - body.face * (mind.fire > FLAMES_FROM ? 0.7 : -0.2 + Math.sin(mind.fire * 7) * 0.1)
    headAngle += wrapAngle(wanted - headAngle) * approach(settled || body.hover > 0.5 ? 9 : 16, dt)
    turnHead({ wanted, forward, gesture, age, settled, asleep, blasting }, dt)

    const ease1 = (key, value, rate) => { face[key] = lerp(face[key], value, approach(rate, dt)) }
    const angle = target ? wrapAngle(Math.atan2(target.y - from.y, target.x - from.x) - loose.spin.at) : 0
    const looks = 1 - meeting
    face.gaze.x = lerp(face.gaze.x, (target ? Math.cos(angle) : 0.5 * body.face) * looks, approach(16, dt))
    face.gaze.y = lerp(face.gaze.y, (target ? Math.sin(angle) : 0) * looks, approach(16, dt))
    if ((blinkIn -= dt) < 0) blinkIn = random() < 0.2 ? 0.22 : 1.6 + random() * 3.4
    // It blinks through every turn of the head, as people do.
    const turningHead = clamp(Math.abs(loose.yaw.speed) / 3.5 - 1.4, 0, 1)
    face.blink = asleep && body.doze > 0.05 ? 1 : Math.max(turningHead, 1 - Math.abs(blinkIn - 0.07) / 0.07, 0)
    const yawn = gesture === 'yawn' ? Math.sin(Math.PI * clamp(age / 1.7, 0, 1)) : 0
    const chasing = action === 'hunt' && firefly && firefly.age > 0.7
    const afterShot = blasting && mind.fire < FLAMES_FROM
    ease1('open', afterShot ? 1 : blasting ? 0.1 : gesture === 'hiccup' && age % 0.6 < 0.2 ? 0.7 : asleep ? 0.12 + body.breath * 0.1 : yawn || (gesture === 'sneeze' && age > 0.5 && age < 0.7 ? 0.7 : chasing && distanceTo(firefly) < 70 * base ? 0.8 : feeling === 'laugh' ? 0.75 + Math.sin(body.time * 17) * 0.25 : feeling === 'wow' ? 0.7 : feeling === 'love' || gesture === 'wave' || gesture === 'dance' || gesture === 'greet' || action === 'loop' ? 0.55 : 0), 18)
    ease1('wide', action === 'startle' || feeling === 'wow' || (firefly && firefly.age < 0.7) ? 1 : 0, 12)
    ease1('tilt', mind.curiosity > 0.2 || (firefly && firefly.age < 0.7) ? -0.4 : 0, 7)
    ease1('stretch', gesture === 'stretch' ? Math.sin(Math.PI * clamp(age / 1.5, 0, 1)) : hop && age > 0.8 && !hop.landed ? 0.9 : 0, 12)
    ease1('paw', gesture === 'bat' ? Math.max(0, Math.sin(age * 11)) : gesture === 'wave' ? 1.9 + Math.sin(age * 13) * 0.5 : gesture === 'dance' ? 0.75 + Math.sin(age * 9) * 0.7 : 0, 16)
    body.bow = lerp(body.bow, gesture === 'bow' && age < 2 ? 1 : 0, approach(8, dt))
    body.wag = lerp(body.wag, gesture === 'bow' ? 1 : gesture === 'wave' || gesture === 'dance' || (feeling && feeling !== 'sad') || mind.affection > 0.1 ? 0.7 : mind.idle < 0.8 ? 0.35 : 0, approach(5, dt))
    ease1('sleepy', yawn > 0 || (settled && mind.idle > 7) ? 0.45 : 0, 3)
    ease1('hunting', chasing || pouncing || blasting ? 1 : 0, 9)
    ease1('pupil', chasing || pouncing || blasting ? 0.5 : action === 'startle' ? 0.45 : mind.affection > 0.1 || mind.curiosity > 0.1 || (firefly && firefly.age < 0.7) ? 1 : 0.86, 8)
    ease1('smile', asleep ? 0.45 : feeling === 'sad' ? -0.9 : action === 'startle' ? -0.4 : gesture || feeling || meeting > 0.5 ? 1 : 0.75, 9)
    ease1('sad', feeling === 'sad' ? 1 : 0, 7)
    ease1('oh', action === 'startle' || feeling === 'wow' || yawn > 0 || gesture === 'hiccup' ? 1 : 0, 14)
    face.laughing = feeling === 'laugh'
    face.loving = feeling === 'love'
    ease1('blush', face.loving ? 1 : 0, 5)
    ease1('puffed', blasting && !afterShot ? 1 : 0, afterShot ? 14 : 6)
    ease1('charge', blasting ? 1 : 0, blasting ? 7 : 2)
    face.swallow = blasting && !afterShot ? clamp((FIRE_SECONDS - mind.fire) / (FIRE_SECONDS - FLAMES_FROM), 0, 1) : 0
    face.squint = mind.affection > 0.25 || gesture === 'wave' || gesture === 'dance' || (gesture === 'bow' && age > 0.9 && age < 1.8) ? 1 : 0

    const mood = action === 'startle' || speed > 260 ? -1 : asleep ? -0.35 : feeling === 'sad' ? -1.2 : feeling ? 1 : face.sleepy > 0.3 ? -0.55
      : chasing || pouncing ? 0.35 : mind.curiosity > 0.1 || mind.idle < 0.6 || gesture === 'wave' || gesture === 'bow' || gesture === 'dance' || gesture === 'greet' ? 0.9 : 0.45
    followThrough(loose, {
      ...headTo,
      squish: squash * 0.8 + mind.nod * 0.1 + (feeling === 'laugh' ? Math.sin(body.time * 17) * 0.07 : 0) - face.open * 0.05 + face.blink * 0.04,
      frill: mood + mind.nod * 0.35 - clamp(speed / 420, 0, 0.6) + (gesture === 'shake' ? Math.sin(age * 42) * 0.8 : 0),
      body, scale,
      fins: settled ? 0.25 : clamp(0.95 - speed / 420, 0.2, 1),
    }, dt)

    if (feeling !== felt) {
      felt = feeling
      if (feeling) squashSpeed += feeling === 'sad' ? 2.5 : -5
      if (feeling === 'wow') effects.burst(crownOf(body, loose, scale), { count: 9, speed: 130 * base, color: palette.glow, size: 1.8 * base })
    }
    perform({ gesture, age, asleep, feeling }, dt)
    return face
  }

  /** Where the head should point; the springs in dragonHead carry it there. */
  let headTo = { yaw: 0, pitch: 0, spin: 0 }
  function turnHead({ wanted, forward, gesture, age, settled, asleep, blasting }, dt) {
    // Now and then it glances up at whoever is typing.
    if ((glanceIn -= dt) < 0) glanceIn = 3.5 + random() * 5
    const calm = settled || body.hover > 0.5 || action === 'watch' || action === 'wander' || action === 'orbit'
    const meets = gesture === 'wave' || gesture === 'dance' || gesture === 'greet' || (mind.feeling && calm) || (calm && !blasting && !asleep && !firefly && glanceIn < 1.3)
    meeting = lerp(meeting, meets && !blasting ? 1 : 0, approach(14, dt))
    // Down the page is down for the nose, whichever way it faces.
    const bow = wrapAngle(wanted - forward)
    const sideways = body.turn * SIDEWAYS * (blasting ? 1.35 : 1)
    let yaw = lerp(sideways, body.face * 0.12, meeting)
    let spin = bow * lerp(settled || body.hover > 0.5 ? 0.55 : 0.8, 0.12, meeting)
    let pitch = clamp(-bow * body.face, -0.7, 0.7) * 0.5 * (1 - meeting)
    if (blasting) { spin = bow; pitch = 0 }
    if (gesture === 'look') yaw = Math.sin(age * 3.4) * 0.8
    if (gesture === 'shake') yaw += Math.sin(age * 30) * 0.6 * (1 - age / 0.8)
    if (gesture === 'dance') { yaw = Math.sin(age * 4.5) * 0.45; spin = Math.sin(age * 9) * 0.24 }
    if (gesture === 'greet' || gesture === 'wave') spin += Math.sin(age * 6.5) * 0.13
    if (mind.feeling === 'laugh') pitch += 0.25 + Math.sin(body.time * 17) * 0.1
    if (mind.feeling === 'sad') pitch -= 0.4
    const dozing = ease(body.doze)
    if (dozing > 0) {
      // Rolled right over on its crown, chin to the sky.
      yaw = lerp(body.face, -body.face, dozing) * SIDEWAYS
      spin = lerp(spin, body.face * 2.1, dozing)
      pitch = 0
    }
    headTo = { yaw, pitch, spin }
  }

  function perform({ gesture, age, asleep, feeling }, dt) {
    const crown = crownOf(body, loose, scale)
    const mouth = mouthOf(body, loose, scale)
    if (mind.fire > FLAMES_FROM) {
      // Drawing breath: sparks are sucked in.
      if (random() < 0.6) {
        const angle = random() * 6.3
        effects.slip([mouth.x + Math.cos(angle) * 20 * scale, mouth.y + Math.sin(angle) * 20 * scale], palette.glow, base * 1.5)
      }
    } else if (mind.fire > 0.15) {
      if (!burning) {
        effects.ring(mouth, palette.ember, 24 * base)
        for (let count = 0; count < 4; count += 1) effects.ember(mouth, headAngle, 260 * base, base)
      }
      burning = true
      if (body.settle > 0.5 && !edge && mind.fire < FLAMES_FROM - 0.3) edge = { x: mouth.x + body.face * 50 * base, way: body.face, age: 0 }
      for (let count = 110 * dt; count > random(); count -= 1) effects.flame(mouth, headAngle, { x: body.vx, y: body.vy }, scale)
      body.vx -= Math.cos(headAngle) * 90 * dt
      body.vy -= Math.sin(headAngle) * 90 * dt
    } else if (burning) {
      burning = false
      effects.ring(mouth, palette.belly, 15 * base)
      effects.puff(mouth, headAngle, palette.belly, base)
    }
    // In a hard dive it wraps itself in fire.
    if (action === 'swoop' && Math.hypot(body.vx, body.vy) > 330 * base) {
      for (let count = 70 * dt; count > random(); count -= 1) {
        const joint = body.joints[Math.floor(random() * 14)]
        effects.lick({ x: joint.x + (random() - 0.5) * 12 * base, y: joint.y + (random() - 0.5) * 12 * base }, base, { x: body.vx * 0.25, y: body.vy * 0.25 })
      }
    }
    const hiccup = gesture === 'hiccup' ? Math.floor(age / 0.6) + 1 : 0
    if (hiccup > hiccups) {
      squashSpeed -= 3.5
      for (let count = 0; count < 5; count += 1) effects.flame(mouth, headAngle, { x: 0, y: 0 }, scale * 0.5)
    }
    hiccups = hiccup
    if (mind.curiosity > 0.9 && !wondering) effects.mark({ x: crown.x, y: crown.y - 14 * scale }, '?', palette.rim, base)
    wondering = mind.curiosity > 0.5
    if (gesture !== 'sneeze') sneezed = false
    else if (age > 0.5 && !sneezed) { sneezed = true; squashSpeed += 2; effects.puff(mouth, headAngle, palette.belly, base) }
    if ((mind.affection > 0.55 && random() < 0.15) || (feeling === 'love' && random() < dt * 5)) effects.heart(crown, palette.heart, base)
    if (asleep && body.doze === 1 && (nextSnore -= 1 / 24) < 0) {
      nextSnore = 1.9
      effects.snore({ x: noseOf(body, loose, scale).x + 12 * base, y: noseOf(body, loose, scale).y - 16 * base }, palette.line, base)
    }
  }

  /** Its snore bubble and its dream; waking pops both. */
  function paintSleep(dt) {
    const asleep = action === 'nap' && body.doze === 1
    const size = asleep ? (2 + (1 + body.breath) * 4.2) * base : 0
    const nose = noseOf(body, loose, scale)
    if (!asleep && bubble > 0) effects.burst(nose, { count: 8, speed: 70 * base, color: palette.rim, size: 1.2 * base, life: 0.35 })
    bubble = size
    effects.snoreBubble(nose, size, palette)
    dream = clamp(dream + dt * (asleep && mind.actionAge > 5 ? 1.2 : -5), 0, 1)
    const above = { x: clamp(seat.x - body.face * 26 * base, 40 * base, scene.width - 40 * base), y: seat.y - 78 * base }
    effects.dream(above, ease(dream), body.time, { palette, scale: base })
  }

  function step(dt) {
    if (!scene) return
    if (wordsStale) { words = caret(); wordsStale = false }
    mind.update(dt)
    if (mind.action !== action) begin(mind.action)
    ctx.clearRect(0, 0, scene.width, scene.height)
    if (action === 'inside') { effects.clear(); firefly = null; blaze = null; edge = null; portal = 0; swayLogo(dt); return }

    // Whatever it is doing, it finishes coming out of the logo.
    const emerging = body.length > 0 || (action === 'emerge' && mind.actionAge >= PEEK_SECONDS)
    // Crouch, then spring.
    let lookAt = null
    if (crouch > 0) {
      crouch -= dt
      squash = lerp(squash, 0.3, approach(24, dt))
      if (crouch <= 0) {
        body.takeOff()
        squashSpeed = -5
        effects.dust(seat, palette.belly, base)
      }
    } else lookAt = fly(dt)
    if (emerging && action !== 'home') body.length = Math.min(1, body.length + dt * 1.9)

    const through = action === 'thread' && scene.home
    threading = Math.max(0, threading - dt)
    body.tuck = lerp(body.tuck, through && distanceTo(scene.home) < 78 * base ? 1 : 0, approach(12, dt))
    const roams = action === 'wander' || action === 'orbit' || action === 'swoop'
    // Far away behind the logo, close in front of it.
    depth = lerp(depth, through ? 0.8 - clamp((body.x - scene.home.x) / plan.width, -1, 1) * 0.12 : body.settle > 0 || !roams ? 1 : 1 + Math.sin(body.time * 0.9) * 0.16, approach(2.5, dt))
    scale = base * depth
    // Loose enough to wobble once or twice before it settles.
    squashSpeed += (-squash * 300 - squashSpeed * 11) * dt
    squash = clamp(squash + squashSpeed * dt, -0.28, 0.38)

    let leap = { sway: 0, up: 0 }
    if (action === 'perch' || action === 'nap') {
      if (mind.gesture === 'pounce' && body.settle === 1) leap = pounce(mind.gestureAge)
      else hop = null
      if (mind.gesture !== 'stroll') walk = null
      stroll(mind.gestureAge, dt)
      seat.x = clamp(seat.x, ...seats())
      seat.y = lerp(seat.y, scene.floor, body.settle > 0 ? approach(18, dt) : 1)
    }
    if (body.settle < 0.5) body.aim(lookAt, dt, { acrobatic: ACROBATIC.has(action) })
    if (mind.gesture === 'dance' && body.settle === 1) {
      const beat = mind.gestureAge * 9
      leap = { sway: Math.sin(beat / 2) * 5, up: Math.abs(Math.sin(beat / 2)) * 7 * base }
      squash = lerp(squash, 0.1 * Math.cos(beat), approach(20, dt))
    } else if (mind.feeling === 'laugh' && body.settle === 1) leap = { sway: 0, up: Math.abs(Math.sin(body.time * 8.5)) * 4 * base }
    const at = { x: seat.x + leap.sway * base, y: seat.y - leap.up }
    body.move(at, dt, { scale })
    if (body.settle > 0) { body.x = body.joints[0].x; body.y = body.joints[0].y }
    moveFirefly(dt)
    const expression = express(lookAt, dt)

    const opening = (action === 'emerge' && body.length < 0.9) || (action === 'home' && distanceTo(doorway()) < 90 * base)
    portal = clamp(portal + dt * (opening ? 3.4 : -2.6), 0, 1)
    const peek = mind.actionAge
    drawPortal(ctx, doorway(), {
      scale: base, palette, open: portal, time: body.time,
      eyes: action === 'emerge' && body.length === 0 ? ease(clamp((peek - 0.2) * 6, 0, 1)) : 0,
      blink: clamp(1 - Math.abs(peek - 0.62) / 0.07, 0, 1),
    })
    tendFires(dt)
    swayLogo(dt)
    if (scene.home && effects.paintLogoFire(dt, scene.home, blaze?.strength ?? 0, palette)) maskBehindLogo(ctx, scene.home, logo.pose, { whole: true })
    effects.paint(dt, { palette, scale: base })
    if (body.length > 0) paintBody(at, expression)
    if (threading > 0 && scene.home) maskBehindLogo(ctx, scene.home, logo.pose)
    paintSleep(dt)
    if (firefly) effects.firefly(firefly, { palette, scale: base })

    if (action === 'leave' && (body.joints.at(-1).y < -60 || mind.actionAge > 1.6)) {
      stop()
      ctx.clearRect(0, 0, scene.width, scene.height)
      onGone?.()
    }
  }

  function paintBody(at, expression) {
    if (mind.fire > 0) effects.light(mouthOf(body, loose, scale), 105 * scale * expression.charge, palette)
    ctx.save()
    const speed = Math.hypot(body.vx, body.vy)
    if (body.settle === 0 && speed > 280) {
      // Cartoon speed: long and thin along the way it goes.
      const rush = clamp((speed - 280) / 500, 0, 1) * 0.2
      const way = Math.atan2(body.vy, body.vx)
      ctx.translate(body.x, body.y)
      ctx.rotate(way)
      ctx.scale(1 + rush, 1 - rush * 0.7)
      ctx.rotate(-way)
      ctx.translate(-body.x, -body.y)
    }
    if (Math.abs(squash) > 0.002) {
      const x = body.settle > 0 ? at.x : body.x
      const y = body.settle > 0 ? at.y : body.y
      ctx.translate(x, y)
      ctx.scale(1 + squash * 0.55, 1 - squash)
      ctx.translate(-x, -y)
    }
    drawDragon(ctx, body, { scale, floor: at.y, palette, expression, loose })
    ctx.restore()
    if (mind.fire > 0) {
      const mouth = mouthOf(body, loose, scale)
      effects.glow(mouth, 13 * scale * expression.charge, palette)
    }
  }

  function tick(now) {
    frame = 0
    // Asleep it needs few frames; tucked in the logo or long asleep, none.
    const resting = mind.action === 'nap' && body.doze === 1
    const elapsed = (now - previous) / 1000
    if (resting && elapsed < 1 / 24) { schedule(); return }
    previous = now
    strain = resting ? 0 : lerp(strain, Math.min(elapsed, 0.1), 0.04)
    if (strain > 1 / 40 && detail > 0.6) { detail -= 0.2; strain = 0; resize() }
    step(clamp(elapsed, 0.001, 1 / 24))
    if ((action === 'inside' && !logo.spin && !logo.puff) || (resting && mind.actionAge > 45)) return
    schedule()
  }
  function schedule() {
    if (!frame && !paused && !still) frame = requestAnimationFrame(tick)
  }
  function wake() {
    if (frame || paused || still) return
    previous = performance.now()
    schedule()
  }
  function stop() {
    paused = true
    cancelAnimationFrame(frame)
    frame = 0
  }

  /** Reduced motion: it simply sits on the composer, looking at the words. */
  function sitStill() {
    if (!scene) return
    ctx.clearRect(0, 0, scene.width, scene.height)
    if (!mind.hasText) return
    seat = { x: seats()[1], y: scene.floor }
    Object.assign(body, { face: -1, turn: -1, length: 1, settle: 1, x: seat.x, y: seat.y })
    body.move(seat, 0, { scale: base, breathe: 0 })
    loose.yaw.at = -SIDEWAYS * 0.8
    drawDragon(ctx, body, { scale: base, floor: seat.y, palette, loose, expression: { ...face, gaze: { x: -0.7, y: 0.5 } } })
  }

  resize()
  return {
    mind,
    body,
    noticeText(before, after) {
      mind.noticeText(before, after)
      if (body.length === 1 && loose.pulses.length < 5) loose.pulses.push(0)
      wordsStale = true
      palette = colors()
      if (still) sitStill()
      else wake()
    },
    resize() {
      resize()
      if (still) sitStill()
      else wake()
    },
    pointAt(x, y) {
      pointer = { x, y, at: performance.now() }
    },
    /** A tap on the dragon itself. */
    touch(x, y) {
      if (body.length < 0.5 || !body.joints.some(joint => Math.hypot(joint.x - x, joint.y - y) < 26 * base)) return
      mind.pet()
      wake()
    },
    leave() {
      if (still || body.length === 0) { stop(); onGone?.(); return }
      mind.leave()
      wake()
    },
    setPaused(next) {
      if (next) stop()
      else { paused = false; wake() }
    },
    stop,
    step,
  }
}
