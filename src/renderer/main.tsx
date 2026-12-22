import { createRoot } from 'react-dom/client'
import type { Api } from '../core/types'
import { App } from './App'
import './style.css'

declare global { interface Window { idfx: Api } }
createRoot(document.getElementById('root')!).render(<App />)
