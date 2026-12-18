const fs = require('fs');
const path = require('path');

const rootDir = __dirname;
const serverDir = path.join(rootDir, 'server');
const isProd = process.argv.includes('production');

const tsxLocal = path.join(serverDir, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const tsxRoot = path.join(rootDir, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const tsxScript = fs.existsSync(tsxLocal) ? tsxLocal : tsxRoot;
const viteScript = path.join(rootDir, 'node_modules', 'vite', 'bin', 'vite.js');

module.exports = {
  apps: [
    {
      name: 'maihar-api',
      cwd: serverDir,
      script: isProd ? path.join(serverDir, 'dist', 'index.js') : tsxScript,
      args: isProd ? undefined : 'watch src/index.ts',
      interpreter: 'node',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '512M',
      windowsHide: true,
      out_file: path.join(rootDir, 'logs', 'api-out.log'),
      error_file: path.join(rootDir, 'logs', 'api-error.log'),
      merge_logs: true,
      env: {
        NODE_ENV: 'development',
      },
      env_qa: {
        NODE_ENV: 'staging',
      },
      env_production: {
        NODE_ENV: 'production',
      },
    },
    {
      name: 'maihar-web',
      cwd: rootDir,
      script: viteScript,
      args: isProd
        ? 'preview --port=3000 --host=0.0.0.0'
        : '--port=3000 --host=0.0.0.0',
      interpreter: 'node',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '512M',
      windowsHide: true,
      out_file: path.join(rootDir, 'logs', 'web-out.log'),
      error_file: path.join(rootDir, 'logs', 'web-error.log'),
      merge_logs: true,
      env: {
        NODE_ENV: 'development',
      },
      env_qa: {
        NODE_ENV: 'staging',
      },
      env_production: {
        NODE_ENV: 'production',
      },
    },
  ],
};
