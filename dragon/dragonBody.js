/** The composer dragon's body: a spine that follows its head through the air, and the poses it settles into. No drawing. */

export const JOINTS = 24
export const SPACING = 5.7
export const SHOULDER = 6
export const HIP = 11
export const HEAD = 1.08 // how large its head is drawn

export const lerp = (from, to, amount) => from + (to - from) * amount
export const clamp = (value, low, high) => Math.min(high, Math.max(low, value))
export const ease = value => value * value * (3 - 2 * value)
/** Frame-rate independent approach: how far to move this frame. */
export const approach = (rate, dt) => 1 - Math.exp(-rate * dt)
export const wrapAngle = angle => Math.atan2(Math.sin(angle), Math.cos(angle))

/** Resting shapes, x ahead of the seat and y above it. */
const SIT = resample([[14, 45], [9, 44], [4, 38], [4, 29], [2, 19], [-7, 12], [-18, 9.5], [-31, 6], [-45, 4], [-60, 5], [-73, 12], [-79, 23]])
/** Flat on its back, the way a certain beagle sleeps on his roof. */
const SNOOZE = resample([[32, 28], [25, 23], [14, 18], [2, 16], [-10, 14.5], [-22, 12], [-36, 8], [-50, 5], [-64, 6], [-76, 12], [-81, 20]])

/** On all fours, for a walk. */
const STAND = resample([[24, 42], [18, 40], [11, 34], [5, 27], [-6, 24], [-20, 23.5], [-32, 23], [-45, 22], [-58, 27], [-69, 37], [-74, 49]])
/** Chest down and tail up: come and play. */
const BOW = resample([[27, 22], [20, 20], [12, 16], [4, 14], [-8, 17], [-20, 24], [-32, 28], [-43, 33], [-51, 43], [-54, 55], [-50, 66]])

function resample(points) {
  const dense = []
  for (let index = 0; index < points.length - 1; index += 1) {
    const [p0, p1, p2, p3] = [points[Math.max(0, index - 1)], points[index], points[index + 1], points[Math.min(points.length - 1, index + 2)]]
    for (let step = 0; step < 12; step += 1) {
      const t = step / 12
      dense.push([0, 1].map(axis => 0.5 * (2 * p1[axis] + (p2[axis] - p0[axis]) * t
        + (2 * p0[axis] - 5 * p1[axis] + 4 * p2[axis] - p3[axis]) * t * t
        + (3 * p1[axis] - p0[axis] - 3 * p2[axis] + p3[axis]) * t * t * t)))
    }
  }
  dense.push(points.at(-1))
  const along = [0]
  for (let index = 1; index < dense.length; index += 1) {
    along.push(along[index - 1] + Math.hypot(dense[index][0] - dense[index - 1][0], dense[index][1] - dense[index - 1][1]))
  }
  return Array.from({ length: JOINTS }, (_, joint) => {
    const wanted = (joint / (JOINTS - 1)) * along.at(-1)
    const after = Math.max(1, along.findIndex(distance => distance >= wanted))
    const part = (wanted - along[after - 1]) / (along[after] - along[after - 1] || 1)
    return [lerp(dense[after - 1][0], dense[after][0], part), lerp(dense[after - 1][1], dense[after][1], part)]
  })
}

