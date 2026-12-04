import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { APP_NAME, THEME_COLOR } from './src/config/app.js'

// Replaces %APP_NAME% and %THEME_COLOR% in index.html with the values from src/config/app.js.
const appNameInHtml = () => ({
  name: 'app-name-in-html',
  transformIndexHtml: { order: 'pre', handler: (html) => html.replaceAll('%APP_NAME%', APP_NAME).replaceAll('%THEME_COLOR%', THEME_COLOR) },
})

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  // Demo mode only: let the login page sign in the fictional roommates with one click.
  // The demo password is for the fake seed users, never a real account.
  const demoPassword = env.VITE_DEMO_MODE === 'true' ? env.DEMO_PASSWORD || '' : ''
  return {
    plugins: [react(), appNameInHtml()],
    define: { __DEMO_PASSWORD__: JSON.stringify(demoPassword) },
    server: {
      port: 5173,
    allowedHosts: [".trycloudflare.com"],
      proxy: { '/api': 'http://localhost:3001' },
    },
  }
})
