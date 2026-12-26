import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import { StudyProvider } from './context/StudyContext'
import { SocketProvider } from './hooks/useSocket'
import ToastHost from './components/ToastHost'
import App from './App.jsx'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter
      future={{
        v7_startTransition: true,
        v7_relativeSplatPath: true,
      }}
    >
      <AuthProvider>
        <StudyProvider>
          <SocketProvider>
            <App />
            <ToastHost />
          </SocketProvider>
        </StudyProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
)
