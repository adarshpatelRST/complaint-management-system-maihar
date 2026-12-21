import { execSync } from 'child_process';

const flavor = process.argv[2] || 'citizen';
const mode = process.argv[3] || '';

if (flavor !== 'citizen' && flavor !== 'officer') {
  console.error('Usage: node scripts/build-android-web.mjs <citizen|officer> [mode]');
  process.exit(1);
}

const env = {
  ...process.env,
  VITE_APP_FLAVOR: flavor,
  VITE_BASE_PATH: '/',
};

const viteArgs = ['vite', 'build'];
if (mode) {
  viteArgs.push('--mode', mode);
}

console.log(`Building web bundle for flavor="${flavor}"${mode ? ` mode="${mode}"` : ''}...`);
execSync(`npx ${viteArgs.join(' ')}`, { stdio: 'inherit', env });

console.log(`Syncing Capacitor Android assets for flavor="${flavor}"...`);
execSync('npx cap sync android', { stdio: 'inherit', env });
