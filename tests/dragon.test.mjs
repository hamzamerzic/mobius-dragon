import assert from 'node:assert/strict'
import test from 'node:test'
import { createDragonMind } from '../dragon/dragonMind.js'
import { dragonPalette } from '../dragon/dragonPalette.js'
import { createDragonStage } from '../dragon/dragonStage.js'

function live(mind, seconds, each) {
  const seen = []
  for (let elapsed = 0; elapsed < seconds; elapsed += 1 / 30) {
    each?.(elapsed)
    mind.update(1 / 30)
    if (seen.at(-1) !== mind.action) seen.push(mind.action)
  }
  return seen
}

function flying(seed = 'chat') {
  const mind = createDragonMind(seed)
  mind.noticeText('', 'h')
  mind.finishEmerging()
  return mind
}

test('the dragon stays inside the logo until something is typed', () => {
  const mind = createDragonMind('chat')
  assert.deepEqual(live(mind, 20), ['inside'])
  mind.noticeText('', 'h')
  assert.equal(mind.action, 'emerge')
})

test('a pause in typing ends in a nap, and typing wakes it', () => {
  const mind = flying()
  assert.equal(live(mind, 40).at(-1), 'nap')
  mind.noticeText('h', 'hi')
  assert.equal(mind.action, 'perch')
})

test('an emptied draft sends the dragon home', () => {
  const mind = flying()
  mind.noticeText('h', '')
  assert.equal(live(mind, 8).at(-1), 'home')
  mind.finishGoingHome()
  assert.equal(mind.action, 'inside')
})

test('a finished story hands over at once instead of waiting out its time', () => {
  const mind = flying()
  mind.action = 'hunt'
  mind.finishFlight()
  mind.update(1 / 30)
  assert.notEqual(mind.action, 'hunt')
})

test('an exclamation mark makes it breathe fire', () => {
  const mind = flying()
  mind.noticeText('h', 'hi!')
  assert.ok(mind.fire > 0)
  live(mind, 4)
  assert.equal(mind.fire, 0)
})

test('writing "fire" sends it to light the logo, and it then flies through the flames', () => {
  const mind = flying()
  mind.noticeText('open fir', 'open fire')
  assert.equal(mind.action, 'ignite')
  mind.finishFlight('thread')
  mind.update(1 / 30)
  assert.equal(mind.action, 'thread')
})

test('one chat keeps one temperament and different chats differ', () => {
  assert.deepEqual(createDragonMind('a').temperament, createDragonMind('a').temperament)
  assert.notDeepEqual(createDragonMind('a').temperament, createDragonMind('b').temperament)
})

test('steady typing brings varied behaviour', () => {
  const mind = flying()
  let text = 'h'
  const seen = new Set(live(mind, 90, () => { mind.noticeText(text, text += 'a') }))
  assert.ok(seen.size >= 5, [...seen].join())
})

test('deleting a lot at once startles it, and nothing calls it back once it has left', () => {
  const mind = flying()
  mind.noticeText('a'.repeat(40), 'a')
  assert.equal(mind.action, 'startle')
  mind.leave()
  mind.noticeText('a', 'ab')
  mind.pet()
  assert.equal(mind.action, 'leave')
})

