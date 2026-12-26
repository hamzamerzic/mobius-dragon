/** Soft shapes for the composer dragon: smooth curves and limbs that taper, so no part of it is a straight stick. */

/** A smooth curve through `points`, each an array of numbers such as [x, y, radius]. */
export function spline(points, steps = 5) {
  const curve = []
  const last = points.length - 1
  for (let index = 0; index < last; index += 1) {
    const [p0, p1, p2, p3] = [points[Math.max(0, index - 1)], points[index], points[index + 1], points[Math.min(last, index + 2)]]
    for (let step = 0; step < steps; step += 1) {
      const t = step / steps
      curve.push(p1.map((value, axis) => 0.5 * (2 * value + (p2[axis] - p0[axis]) * t
        + (2 * p0[axis] - 5 * value + 4 * p2[axis] - p3[axis]) * t * t
        + (3 * value - p0[axis] - 3 * p2[axis] + p3[axis]) * t * t * t)))
    }
  }
  curve.push(points[last])
  return curve
}

/** The outline of a round-ended limb whose thickness follows each point's radius. */
export function limb(points, steps) {
  const curve = spline(points, steps)
  const near = []
  const away = []
  let angle = 0
  curve.forEach(([x, y, radius], index) => {
    const [fromX, fromY] = curve[Math.max(0, index - 1)]
    const [toX, toY] = curve[Math.min(curve.length - 1, index + 1)]
    if (Math.hypot(toX - fromX, toY - fromY) > 0.001) angle = Math.atan2(toY - fromY, toX - fromX)
    const size = Math.max(0.05, radius)
    const at = turn => [x + Math.cos(angle + turn) * size, y + Math.sin(angle + turn) * size]
    if (index === 0) near.push(at(Math.PI), at(Math.PI * 0.75))
    near.push(at(Math.PI / 2))
    away.push(at(-Math.PI / 2))
    if (index === curve.length - 1) near.push(at(Math.PI / 4), at(0), at(-Math.PI / 4))
  })
  away.reverse()
  const [startX, startY, start] = curve[0]
  const back = Math.atan2(curve[1][1] - startY, curve[1][0] - startX) - Math.PI * 0.75
  return [...near, ...away, [startX + Math.cos(back) * start, startY + Math.sin(back) * start]]
}

/** Traces a closed outline without corners. */
export function round(ctx, outline) {
  const middle = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  ctx.moveTo(...middle(outline.at(-1), outline[0]))
  outline.forEach((point, index) => ctx.quadraticCurveTo(...point, ...middle(point, outline[(index + 1) % outline.length])))
  ctx.closePath()
}

/** Traces straight through the points: for outlines already sampled finely, whose corners are meant. */
export function follow(ctx, points) {
  points.forEach((point, index) => (index ? ctx.lineTo(point[0], point[1]) : ctx.moveTo(point[0], point[1])))
}

export function fillLimb(ctx, fill, points, steps) {
  ctx.beginPath()
  round(ctx, limb(points, steps))
  ctx.fillStyle = fill
  ctx.fill()
}

/** Limbs that read as one piece: all inked first, then all filled. */
export function inkLimbs(ctx, ink, width, parts) {
  const outlines = parts.map(([fill, points, steps]) => [fill, limb(points, steps)])
  ctx.strokeStyle = ink
  ctx.lineWidth = width
  for (const [, outline] of outlines) { ctx.beginPath(); round(ctx, outline); ctx.stroke() }
  for (const [fill, outline] of outlines) { ctx.beginPath(); round(ctx, outline); ctx.fillStyle = fill; ctx.fill() }
}
