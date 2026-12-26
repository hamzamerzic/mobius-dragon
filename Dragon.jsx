/** The dragon on a canvas the size of its scene. The scene says where the message box, the picture and the caret are, and what was typed. */
import { useEffect, useRef } from 'react'
import { dragonPalette } from './dragon/dragonPalette.js'
import { createDragonStage } from './dragon/dragonStage.js'

let probe = null
/** Theme colours as `#rrggbb`; a theme may write them in any CSS form. */
function themePalette() {
  const style = getComputedStyle(document.documentElement)
  probe ??= document.createElement('canvas').getContext('2d')
  const hex = (name, otherwise) => {
    probe.fillStyle = otherwise
    probe.fillStyle = style.getPropertyValue(name).trim() || otherwise
    return /^#[0-9a-f]{6}$/i.test(probe.fillStyle) ? probe.fillStyle : otherwise
  }
  return dragonPalette({ accent: hex('--accent', '#8b6cf7'), text: hex('--text', '#888888'), warm: hex('--warning', '#d8922f') })
}

const places = ({ width, height, composer, picture }) => JSON.stringify([width, height, composer, picture])

export default function Dragon({ scene, onDrawn, onLogo, onGone }) {
  const canvasRef = useRef(null)
  const stageRef = useRef(null)
  const sceneRef = useRef(scene)
  const seen = useRef({ edits: 0, text: '', taps: scene.pointer?.taps || 0, places: '', pointer: null })
  const calls = useRef({})
  calls.current = { onDrawn, onLogo, onGone }
  sceneRef.current = scene

  useEffect(() => {
    const picture = new Image()
    const stage = createDragonStage({
      canvas: canvasRef.current,
      seed: crypto.randomUUID(),
      still: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      colors: themePalette,
      measure() {
        const { width, height, composer, picture: at } = sceneRef.current
        if (at && picture.src !== at.src) picture.src = at.src
        return { width, height, floor: composer.top, perch: [composer.left, composer.right], home: at ? { x: at.x, y: at.y, size: at.size, image: picture } : null }
      },
      caret: () => sceneRef.current.caret,
      onLogo: pose => calls.current.onLogo?.(pose),
      onGone: () => calls.current.onGone?.(),
    })
    stageRef.current = stage
    calls.current.onDrawn?.()
    const stop = window.mobius?.onVisibilityChange?.(visible => stage.setPaused(!visible))
    return () => { stop?.(); stage.stop(); stageRef.current = null }
  }, [])

  useEffect(() => {
    const stage = stageRef.current
    const last = seen.current
    // Also while leaving: the logo goes as the message is sent, and its fire with it.
    if (places(scene) !== last.places) { last.places = places(scene); stage.resize() }
    if (scene.leaving) {
      if (!last.leaving) stage.leave()
      last.leaving = true
      return
    }
    if (scene.edits !== last.edits) {
      // Without the owner's permission to read the words it knows only that
      // there are more of them, or none.
      const text = scene.text ?? (scene.empty ? '' : `${last.text}x`)
      stage.noticeText(last.text, text)
      Object.assign(last, { edits: scene.edits, text })
    }
    const { pointer } = scene
    if (pointer && (pointer.x !== last.pointer?.x || pointer.y !== last.pointer?.y)) stage.pointAt(pointer.x, pointer.y)
    if (pointer && pointer.taps !== last.taps) { last.taps = pointer.taps; stage.touch(pointer.x, pointer.y) }
    last.pointer = pointer
  }, [scene])

  return <canvas ref={canvasRef} aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }} />
}
