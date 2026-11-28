import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoPackages = path.resolve(__dirname, '../../packages')
const useWorkspaceSource = fs.existsSync(path.join(repoPackages, 'bridge/src/index.ts'))

export default defineConfig({
  resolve: {
    alias: useWorkspaceSource
      ? [
          {
            find: '@v5md/view/theme.css',
            replacement: path.join(repoPackages, 'view/src/theme/index.css'),
          },
          { find: '@v5md/core', replacement: path.join(repoPackages, 'core/src/index.ts') },
          { find: '@v5md/view', replacement: path.join(repoPackages, 'view/src/index.ts') },
          { find: '@v5md/bridge', replacement: path.join(repoPackages, 'bridge/src/index.ts') },
          {
            find: '@v5md/plugin-export',
            replacement: path.join(repoPackages, 'plugins/export/src/index.ts'),
          },
        ]
      : [],
  },
})
