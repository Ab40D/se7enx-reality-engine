// Minimal .env loader — must be imported BEFORE any module that reads config.
// Real environment variables always take precedence over .env values.
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

try {
  const envPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../.env')
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/)
      if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
    }
  }
} catch { /* optional */ }
