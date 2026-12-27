/** Everything around the composer dragon: sparks, blasts, hearts and the firefly it chases. */
import { fade } from './dragonPalette.js'

export function createDragonEffects({ ctx, random }) {
  let bits = []
  let flames = [] // breath, sparks of it, and burning edges
  let logoFlames = [] // the logo alight, burning behind it

  const effects = {
    clear() { bits = []; flames = []; logoFlames = [] },
    /** The logo is gone, and what burned on it. */
    quenchLogo() { logoFlames = [] },

    burst({ x, y }, { count, speed, color, size = 1.5, kind = 'spark', life = 0.6 }) {
      for (let index = 0; index < count; index += 1) {
        const angle = (index / count) * Math.PI * 2 + random() * 0.5
        const pace = speed * (0.45 + random() * 0.75)
        bits.push({ kind, color, x, y, vx: Math.cos(angle) * pace, vy: Math.sin(angle) * pace, age: 0, life: life * (0.6 + random() * 0.6), size: size * (0.7 + random() * 0.7) })
      }
    },
    ring({ x, y }, color, size) { bits.push({ kind: 'ring', color, x, y, vx: 0, vy: 0, age: 0, life: 0.5, size }) },
    /** Dust kicked sideways along the composer. */
    dust({ x, y }, color, scale) {
      for (let index = 0; index < 10; index += 1) {
        const side = index % 2 ? 1 : -1
        bits.push({ kind: 'puff', color, x: x + side * random() * 14 * scale, y: y - 2, vx: side * (25 + random() * 70) * scale, vy: -random() * 26 * scale, age: 0, life: 0.35 + random() * 0.35, size: (2 + random() * 2.6) * scale })
      }
    },
    puff({ x, y }, angle, color, scale) {
      for (let index = 0; index < 9; index += 1) {
        const turn = angle + (random() - 0.5)
        const pace = (50 + random() * 80) * scale
        bits.push({ kind: 'puff', color, x, y, vx: Math.cos(turn) * pace, vy: Math.sin(turn) * pace, age: 0, life: 0.4 + random() * 0.35, size: (2.4 + random() * 3) * scale })
      }
    },
    heart({ x, y }, color, scale) {
      bits.push({ kind: 'heart', color, x: x + (random() - 0.5) * 30 * scale, y, vx: (random() - 0.5) * 24, vy: -42 * scale, age: 0, life: 1.1, size: (5 + random() * 3) * scale })
    },
    snore({ x, y }, color, scale) { bits.push({ kind: 'text', text: 'z', color, x, y, vx: 9, vy: -17, age: 0, life: 2.4, size: 17 * scale }) },
    /** A spark drawn in with its breath. */
    slip([x, y], color, scale) { bits.push({ kind: 'spark', color, x, y, vx: 0, vy: 6, age: 0, life: 0.32, size: 0.9 * scale }) },
    /** One lick of the breath; it leaves narrow and fast, then billows. */
    flame({ x, y }, angle, drift, scale) {
      const turn = angle + (random() - 0.5) * 0.24
      const pace = (330 + random() * 120) * scale
      const ahead = random() * pace / 60
      flames.push({
        x: x + Math.cos(turn) * ahead, y: y + Math.sin(turn) * ahead,
        vx: Math.cos(turn) * pace + drift.x * 0.7, vy: Math.sin(turn) * pace + drift.y * 0.7,
        age: 0, life: 0.42 + random() * 0.34, size: (12 + random() * 10) * scale, rise: 150, grows: true, glows: random() < 0.3,
      })
      if (random() < 0.05) effects.ember({ x, y }, turn, pace * 0.8, scale)
    },
    /** A small fire standing on something: the composer's edge, or its own back in a dive. */
    lick({ x, y }, scale, drift = { x: 0, y: 0 }) {
      flames.push({ x, y, vx: drift.x + (random() - 0.5) * 26 * scale, vy: drift.y - (50 + random() * 60) * scale, age: 0, life: 0.3 + random() * 0.3, size: (4 + random() * 6) * scale, rise: 120, glows: random() < 0.3 })
    },
    /** The breath's own fire, caught on the logo's ring at `angle`: it leaves the ring outwards, then streams up. */
    lickLogo({ x, y, size }, angle) {
      const unit = size / 76
      const radius = size * (0.36 + random() * 0.09)
      const [out, down] = [Math.cos(angle), Math.sin(angle)]
      const top = Math.max(0, -down) // it burns longest and largest along the top
      logoFlames.push({
        x: x + out * radius, y: y + down * radius,
        vx: out * (26 + random() * 22) * unit, vy: (down * 20 - 34 - random() * 26) * unit,
        age: 0, life: 0.32 + random() * 0.28 + top * 0.16, size: (9 + random() * 7 + top * 5) * unit, rise: 130 * unit, glows: random() < 0.2,
      })
    },
    ember({ x, y }, angle, pace, scale) {
      const turn = angle + (random() - 0.5) * 0.7
      bits.push({ kind: 'ember', color: '', x, y, vx: Math.cos(turn) * pace, vy: Math.sin(turn) * pace, age: 0, life: 0.7 + random() * 0.8, size: (0.9 + random() * 1.3) * scale })
    },
    /** Paints the logo's fire and its glow, and says whether there was any: the logo is then cut out of it. */
    paintLogoFire(dt, { x, y, size }, strength, palette) {
      logoFlames = age(logoFlames, dt)
      if (!logoFlames.length) return false
      const [bed] = brushesOf(palette)
      ctx.globalAlpha = 0.5 * strength
      ctx.drawImage(bed, x - size * 0.75, y - size * 0.87, size * 1.5, size * 1.6)
      ctx.globalAlpha = 1
      for (const flame of logoFlames) flame.vx -= (flame.x - x) * 1.6 * dt // the flames draw together as they rise
      burn(logoFlames, palette)
      return true
    },
    /** A comic-strip mark that pops over its head. */
    mark({ x, y }, text, color, scale) { bits.push({ kind: 'text', text, color, x, y, vx: 0, vy: -14, age: 0, life: 0.9, size: 26 * scale }) },

    paint(dt, { palette, scale }) {
      flames = age(flames, dt)
      burn(flames, palette)

      bits = bits.filter(bit => (bit.age += dt) < bit.life)
      for (const bit of bits) paintBit(bit, dt, palette)
      ctx.globalAlpha = 1
    },

    /** Firelight falling on whatever is near. */
    light({ x, y }, radius, palette) {
      if (radius < 1) return
      const light = ctx.createRadialGradient(x, y, 0, x, y, radius)
      light.addColorStop(0, fade(palette.accent, 0.26))
      light.addColorStop(1, fade(palette.accent, 0))
      ctx.fillStyle = light
      ctx.beginPath()
      ctx.arc(x, y, radius, 0, 7)
      ctx.fill()
    },
    /** A hot core in the theme's colour. */
    glow({ x, y }, radius, palette, strength = 1) {
      const light = ctx.createRadialGradient(x, y, 0, x, y, radius)
      light.addColorStop(0, fade(palette.glow, strength))
      light.addColorStop(0.28, fade(palette.flameHot, 0.9 * strength))
      light.addColorStop(0.55, fade(palette.accent, 0.5 * strength))
      light.addColorStop(1, fade(palette.accent, 0))
      ctx.fillStyle = light
      ctx.beginPath()
      ctx.arc(x, y, radius, 0, 7)
      ctx.fill()
    },

    /** The bubble that swells at its nose with every snore. */
    snoreBubble({ x, y }, size, palette) {
      if (size < 1) return
      ctx.beginPath()
      ctx.arc(x, y - size, size, 0, 7)
      ctx.fillStyle = fade(palette.glow, 0.28)
      ctx.fill()
      ctx.lineWidth = 1.3
      ctx.strokeStyle = palette.rim
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(x, y - size, size * 0.62, 3.6, 4.6)
      ctx.strokeStyle = '#ffffff'
      ctx.stroke()
    },
    /** What it dreams of: the one that got away. */
    dream({ x, y }, open, time, { palette, scale }) {
      if (open <= 0) return
      ctx.save()
      ctx.globalAlpha = Math.min(1, open * 1.5)
      const puffs = [[0, 0, 15], [-15, 3, 11], [15, 3, 11], [-7, -9, 11], [8, -8, 12], [0, 8, 12]]
      const drift = Math.sin(time * 1.1) * 2
      for (const [color, grow] of [[palette.rim, 1.6], [palette.night, 0]]) {
        ctx.fillStyle = color
        ctx.beginPath()
        for (const [dx, dy, size] of puffs) {
          const radius = (size * open + grow) * scale
          ctx.moveTo(x + dx * open * scale + radius, y + dy * open * scale + drift)
          ctx.arc(x + dx * open * scale, y + dy * open * scale + drift, radius, 0, 7)
        }
        for (const [dx, dy, size] of [[-14, 25, 3.4], [-19, 34, 2.2]]) {
          const radius = (size * open + grow * 0.8) * scale
          ctx.moveTo(x + dx * scale + radius, y + dy * scale + drift)
          ctx.arc(x + dx * scale, y + dy * scale + drift, radius, 0, 7)
        }
        ctx.fill()
      }
      ctx.restore()
      if (open > 0.8) effects.firefly({ x: x + Math.cos(time * 1.7) * 9 * scale, y: y + Math.sin(time * 3.4) * 5 * scale + drift, age: 1 + time, vx: Math.sin(time) }, { palette, scale: scale * 0.6 })
    },

    /** One soft halo, two neat wings and a bright round body. */
    firefly({ x, y, age, vx }, { palette, scale }) {
      const shown = Math.min(1, age * 3)
      const halo = (11 + Math.sin(age * 3.2) * 1.5) * scale
      const light = ctx.createRadialGradient(x, y, 0, x, y, halo)
      light.addColorStop(0, fade(palette.accent, 0.55 * shown))
      light.addColorStop(1, fade(palette.accent, 0))
      ctx.fillStyle = light
      ctx.beginPath()
      ctx.arc(x, y, halo, 0, 7)
      ctx.fill()
      const lean = Math.max(-0.3, Math.min(0.3, vx * 0.004))
      const beat = Math.sin(age * 26) * 0.22
      ctx.fillStyle = fade(palette.flameHot, 0.7 * shown)
      for (const side of [-1, 1]) {
        ctx.beginPath()
        ctx.ellipse(x + side * 2.9 * scale, y - 2.7 * scale, 3.2 * scale, 1.5 * scale, side * (-0.65 + beat) + lean, 0, 7)
        ctx.fill()
      }
      ctx.fillStyle = fade(palette.spark, shown)
      ctx.beginPath()
      ctx.arc(x, y, 2.1 * scale, 0, 7)
      ctx.fill()
    },
  }

  function age(list, dt) {
    const alive = list.filter(flame => (flame.age += dt) < flame.life)
    for (const flame of alive) {
      flame.vx *= 1 - Math.min(1, dt * 2.4)
      flame.vy = flame.vy * (1 - Math.min(1, dt * 1.6)) - flame.rise * dt
      flame.x += flame.vx * dt
      flame.y += flame.vy * dt
    }
    return alive
  }

  /** Soft, see-through tongues over a glowing bed, like the flame behind the logo in builder mode. */
  function burn(list, palette) {
    if (!list.length) return
    const [bed, tongue] = brushesOf(palette)
    ctx.save()
    const base = ctx.getTransform()
    for (const [brush, wide, long, root, solid] of [[bed, 2.6, 2.6, 0.5, 0.5], [tongue, 1.35, 3.6, 0.32, 0.8]]) {
      for (const flame of list) {
        if (brush === bed && !flame.glows) continue
        const t = flame.age / flame.life
        const swell = flame.grows ? Math.min(1, 0.35 + t * 1.6) * Math.sqrt(1 - t) : Math.sqrt(1 - t)
        const size = flame.size * swell
        if (size < 0.5) continue
        const speed = Math.hypot(flame.vx, flame.vy) || 1
        // It licks from side to side as it goes, and stretches as it thins out.
        const sway = Math.sin(flame.age * 17 + flame.size * 5) * 0.34
        const [px, py] = [flame.vx / speed - sway * flame.vy / speed, flame.vy / speed + sway * flame.vx / speed]
        const [across, along] = [size * wide * (1 - t * 0.25), size * long * (1 + t * 0.35)]
        ctx.globalAlpha = solid * Math.min(1, (1 - t) * 2)
        ctx.setTransform(base)
        ctx.transform(px, py, -py, px, flame.x, flame.y)
        ctx.drawImage(brush, -along * root, -across / 2, along, across)
      }
    }
    ctx.restore()
  }

  let brushes = null
  let brushesFor = ''
  /** A round glow, and one tongue lying on its side with its root fading out: painted once, then stamped. */
  function brushesOf(palette) {
    if (brushesFor === palette.accent) return brushes
    brushesFor = palette.accent
    brushes = [0, 1].map(tongue => {
      const sprite = document.createElement('canvas')
      sprite.width = 64
      sprite.height = 32
      const brush = sprite.getContext('2d')
      brush.scale(64, 32)
      const light = brush.createRadialGradient(tongue ? 0.34 : 0.5, 0.5, 0, tongue ? 0.42 : 0.5, 0.5, tongue ? 0.42 : 0.5)
      light.addColorStop(0, tongue ? palette.flameHot : palette.accent)
      if (tongue) light.addColorStop(0.18, palette.flameHot)
      light.addColorStop(tongue ? 0.5 : 0.01, palette.accent)
      light.addColorStop(0.7, fade(palette.accent, 0.3))
      light.addColorStop(1, fade(palette.accent, 0))
      brush.fillStyle = light
      if (tongue) {
        // A drop: round at the root, drawn out to a point.
        brush.beginPath()
        brush.moveTo(1, 0.5)
        brush.bezierCurveTo(0.72, 0.42, 0.55, 0.02, 0.28, 0.02)
        brush.bezierCurveTo(-0.08, 0.02, -0.08, 0.98, 0.28, 0.98)
        brush.bezierCurveTo(0.55, 0.98, 0.72, 0.58, 1, 0.5)
        brush.fill()
        brush.globalCompositeOperation = 'destination-in'
        const root = brush.createLinearGradient(0, 0, 0.4, 0)
        root.addColorStop(0, 'rgba(0, 0, 0, 0)')
        root.addColorStop(1, 'rgba(0, 0, 0, 1)')
        brush.fillStyle = root
      }
      brush.fillRect(0, 0, 1, 1)
      return sprite
    })
    return brushes
  }

  function paintBit(bit, dt, palette) {
    const t = bit.age / bit.life
    bit.x += bit.vx * dt
    bit.y += bit.vy * dt
    ctx.fillStyle = bit.color
    ctx.globalAlpha = Math.min(1, (1 - t) * 2)
    if (bit.kind === 'text') {
      const pop = bit.text === 'z' ? 0.6 + t * 0.6 : 1 + 0.5 * Math.exp(-bit.age * 9) * Math.cos(bit.age * 26)
      ctx.font = `900 ${bit.size * pop}px ui-rounded, "Arial Rounded MT Bold", system-ui, sans-serif`
      ctx.textAlign = 'center'
      ctx.fillText(bit.text, bit.x + (bit.text === 'z' ? Math.sin(bit.age * 3) * 4 : 0), bit.y)
    } else if (bit.kind === 'heart') {
      const s = bit.size
      ctx.beginPath()
      ctx.moveTo(bit.x, bit.y + s * 0.7)
      ctx.bezierCurveTo(bit.x - s * 1.3, bit.y - s * 0.2, bit.x - s * 0.6, bit.y - s, bit.x, bit.y - s * 0.3)
      ctx.bezierCurveTo(bit.x + s * 0.6, bit.y - s, bit.x + s * 1.3, bit.y - s * 0.2, bit.x, bit.y + s * 0.7)
      ctx.fill()
    } else if (bit.kind === 'ring') {
      ctx.globalAlpha = 0.9 * (1 - t)
      ctx.strokeStyle = bit.color
      ctx.lineWidth = 3 * (1 - t) + 0.4
      ctx.beginPath()
      ctx.arc(bit.x, bit.y, bit.size * (1 - (1 - t) ** 3), 0, 7)
      ctx.stroke()
    } else if (bit.kind === 'ember') {
      bit.vx = bit.vx * (1 - Math.min(1, dt * 2.2)) + Math.sin(bit.age * 14 + bit.size * 9) * 90 * dt
      bit.vy = bit.vy * (1 - Math.min(1, dt * 2.2)) - 60 * dt
      ctx.fillStyle = t < 0.4 ? palette.flameHot : palette.accent
      ctx.beginPath()
      ctx.arc(bit.x, bit.y, bit.size * (1 - t * 0.6), 0, 7)
      ctx.fill()
    } else if (bit.kind === 'puff') {
      bit.vx *= 1 - Math.min(1, dt * 4)
      ctx.globalAlpha = 0.45 * (1 - t)
      ctx.beginPath()
      ctx.arc(bit.x, bit.y, bit.size * (0.7 + t), 0, 7)
      ctx.fill()
    } else {
      bit.vx *= 1 - Math.min(1, dt * 2.6)
      bit.vy += 70 * dt
      ctx.beginPath()
      ctx.arc(bit.x, bit.y, bit.size * (1 - t * 0.7), 0, 7)
      ctx.fill()
    }
  }
  return effects
}
