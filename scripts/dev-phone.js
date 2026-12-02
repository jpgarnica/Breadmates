// npm run dev:phone: the same app as "npm run dev", but reachable from a phone on the same Wi-Fi.
// The phone only talks to the Vite dev server. Vite forwards /api to the local API server (see vite.config.js),
// so the API server and the Gemini key stay on the laptop.
import os from 'node:os'
import { spawn } from 'node:child_process'

const PORT = 5173

export function lanUrls(interfaces = os.networkInterfaces(), port = PORT) {
  return Object.values(interfaces)
    .flat()
    .filter((i) => i && (i.family === 'IPv4' || i.family === 4) && !i.internal)
    .map((i) => `http://${i.address}:${port}`)
}

// Only run the servers when started directly (the tests import lanUrls).
if (import.meta.url === new URL(process.argv[1], 'file://').href) {
  const urls = lanUrls()
  console.log('')
  if (urls.length) {
    console.log('On your phone (same Wi-Fi as this computer), open:')
    for (const u of urls) console.log(`  ${u}`)
  } else {
    console.log('No Wi-Fi or network address found. Connect this computer to Wi-Fi, then run this again.')
  }
  console.log('Keep this window open. On the laptop itself, use http://localhost:' + PORT)
  console.log('If your Mac asks "Do you want node to accept incoming network connections?", click Allow.\n')

  // --strictPort: if 5173 is busy, stop instead of silently moving, so the printed address stays correct.
  const child = spawn(
    'concurrently',
    ['--kill-others', '-n', 'web,api', '-c', 'cyan,magenta', `vite --host --port ${PORT} --strictPort`, 'node server/index.js'],
    { stdio: 'inherit', shell: process.platform === 'win32' }
  )
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig))
  child.on('exit', (code) => process.exit(code ?? 0))
}
