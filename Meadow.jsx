/** The app's own page: the dragon at home, a box to write to it in, and whether it comes out in new chats. */
import { useEffect, useRef, useState } from 'react'
import Dragon from './Dragon.jsx'
import { useSettings } from './settings.js'

const TRICKS = [['Love', 'I love you'], ['Laugh', 'haha'], ['Fire', 'fire'], ['Surprise', 'wow'], ['Sad', 'so sad']]

export default function Meadow({ appId }) {
  const { settings, change, failed } = useSettings()
  const [text, setText] = useState('')
  const [scene, setScene] = useState(null)
  const stageRef = useRef(null)
  const boxRef = useRef(null)
  const pictureRef = useRef(null)
  const now = useRef({ edits: 0, taps: 0, pointer: null, text: '' })

  const read = useRef(() => {})
  read.current = () => {
    const stage = stageRef.current.getBoundingClientRect()
    const box = boxRef.current.getBoundingClientRect()
    const picture = pictureRef.current.getBoundingClientRect()
    if (!stage.width) return
    const { edits, taps, pointer, text: written } = now.current
    setScene({
      width: stage.width, height: stage.height, edits, text: written, empty: !written, leaving: false, caret: null,
      composer: { left: box.left - stage.left, right: box.right - stage.left, top: box.top - stage.top },
      picture: { x: picture.left + picture.width / 2 - stage.left, y: picture.top + picture.height / 2 - stage.top, size: pictureRef.current.offsetWidth, src: pictureRef.current.src },
      pointer: pointer && { ...pointer, taps },
    })
  }
  useEffect(() => {
    const observer = new ResizeObserver(() => read.current())
    observer.observe(stageRef.current)
    observer.observe(boxRef.current)
    return () => observer.disconnect()
  }, [])

  const write = next => {
    setText(next)
    Object.assign(now.current, { text: next, edits: now.current.edits + 1 })
    read.current()
  }
  // From nothing each time, so asking twice works twice.
  const say = words => {
    write('')
    requestAnimationFrame(() => write(words))
  }
  const point = event => {
    const stage = stageRef.current.getBoundingClientRect()
    if (event.type === 'pointerdown') now.current.taps += 1
    now.current.pointer = { x: event.clientX - stage.left, y: event.clientY - stage.top }
    read.current()
  }

  return <main className="ld-page">
    <style>{CSS}</style>
    <header className="ld-header">
      <img src={`/api/apps/${appId}/icon?size=64`} alt="" width="34" height="34" />
      <h1>Möbius dragon</h1>
    </header>
    <label className="ld-setting">
      <span>
        <strong>Come out in new chats</strong>
        <small role={failed ? 'alert' : undefined}>{failed ? 'That couldn’t be saved. Try again.' : 'It appears when you start writing and flies off when you send.'}</small>
      </span>
      <input type="checkbox" role="switch" className="ld-switch" disabled={!settings} checked={settings?.comesOut ?? true}
        onChange={event => change({ comesOut: event.target.checked })} />
    </label>
    <section className="ld-stage" ref={stageRef} onPointerMove={point} onPointerDown={point}>
      <img ref={pictureRef} className="ld-ring" src="/moebius.png" alt="" onLoad={() => read.current()} />
      <h2 className="ld-title">{text.trim() ? 'It’s listening' : 'Write something to wake it'}</h2>
      <div className="ld-tricks" role="group" aria-label="Say something to it">
        {TRICKS.map(([label, words]) => <button key={label} type="button" className="ld-btn" onClick={() => say(words)}>{label}</button>)}
      </div>
      <input ref={boxRef} className="ld-box" value={text} onChange={event => write(event.target.value)}
        aria-label="Write to the dragon" placeholder="Write to the dragon…" autoComplete="off" enterKeyHint="done" />
      {scene && <Dragon scene={scene} onLogo={({ turn, scale }) => Object.assign(pictureRef.current.style, { rotate: `${turn}deg`, scale })} />}
    </section>
  </main>
}

