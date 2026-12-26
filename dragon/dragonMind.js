/** The composer dragon's mind: moods fed by typing, and what it decides to do next. No drawing and no DOM. */

/** Deterministic 0..1 generator, so one chat's dragon keeps one temperament. */
export function seededRandom(seed) {
  let state = 2166136261
  for (const char of String(seed)) state = Math.imul(state ^ char.charCodeAt(0), 16777619)
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}

const clamp01 = value => Math.min(1, Math.max(0, value))

/** Seconds each action lasts, as [shortest, longest]. Others end themselves. */
const DURATION = {
  watch: [2.6, 5.5],
  wander: [3, 6],
  infinity: [6.5, 6.5],
  orbit: [3.5, 5],
  chase: [1.6, 2.6],
  hunt: [9, 9],
  swoop: [5, 5],
  thread: [15, 15],
  ignite: [9, 9],
  breathe: [3.4, 3.4],
  perch: [5, 10],
  startle: [0.9, 0.9],
  loop: [1, 1],
}
const GESTURES = ['look', 'yawn', 'stretch', 'sneeze', 'peek', 'pounce', 'bat', 'shake', 'hiccup', 'wave', 'stroll', 'stroll', 'bow', 'dance', 'dance', 'greet']
const GESTURE_SECONDS = { look: 1.8, yawn: 1.7, stretch: 1.5, sneeze: 0.9, peek: 2.2, pounce: 1.6, bat: 1.5, shake: 0.8, hiccup: 1.8, wave: 1.7, stroll: 4.2, bow: 2.6, dance: 3.2, greet: 2 }
/** Drawing breath, then the fire. */
export const FIRE_SECONDS = 2
/** What it feels about the words, from how they end. */
const FEELINGS = [
  ['laugh', /(\b(ha){2,}h?|\b(he){2,}|\blo+l|\blmao|[😂🤣😄😆])$/iu],
  ['love', /(\blove|\bthank you|\bthanks|\bcute|\bhug|\bdragon|<3|[❤💜💙💖😍🥰]\uFE0F?)$/iu],
  ['sad', /(\bsad|\bsorry|\bugh|\bsigh|\bcry|:\(|[😢😭😞])$/iu],
  ['wow', /(\bwow|\bomg|\bwhoa|\bamazing|\bmagic|\bcool|[😮🤯✨])$/iu],
]
const FEELING_SECONDS = 2.8
const SETTLE_AFTER = 3.5
// Little stories it completes even when the typing stops.
const FINISHES = new Set(['infinity', 'hunt', 'swoop', 'thread', 'ignite'])
const EMPTY_BEFORE_HOME = 5

export function createDragonMind(seed) {
  const random = seededRandom(seed)
  const between = ([low, high]) => low + random() * (high - low)
  const temperament = {
    playful: 0.35 + random() * 0.65,
    curious: 0.35 + random() * 0.65,
    sleepy: 0.2 + random() * 0.8,
    bold: 0.3 + random() * 0.7,
  }

  const mind = {
    temperament,
    random,
    action: 'inside', // inside the logo, not on screen
    actionAge: 0,
    actionEnds: Infinity,
    energy: 0,
    idle: 0,
    affection: 0,
    curiosity: 0, // a question mark tilts its head
    fire: 0,
    nod: 0,
    feeling: '',
    feelingLeft: 0,
    gesture: null,
    gestureAge: 0,
    hasText: false,
  }
  let emptyFor = 0
  let nextGesture = 2
  let previousFlight = ''
  let follow = '' // the second half of a two-part trick

  function begin(action) {
    if (action !== 'thread') follow = ''
    mind.action = action
    mind.actionAge = 0
    mind.actionEnds = DURATION[action] ? between(DURATION[action]) : Infinity
    if (action === 'breathe') mind.fire = FIRE_SECONDS + 0.6
    mind.gesture = null
    nextGesture = 1.2 + random() * 2.5
    if (action !== 'perch' && action !== 'nap') previousFlight = action
  }

  function chooseNext() {
    if (follow) {
      const next = follow
      follow = ''
      return begin(next)
    }
    if (mind.idle > SETTLE_AFTER) return begin('perch')
    const { playful, curious, sleepy } = temperament
    const weights = {
      watch: 0.5 + curious,
      wander: 0.5 + mind.energy * 0.5,
      infinity: playful * (0.3 + mind.energy * 0.7),
      orbit: 0.45 * playful,
      hunt: 0.35 + 0.8 * playful,
      ignite: 0.35 + 0.6 * temperament.bold,
      thread: 0.6,
      breathe: 0.3 + 0.6 * temperament.bold,
      swoop: temperament.bold * (0.3 + mind.energy * 0.8),
      chase: 0.3 * playful * (0.4 + mind.energy),
      perch: 0.35 + sleepy * 0.4,
    }
    // The same trick twice in a row reads as a loop, not a creature.
    delete weights[previousFlight]
    let pick = random() * Object.values(weights).reduce((sum, weight) => sum + weight, 0)
    for (const [action, weight] of Object.entries(weights)) {
      pick -= weight
      if (pick <= 0) return begin(action)
    }
    return begin('watch')
  }

  /** The draft changed from one text to another. */
  mind.noticeText = (before, after) => {
    const added = after.length - before.length
    mind.hasText = after.trim().length > 0
    mind.idle = 0
    if (mind.action === 'leave') return
    mind.energy = clamp01(mind.energy + 0.07)
    mind.nod = 1
    if (mind.hasText) emptyFor = 0
    if (mind.action === 'inside' || mind.action === 'home') {
      if (mind.hasText) begin('emerge')
      return
    }
    if (mind.action === 'emerge') return
    if (added > 0) {
      const last = after.trimEnd().slice(-1)
      if (last === '!' && !/\s$/.test(after)) mind.fire = FIRE_SECONDS
      if (last === '?') mind.curiosity = 1
      const [feeling] = FEELINGS.find(([, pattern]) => pattern.test(after)) || []
      if (feeling) { mind.feeling = feeling; mind.feelingLeft = FEELING_SECONDS }
    }
    if (added > 0 && /\bfire$/i.test(after) && mind.action !== 'ignite') begin('ignite')
    else if (added < -12 && mind.action !== 'startle') begin('startle')
    else if (added > 60) begin('loop')
    else if (mind.action === 'nap') {
      begin('perch')
      mind.actionEnds = 2 + random() * 2
    }
  }

  mind.pet = () => {
    if (mind.action === 'leave' || mind.action === 'inside') return
    mind.affection = 1
    if (mind.action === 'nap') begin('perch')
    else if (mind.action !== 'perch' && mind.action !== 'emerge') begin('loop')
  }

  mind.leave = () => { if (mind.action !== 'leave') begin('leave') }
  mind.finishEmerging = () => { if (mind.action === 'emerge') begin(random() < 0.6 ? 'ignite' : 'hunt') }
  /** A flight reached its natural end, such as a caught firefly; `next` is what it leads into. */
  mind.finishFlight = (next = '') => {
    if (!FINISHES.has(mind.action)) return
    mind.actionEnds = 0
    follow = next
  }
  mind.finishGoingHome = () => { if (mind.action === 'home') begin('inside') }

  mind.update = dt => {
    mind.actionAge += dt
    mind.idle += dt
    mind.energy = clamp01(mind.energy - dt * 0.16)
    mind.affection = clamp01(mind.affection - dt * 0.4)
    mind.curiosity = clamp01(mind.curiosity - dt * 0.35)
    mind.fire = Math.max(0, mind.fire - dt)
    mind.feelingLeft = Math.max(0, mind.feelingLeft - dt)
    if (mind.feelingLeft === 0) mind.feeling = ''
    mind.nod = Math.max(0, mind.nod - dt * 7)
    const { action } = mind
    if (action === 'inside' || action === 'emerge' || action === 'home' || action === 'leave') return

    emptyFor = mind.hasText ? 0 : emptyFor + dt
    if (emptyFor > EMPTY_BEFORE_HOME) return begin('home')

    if (action === 'nap') return
    if (action === 'perch') {
      if (mind.gesture) {
        mind.gestureAge += dt
        if (mind.gestureAge > GESTURE_SECONDS[mind.gesture]) {
          mind.gesture = null
          nextGesture = 1.4 + random() * 3
        }
      } else if ((nextGesture -= dt) <= 0) {
        mind.gesture = GESTURES[Math.floor(random() * GESTURES.length)]
        mind.gestureAge = 0
      }
      if (mind.idle > 17 - temperament.sleepy * 8) return begin('nap')
      // Settled while nothing is typed; restless again once typing resumes.
      if (mind.idle < 1 && mind.actionAge > mind.actionEnds) chooseNext()
      return
    }
    if (mind.idle > SETTLE_AFTER && !FINISHES.has(action)) return begin('perch')
    if (mind.actionAge > mind.actionEnds) chooseNext()
  }
  return mind
}
