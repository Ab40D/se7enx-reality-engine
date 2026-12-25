import { useEffect, useRef } from 'react'
import { useStore } from './store/useStore'
import { Scene } from './components/Scene'
import { HUD } from './components/interface/HUD'
import { Unlock } from './components/interface/Unlock'
import { connectWS, fetchStatus } from './systems/shelly/client'
import { audio } from './systems/audio/audio'

export default function App() {
  const token = useStore(s => s.token)
  const master = useStore(s => s.master)
  const ambience = useStore(s => s.ambience)
  const audioEnabled = useStore(s => s.audioEnabled)
  const weather = useStore(s => s.weather)
  const timeAuto = useStore(s => s.timeAuto)
  const audioReady = useRef(false)

  // backend link as soon as we hold a token
  useEffect(() => {
    if (!token) return
    connectWS()
    fetchStatus().catch(() => {})
    const onVis = () => {
      if (!document.hidden) fetchStatus().catch(() => {})
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [token])

  // audio: init on first user gesture, then keep volumes/weather in sync
  useEffect(() => {
    const boot = () => {
      if (audioReady.current) return
      audioReady.current = true
      audio.init()
      audio.setMaster(master)
      audio.setAmbience(ambience)
      audio.setEnabled(audioEnabled)
      audio.setWeather(useStore.getState().weather)
    }
    window.addEventListener('pointerdown', boot, { once: true })
    window.addEventListener('keydown', boot, { once: true })
    return () => {
      window.removeEventListener('pointerdown', boot)
      window.removeEventListener('keydown', boot)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => { audio.setMaster(master) }, [master])
  useEffect(() => { audio.setAmbience(ambience) }, [ambience])
  useEffect(() => { audio.setEnabled(audioEnabled) }, [audioEnabled])
  useEffect(() => { audio.setWeather(weather) }, [weather])

  // optional automatic day cycle
  useEffect(() => {
    if (!timeAuto) return
    const id = setInterval(() => {
      const st = useStore.getState()
      st.setTime((st.time + 0.03) % 24)
    }, 200)
    return () => clearInterval(id)
  }, [timeAuto])

  if (!token) return <Unlock />

  return (
    <>
      <Scene />
      <HUD />
    </>
  )
}
