import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'

// Service worker didaftarkan sekali oleh vite-plugin-pwa (registerSW.js,
// autoUpdate). Jangan daftar manual di sini — itu penyebab dua sistem SW.

// Automatically recover from stale dynamic import chunks on new deployments
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault()
    const lastReload = sessionStorage.getItem('worksphere_preload_reload')
    const now = Date.now()
    if (!lastReload || now - Number(lastReload) > 5000) {
      sessionStorage.setItem('worksphere_preload_reload', String(now))
      window.location.reload()
    }
  })
}

// Apply initial theme before render to prevent flash
const stored = localStorage.getItem('worksphere-theme')
const isDark = stored === 'dark'
if (isDark) {
  document.documentElement.classList.add('dark')
} else {
  document.documentElement.classList.remove('dark')
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
