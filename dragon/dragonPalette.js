/** The composer dragon's colours, all grown from the owner's theme. */

const channels = hex => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16))
export function mix(from, to, amount) {
  const [a, b] = [channels(from), channels(to)]
  return `#${a.map((value, index) => Math.round(value + (b[index] - value) * amount).toString(16).padStart(2, '0')).join('')}`
}
const known = new Map()
export function fade(hex, alpha) {
  if (!known.has(hex)) known.set(hex, `rgba(${channels(hex).join(', ')}, `)
  return `${known.get(hex)}${alpha})`
}

/** Takes `#rrggbb` theme colours: accent, text (the line it draws) and warm (its eyes). */
export function dragonPalette({ accent, text, warm }) {
  return {
    line: text,
    contour: mix(accent, '#090516', 0.84), // outlines: a shade of its skin, never black
    ink: mix(accent, '#07050d', 0.93),
    night: mix(accent, '#06040c', 0.92),
    // Painted flat, like a cel: its skin, one shadow, one light.
    hideDark: mix(accent, '#070518', 0.92),
    hide: mix(accent, '#0b0720', 0.87),
    hideLight: mix(accent, '#120b34', 0.71),
    rim: mix(accent, '#ffffff', 0.28),
    belly: mix(accent, '#241a50', 0.82),
    membrane: mix(accent, '#150a3e', 0.77),
    membraneTip: mix(accent, '#451a88', 0.64),
    wing: mix(accent, '#2c1068', 0.72),
    glow: mix(accent, '#ffffff', 0.62),
    // Fire: the same recipe as the flame behind the logo in builder mode.
    flameHot: mix(accent, '#ffffff', 0.45),
    spark: mix(accent, '#ffffff', 0.82),
    ember: mix(accent, '#ff7df0', 0.38),
    accent,
    heart: '#ff5c9e',
    metalDark: '#7d8594',
    iris: mix(warm, '#ffe36e', 0.55),
    irisDark: mix(warm, '#5a2600', 0.35),
    claw: '#ece8f7',
    horn: mix(accent, '#120b34', 0.74),
    hornLight: mix(accent, '#1a1046', 0.58),
    lid: mix(accent, '#120b34', 0.77),
  }
}
