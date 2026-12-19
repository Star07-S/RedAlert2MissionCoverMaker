import { createRoot } from 'react-dom/client'
import { App } from './App'
import { installTauriApi } from './lib/tauriApi'
import './styles.css'

installTauriApi()

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('找不到应用根元素')

createRoot(rootElement).render(<App />)
