import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../../../playground-react/src/app.css'
import { App } from '../../../playground-react/src/App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
