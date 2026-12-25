import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

// Après une publication, un onglet ouvert peut encore pointer vers des fichiers
// de l'ancienne version. Une seule actualisation récupère la nouvelle page.
window.addEventListener('vite:preloadError', (event) => {
  const lastReload = Number(sessionStorage.getItem('sefimap-preload-retry') || 0)
  if (Date.now() - lastReload < 30000) return
  event.preventDefault()
  sessionStorage.setItem('sefimap-preload-retry', String(Date.now()))
  window.location.reload()
})

// Cache disque persistant (Service Worker) pour éviter de retélécharger les photos Supabase
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw-photos.js').catch(() => {})
  })
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