test('through erratic typing, resizing and petting it stays drawable and near the pane, then leaves once', t => {
  const problems = []
  const context = new Proxy({}, {
    get: (_, name) => (...values) => {
      if (String(name).endsWith('Gradient')) return { addColorStop: (_at, color) => { if (/NaN|undefined/.test(color)) problems.push(color) } }
      if (values.some(value => typeof value === 'number' && !Number.isFinite(value))) problems.push(String(name))
    },
    set: () => true,
  })
  const globals = { window: { devicePixelRatio: 2 }, requestAnimationFrame: () => 1, cancelAnimationFrame: () => {}, document: { createElement: () => ({ getContext: () => context }) } }
  const saved = Object.keys(globals).map(name => [name, globalThis[name]])
  Object.assign(globalThis, globals)
  t.after(() => { for (const [name, value] of saved) globalThis[name] = value })

  let furthest = 0
  for (const seed of ['a', 'b', 'c', 'd']) {
    let height = 800
    let gone = 0
    const stage = createDragonStage({
      canvas: { getContext: () => context },
      seed,
      colors: () => dragonPalette({ accent: '#8b6cf7', text: '#ffffff', warm: '#d8922f' }),
      measure: () => ({ width: 420, height, floor: height - 50, perch: [58, 412], home: height > 500 ? { x: 210, y: height / 2, size: 76 } : null }),
      caret: () => null,
      onLogo: next => {
        furthest = Math.max(furthest, Math.abs(next.turn))
        if (!(Math.abs(next.turn) < 60 && next.scale > 0.8 && next.scale < 1.25)) problems.push(`logo at ${next.turn}, ${next.scale}`)
      },
      onGone: () => { gone += 1 },
    })
    const { random } = createDragonMind(`${seed} typing`)
    let text = ''
    for (let frame = 0; frame < 60 * 120; frame += 1) {
      if (random() < 0.06 && frame % 1800 < 1000) {
        const next = random() < 0.1 ? text.slice(0, -20) : text + 'ab !?'[Math.floor(random() * 5)]
        stage.noticeText(text, next)
        text = next
      }
      if (frame % 700 === 0) { height = height > 500 ? 380 : 800; stage.resize() }
      if (frame % 500 === 0) stage.touch(stage.body.x, stage.body.y)
      stage.step(1 / 60)
      const { x, y } = stage.body
      if (!(x > -120 && x < 540 && y > -120 && y < 920)) problems.push(`${stage.mind.action} at ${x},${y}`)
    }
    stage.noticeText(text, `${text}bye`)
    for (let frame = 0; frame < 30; frame += 1) stage.step(1 / 60)
    stage.leave()
    for (let frame = 0; frame < 200 && !gone; frame += 1) stage.step(1 / 60)
    assert.equal(gone, 1)
  }
  assert.ok(furthest > 2 && furthest < 12, `the logo is knocked round as it goes through (${furthest})`)
  assert.deepEqual([...new Set(problems)].slice(0, 5), [])
})

test('the logo burns until it goes, and its fire goes with it', t => {
  let stamps = 0 // everything drawn as an image: the fire, and the logo cut out of it
  const context = new Proxy({}, {
    get: (_, name) => (name === 'drawImage' ? () => { stamps += 1 } : String(name).endsWith('Gradient') ? () => ({ addColorStop() {} }) : () => {}),
    set: () => true,
  })
  const globals = { window: { devicePixelRatio: 2 }, requestAnimationFrame: () => 1, cancelAnimationFrame: () => {}, document: { createElement: () => ({ getContext: () => context }) } }
  const saved = Object.keys(globals).map(name => [name, globalThis[name]])
  Object.assign(globalThis, globals)
  t.after(() => { for (const [name, value] of saved) globalThis[name] = value })
  let home = { x: 210, y: 400, size: 76 }
  const stage = createDragonStage({
    canvas: { getContext: () => context },
    seed: 'a',
    colors: () => dragonPalette({ accent: '#8b6cf7', text: '#ffffff', warm: '#d8922f' }),
    measure: () => ({ width: 420, height: 800, floor: 750, perch: [58, 412], home }),
    caret: () => null,
  })
  const drawn = seconds => { for (let left = seconds * 60; left > 0; left -= 1) { stamps = 0; stage.step(1 / 60) } return stamps }
  stage.noticeText('', 'open fir')
  assert.equal(drawn(4), 0)
  stage.noticeText('open fir', 'open fire')
  assert.ok(drawn(7) > 0, 'it still burns well after the breath that lit it')
  home = null
  stage.resize()
  assert.equal(drawn(1), 0)
})

test('it feels something about the words, and gets over it', () => {
  for (const [text, feeling] of [['that is so funny haha', 'laugh'], ['I love', 'love'], ['so sad', 'sad'], ['oh wow', 'wow']]) {
    const mind = flying()
    mind.noticeText(text.slice(0, -1), text)
    assert.equal(mind.feeling, feeling, text)
    live(mind, 4)
    assert.equal(mind.feeling, '')
  }
  const mind = flying()
  mind.noticeText('a glov', 'a glove')
  assert.equal(mind.feeling, '')
})