const CSS = `
  .ld-page, .ld-page * { box-sizing: border-box; }
  .ld-page { display: flex; flex-direction: column; width: 100%; max-width: 760px; height: 100%; min-height: 480px; margin: 0 auto; padding: 0 16px max(16px, var(--mobius-safe-bottom, 0px)); color: var(--text); background: var(--bg); font-family: var(--font); -webkit-font-smoothing: antialiased; }
  .ld-header { display: flex; flex: none; align-items: center; gap: 11px; padding: max(12px, var(--mobius-safe-top, 0px)) 0 12px; border-bottom: 1px solid var(--border); }
  .ld-header h1 { margin: 0; font-size: 18px; font-weight: 700; letter-spacing: -.015em; }
  .ld-setting { display: flex; flex: none; align-items: center; justify-content: space-between; gap: 16px; min-height: 44px; padding: 14px 0; border-bottom: 1px solid var(--border); cursor: pointer; }
  .ld-setting strong { display: block; font-size: 15px; font-weight: 600; letter-spacing: -.01em; }
  .ld-setting small { display: block; margin-top: 3px; color: var(--muted); font-size: 13px; line-height: 1.4; }
  .ld-switch { position: relative; flex: none; width: 44px; height: 26px; margin: 0; border: 1px solid var(--border); border-radius: 999px; background: var(--surface-2, var(--surface)); appearance: none; cursor: pointer; transition: background .15s, border-color .15s; }
  .ld-switch::after { content: ''; position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%; background: var(--muted); transition: transform .15s, background .15s; }
  .ld-switch:checked { border-color: var(--accent); background: var(--accent); }
  .ld-switch:checked::after { transform: translateX(18px); background: var(--accent-fg, #fff); }
  .ld-switch:disabled { opacity: .45; }
  .ld-stage { position: relative; display: flex; flex: 1; flex-direction: column; align-items: center; min-height: 0; }
  .ld-ring { width: 76px; height: 76px; margin-top: auto; }
  .ld-title { margin: 16px 0; font-size: 24px; font-weight: 700; line-height: 1.1; letter-spacing: -.025em; text-align: center; }
  .ld-tricks { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-bottom: auto; }
  .ld-btn { position: relative; min-height: var(--card-action-height, 36px); padding: 0 var(--card-action-pad, 16px); border: 1px solid var(--btn-edge, color-mix(in srgb, var(--text) 12%, transparent)); border-radius: var(--card-action-radius, 9px); color: var(--text); background: var(--btn-fill, var(--surface-2)); font: 600 var(--card-action-font, 14px)/1.2 var(--font); cursor: pointer; transition: background .14s, transform .1s; }
  .ld-btn:active { transform: scale(.97); }
  .ld-box { width: 100%; min-height: 44px; margin-top: 140px; padding: 11px 12px; border: 1px solid var(--border); border-radius: 8px; outline: none; color: var(--text); background: var(--surface); font: 16px/1.5 var(--font); }
  .ld-box::placeholder { color: var(--muted); }
  .ld-box:focus { border-color: var(--focus-edge, color-mix(in srgb, var(--text) 40%, var(--border))); }
  .ld-btn:focus-visible, .ld-switch:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  @media (any-pointer: coarse) { .ld-btn::after { content: ''; position: absolute; inset: -5px 0; } }
  @media (hover: hover) { .ld-btn:hover { background: var(--btn-fill-hover, color-mix(in srgb, var(--surface-2) 88%, var(--text))); } }
  @media (max-height: 620px) { .ld-ring { width: 48px; height: 48px; } .ld-box { margin-top: 90px; } .ld-title { margin: 8px 0; font-size: 20px; } }
  @media (prefers-reduced-motion: reduce) { .ld-btn, .ld-switch, .ld-switch::after { transition: none; } }
`