export function createDragonBody() {
  const body = {
    x: 0, y: 0, vx: 0, vy: 0,
    heading: -Math.PI / 2,
    face: 1, // the way it means to face
    turn: 1, // eases towards face, so turning round is a roll
    roll: 1, // turn with any barrel roll on top
    hover: 0, // 1 treading air
    length: 0, // 0 folded into the logo, 1 fully out
    settle: 0, // 0 flying, 1 sitting
    doze: 0, // 0 sitting up, 1 asleep on its back
    tuck: 0, // wings pulled in to fit through the ring
    breath: 0,
    stand: 0, // 0 sitting, 1 up on all fours
    bow: 0, // 1 down in a play bow
    gait: 0, // strides walked
    wag: 0, // how happily the tail goes
    spin: 0, // a barrel roll in progress, radians left
    flap: 0,
    lift: 0, // how hard the wings work
    time: 0,
    chain: Array.from({ length: JOINTS }, () => ({ x: 0, y: 0 })),
    joints: Array.from({ length: JOINTS }, () => ({ x: 0, y: 0 })),
    rest: Array.from({ length: JOINTS }, () => ({ x: 0, y: 0 })), // where it would sit if it were stiff
  }
  let turning = 0
  let wagged = 0
  const soft = Array.from({ length: JOINTS }, () => ({ x: 0, y: 0, vx: 0, vy: 0 }))

  body.placeInside = (x, y) => {
    Object.assign(body, { x, y, vx: 0, vy: 0, hover: 0, spin: 0, length: 0, settle: 0, doze: 0, tuck: 0, stand: 0, bow: 0 })
    for (const joint of body.chain) Object.assign(joint, { x, y })
    for (const joint of body.joints) Object.assign(joint, { x, y })
  }

  body.steer = (target, dt, { speed, grip = 5, arrive = true }) => {
    const dx = target.x - body.x
    const dy = target.y - body.y
    const distance = Math.hypot(dx, dy) || 1
    const wanted = arrive ? Math.min(speed, distance * 3.2) : speed
    const pull = approach(grip, dt)
    body.vx = lerp(body.vx, (dx / distance) * wanted, pull)
    body.vy = lerp(body.vy, (dy / distance) * wanted, pull)
    body.x += body.vx * dt
    body.y += body.vy * dt
  }

  /** The flight direction, no steeper than `limit`: dives stay a glide instead of a plummet. */
  const pitch = limit => {
    if (limit === Math.PI) return Math.atan2(body.vy, body.vx)
    const slope = clamp(Math.atan2(body.vy, Math.abs(body.vx)), -limit, limit)
    return body.face > 0 ? slope : Math.PI - slope
  }

  /** Flying it leads with its nose; hovering it rears up so the tail hangs, and only the head follows `target`. */
  body.aim = (target, dt, { acrobatic = false } = {}) => {
    const speed = Math.hypot(body.vx, body.vy)
    body.hover = lerp(body.hover, speed < 45 ? 1 : 0, approach(6, dt))
    const facing = body.hover > 0.5 ? (target ? target.x - body.x : 0) : body.vx
    // Hold through a loop's upside-down half instead of flipping on it.
    turning = Math.sign(facing) !== body.face && Math.abs(facing) > (body.hover > 0.5 ? 20 : speed * 0.35) ? turning + dt : 0
    if (turning > 0.16) { body.face = Math.sign(facing); turning = 0 }
    const wanted = body.hover > 0.5 ? (body.face > 0 ? -0.75 : -Math.PI + 0.75) : pitch(acrobatic ? Math.PI : 0.8)
    body.heading += wrapAngle(wanted - body.heading) * approach(body.hover > 0.5 ? 6 : 11, dt)
  }

  /** `seat` is where the hips rest when settled. */
  body.move = (seat, dt, { scale, breathe = 1 }) => {
    body.time += dt
    const gap = SPACING * scale * body.length
    const speed = Math.hypot(body.vx, body.vy)
    const hang = 1 - clamp(speed / 110, 0, 1)
    body.spin = Math.max(0, body.spin - dt * 9)
    body.turn = lerp(body.turn, body.doze > 0.12 ? -body.face : body.face, approach(body.settle > 0.5 ? 7 : 9, dt))
    body.roll = body.turn * Math.cos(body.spin)
    const climbing = clamp(-body.vy / 120, -0.6, 1)
    body.lift = lerp(body.lift, body.settle > 0.5 ? 0 : clamp(0.55 + hang * 0.45 + climbing * 0.5, 0.18, 1), approach(5, dt))
    body.flap += dt * (5 + body.lift * 8.5)

    const { chain, joints } = body
    chain[0].x = body.x
    chain[0].y = body.y
    let direction = body.heading + Math.PI
    for (let index = 1; index < JOINTS; index += 1) {
      const ahead = chain[index - 1]
      const joint = chain[index]
      // Treading air, the tail hangs below and behind.
      joint.y += hang * 55 * dt * body.length
      joint.x -= hang * 22 * body.face * dt * body.length
      const distance = Math.hypot(joint.x - ahead.x, joint.y - ahead.y)
      if (distance <= gap && body.length > 0.98 && distance > gap * 0.5) {
        direction = Math.atan2(joint.y - ahead.y, joint.x - ahead.x)
        continue
      }
      if (distance <= gap) continue // still inside the logo until the neck pulls it out
      const bend = index < 3 ? 0.75 : 0.42
      const raw = Math.atan2(joint.y - ahead.y, joint.x - ahead.x)
      direction += clamp(wrapAngle(raw - direction), -bend, bend)
      joint.x = ahead.x + Math.cos(direction) * gap
      joint.y = ahead.y + Math.sin(direction) * gap
    }

    const settled = ease(body.settle)
    const dozing = ease(body.doze)
    const breath = Math.sin(body.time * lerp(2.4, 1.5, dozing)) * breathe
    body.breath = breath
    wagged += dt * (1.9 + body.wag * 12)
    const swim = clamp(speed / 160, 0.2, 1) * (1 - settled) * body.length
    for (let index = 0; index < JOINTS; index += 1) {
      const along = index / (JOINTS - 1)
      const next = chain[Math.min(JOINTS - 1, index + 1)]
      const last = chain[Math.max(0, index - 1)]
      const angle = Math.atan2(last.y - next.y, last.x - next.x)
      const wave = Math.sin(body.time * 7.5 - index * 0.5) * (1.2 + along * 5) * swim * Math.min(1, index / 4) * scale
      const airX = chain[index].x - Math.sin(angle) * wave
      const airY = chain[index].y + Math.cos(angle) * wave

      const chest = Math.max(0, 1 - index / 9)
      const tail = Math.max(0, (index - 14) / 9)
      const sway = Math.sin(wagged - index * 0.35) * tail * (4 + body.wag * 5) * (1 - dozing)
      const pose = axis => lerp(lerp(SIT[index][axis], STAND[index][axis], body.stand), BOW[index][axis], body.bow)
      // Even sitting it is never quite still: weight shifts, and steps roll through the back.
      const idle = Math.sin(body.time * 1.25 - index * 0.12) * chest * 2.6 * (1 - body.stand)
      const roll = Math.sin(body.gait * Math.PI * 4 - index * 0.45) * 2 * body.stand
      const sitX = pose(0) + idle + sway * (0.25 + body.bow * 0.9)
      const sitY = pose(1) + breath * chest * 1.1 + roll + Math.max(-body.bow - body.stand, sway) * 1.2
      const dozeX = SNOOZE[index][0]
      const dozeY = SNOOZE[index][1] + breath * chest * 0.8
      const restX = seat.x + body.face * lerp(sitX, dozeX, dozing) * scale
      const restY = seat.y - lerp(sitY, dozeY, dozing) * scale
      const wantX = lerp(airX, restX, settled)
      const wantY = lerp(airY, restY, settled)
      body.rest[index].x = wantX
      body.rest[index].y = wantY
      // Flesh, not a statue: every joint is on its own spring, looser towards the tail, so a move runs down the body.
      const flesh = soft[index]
      if (settled === 0 || dt === 0) Object.assign(flesh, { x: wantX, y: wantY, vx: 0, vy: 0 })
      else {
        const firm = lerp(420, 70, along)
        const damping = 2 * Math.sqrt(firm) * 0.42
        flesh.vx += ((wantX - flesh.x) * firm - flesh.vx * damping) * dt
        flesh.vy += ((wantY - flesh.y) * firm - flesh.vy * damping) * dt
        flesh.x += flesh.vx * dt
        flesh.y += flesh.vy * dt
      }
      joints[index].x = lerp(wantX, flesh.x, settled)
      joints[index].y = lerp(wantY, flesh.y, settled)
    }
  }

  /** Continue flying from the shape it was sitting in. */
  body.takeOff = () => {
    body.settle = 0
    body.doze = 0
    body.stand = 0
    body.bow = 0
    body.hover = 0
    body.joints.forEach((joint, index) => Object.assign(body.chain[index], joint))
    body.x = body.joints[0].x
    body.y = body.joints[0].y
    body.heading = -Math.PI / 2 + body.face * 0.7
    body.vx = body.face * 40
    body.vy = -150
  }
  return body
}
