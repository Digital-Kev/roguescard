import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './themes/themes.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Play without internet. The Android and iOS apps carry their own files and don't need this.
if (import.meta.env.PROD && 'serviceWorker' in navigator && window.isSecureContext && location.hostname !== 'appassets.androidplatform.net') {
  window.addEventListener('load', () => void navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
