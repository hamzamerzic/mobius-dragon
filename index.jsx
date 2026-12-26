import { useEffect, useState } from 'react'
import Dragon from './Dragon.jsx'
import Meadow from './Meadow.jsx'
import { useSettings } from './settings.js'

export const appBlockSessions = true

export default function App({ appId, blockSession }) {
  if (blockSession?.features.includes('component-v1') && blockSession.data?.place === 'new-chat') {
    return <OverNewChat session={blockSession} />
  }
  return <Meadow appId={appId} />
}

const DONE = { view: { done: true } }

/** The dragon over a new chat in Möbius. */
function OverNewChat({ session }) {
  const { settings } = useSettings()
  const [scene, setScene] = useState(session.data.data)
  useEffect(() => session.subscribe(message => {
    if (message.type === 'moebius:app-block-init' && message.data) setScene(message.data.data)
  }), [session])
  const away = settings && !settings.comesOut
  useEffect(() => { if (away) session.setState(DONE) }, [away, session])
  if (!settings || away) return null
  return <Dragon scene={scene} onDrawn={() => session.setState({ view: {} })} onLogo={picture => session.setState({ view: { picture } })} onGone={() => session.setState(DONE)} />
}
