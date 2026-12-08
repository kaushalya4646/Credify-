import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import ThemeController from './components/ThemeController.jsx'
import MaintenanceBanner from './components/MaintenanceBanner.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        {/* Applies the signed-in user's light/dark/system theme on every page */}
        <ThemeController />
        <App />
        {/* Countdown for candidates and recruiters while maintenance is scheduled */}
        <MaintenanceBanner />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)