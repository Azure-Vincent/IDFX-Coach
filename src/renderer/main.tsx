import { createRoot } from 'react-dom/client'
import type { Api } from '../core/types'
import './style.css'
import { App } from './App'

declare global { interface Window { idfx: Api } }
createRoot(document.getElementById('root')!).render(<App />)
