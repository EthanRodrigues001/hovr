/** React entry: mounts <App/> and pulls in the stylesheet layers. */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './dev/mock' // dev-only visual harness (no-op unless ?mock=1)
import App from './App'
import PillApp from './PillApp'

// Stylesheet order matters: tokens first, then globals, then the notch.
import './styles/tokens.css'
import './styles/global.css'
import './styles/notch.css'
import './styles/analytics.css'
import './styles/settingsKit.css'
import './styles/dictationSetup.css'

const container = document.getElementById('root')
if (!container) throw new Error('#root element not found')

createRoot(container).render(
  <StrictMode>
    {new URLSearchParams(location.search).get('pill') === '1' ? <PillApp /> : <App />}
  </StrictMode>
)
