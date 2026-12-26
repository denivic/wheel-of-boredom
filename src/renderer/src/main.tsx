import '@fontsource/shrikhand'
import '@fontsource-variable/gabarito'
import './styles.css'
import { MotionConfig } from 'motion/react'
import { createRoot } from 'react-dom/client'
import { App } from './App'

createRoot(document.getElementById('root')!).render(
  <MotionConfig reducedMotion="user">
    <App />
  </MotionConfig>
)
