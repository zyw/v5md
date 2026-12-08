import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '..')
const distDir = path.join(repoRoot, 'playground-mobile', 'dist')
const embedHtml = path.join(distDir, 'embed.html')
const distAssetsDir = path.join(distDir, 'assets')

if (!fs.existsSync(embedHtml)) {
  console.error(
    `Missing ${path.relative(repoRoot, embedHtml)}.\nRun "npm run build:mobile" from the repository root first.`,
  )
  process.exit(1)
}

const targets = [
  path.join(__dirname, 'ios', 'Resources', 'v5md'),
  path.join(__dirname, 'android', 'app', 'src', 'main', 'assets', 'v5md'),
  path.join(__dirname, 'harmonyos', 'entry', 'src', 'main', 'resources', 'rawfile', 'v5md'),
  path.join(__dirname, 'flutter', 'assets', 'v5md'),
  path.join(__dirname, 'react-native', 'assets', 'v5md'),
  path.join(__dirname, 'uniapp', 'hybrid', 'html', 'v5md'),
]

for (const target of targets) {
  fs.rmSync(target, { recursive: true, force: true })
  fs.mkdirSync(target, { recursive: true })
  fs.copyFileSync(embedHtml, path.join(target, 'embed.html'))
  if (fs.existsSync(distAssetsDir)) {
    fs.cpSync(distAssetsDir, path.join(target, 'assets'), { recursive: true })
  }
  console.log(`Synced v5md embed bundle -> ${path.relative(repoRoot, target)}`)
}
