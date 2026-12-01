import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  // Demo mode only: let the login page sign in the fictional roommates with one click.
  // The demo password is for the fake seed users, never a real account.
  const demoPassword = env.VITE_DEMO_MODE === 'true' ? env.DEMO_PASSWORD || '' : ''
  return {
    plugins: [react()],
    define: { __DEMO_PASSWORD__: JSON.stringify(demoPassword) },
    server: {
      port: 5173,
      proxy: { '/api': 'http://localhost:3001' },
    },
  }
})
