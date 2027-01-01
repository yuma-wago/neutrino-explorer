import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { useApp } from './state/store.ts'
import { syncUrl } from './state/url.ts'
import './styles.css'
syncUrl(useApp)
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
