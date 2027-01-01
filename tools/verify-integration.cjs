// Prepare a managed Git workspace and run the cross-application acceptance suite.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

const REPOSITORIES = {
  balda: 'https://github.com/atopdotcom/balda.git',
  'manuscript-cards': 'https://github.com/atopdotcom/manuscript-cards.git',
};
const BASELINES = [
  { directory: 'balda', repository: 'balda', sha: '4187de22d58e597e038871585e199107a1d14a2f' },
  { directory: 'card-editor', repository: 'manuscript-cards', sha: '76be9f9e2c867fc2f034acbb2c515901ffb4ddcc' },
];
const MARKER = '.marks-apps-integration-cache';
const MARKER_VALUE = 'marks-apps integration cache v1\n';

function runGit(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function prepareWorkspace({ cacheRoot, shellRoot, repositories = REPOSITORIES, baselines = BASELINES, git = runGit }) {
  cacheRoot = path.resolve(cacheRoot);
  shellRoot = fs.realpathSync(shellRoot);
  const relative = path.relative(cacheRoot, shellRoot);
  const reverse = path.relative(shellRoot, cacheRoot);
  const inside = r => !r || (!r.startsWith('..' + path.sep) && r !== '..' && !path.isAbsolute(r));
  if (inside(relative) || inside(reverse)) {
    throw new Error('The cache must be separate from the shell checkout');
  }
  fs.mkdirSync(cacheRoot, { recursive: true });
  const marker = path.join(cacheRoot, MARKER);
  if (!fs.existsSync(marker)) {
    if (fs.readdirSync(cacheRoot).length) throw new Error('Refusing to use a nonempty unmanaged cache');
    fs.writeFileSync(marker, MARKER_VALUE, { flag: 'wx' });
  } else if (fs.readFileSync(marker, 'utf8') !== MARKER_VALUE) {
    throw new Error('Unrecognized integration cache marker');
  }
  function checkout(directory, url, ref, pinned) {
    fs.mkdirSync(path.dirname(directory), { recursive: true });
    const exists = fs.existsSync(directory);
    if (exists) {
      if (!fs.existsSync(path.join(directory, '.git'))) throw new Error(`Not a Git checkout: ${directory}`);
      if (git(['remote', 'get-url', 'origin'], directory) !== url) throw new Error(`Unexpected origin: ${directory}`);
      if (git(['status', '--porcelain', '--untracked-files=all'], directory)) throw new Error(`Dirty cache checkout: ${directory}`);
    } else {
      git(['clone', '--depth', '1', '--no-checkout', '--branch', 'main', url, directory]);
    }
    git(['fetch', '--depth', '1', 'origin', ref], directory);
    git(['checkout', '--detach', 'FETCH_HEAD'], directory);
    const sha = git(['rev-parse', 'HEAD'], directory);
    if (!/^[0-9a-f]{40}$/.test(sha) || (pinned && sha !== ref)) throw new Error(`Unexpected commit at ${directory}: ${sha}`);
    return sha;
  }

  const revisions = { 'marks-apps': git(['rev-parse', 'HEAD'], shellRoot) };
  for (const [name, url] of Object.entries(repositories)) {
    revisions[name] = checkout(path.join(cacheRoot, name), url, 'main', false);
  }
  for (const baseline of baselines) {
    const url = repositories[baseline.repository];
    if (!url || !/^[0-9a-f]{40}$/.test(baseline.sha)) throw new Error('Invalid baseline definition');
    revisions[`baseline/${baseline.directory}`] = checkout(
      path.join(cacheRoot, 'test-fixtures', 'baseline', baseline.directory), url, baseline.sha, true,
    );
  }
  return revisions;
}

function chromiumPath() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  return [
    '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].find(p => fs.existsSync(p));
}

function main() {
  const shellRoot = path.resolve(__dirname, '..');
  const cacheRoot = path.resolve(process.env.MARKS_APPS_TEST_CACHE || path.join(os.tmpdir(), 'marks-apps-integration-v1'));
  const chrome = chromiumPath();
  if (!chrome || !fs.existsSync(chrome)) throw new Error('Set CHROMIUM_PATH to an installed Chromium executable');
  const revisions = prepareWorkspace({ cacheRoot, shellRoot });
  console.log('Integration revisions:', JSON.stringify(revisions, null, 2));
  const env = { ...process.env, MARKS_APPS_TEST_ROOT: cacheRoot, MARKS_APPS_SOURCE_ROOT: shellRoot, CHROMIUM_PATH: chrome };
  for (const args of [['--test', 'core.test.cjs'], ['browser-test.cjs']]) {
    const result = spawnSync(process.execPath, args, { cwd: shellRoot, env, stdio: 'inherit' });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error(`${args.join(' ')} failed with exit ${result.status}`);
  }
}

module.exports = { prepareWorkspace, REPOSITORIES, BASELINES };
if (require.main === module) {
  try { main(); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
