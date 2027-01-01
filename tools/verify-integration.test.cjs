const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { prepareWorkspace } = require('./verify-integration.cjs');

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'marks-setup-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const shellRoot = path.join(dir, 'shell');
  fs.mkdirSync(shellRoot);
  const cacheRoot = path.join(dir, 'cache');
  const state = new Map();
  const calls = [];
  const options = {
    cacheRoot, shellRoot,
    repositories: { balda: 'test:balda', 'manuscript-cards': 'test:cards' },
    baselines: [{ directory: 'balda', repository: 'balda', sha: 'b'.repeat(40) }],
    git(args, cwd) {
      calls.push({ args, cwd });
      const [command] = args;
      if (command === 'clone') {
        const destination = args.at(-1);
        fs.mkdirSync(path.join(destination, '.git'), { recursive: true });
        state.set(destination, { url: args.at(-2), head: '', fetched: '', dirty: false });
        return '';
      }
      if (command === 'rev-parse' && cwd === shellRoot) return 'a'.repeat(40);
      const repo = state.get(cwd);
      if (!repo) throw new Error('Unknown checkout');
      if (command === 'remote') return repo.url;
      if (command === 'status') return repo.dirty ? ' M file' : '';
      if (command === 'fetch') {
        repo.fetched = args.at(-1) === 'main' ? (repo.url === 'test:balda' ? current.balda : current.cards) : args.at(-1);
        return '';
      }
      if (command === 'checkout') { repo.head = repo.fetched; return ''; }
      if (command === 'rev-parse') return repo.head;
      throw new Error(`Unexpected command: ${command}`);
    },
  };
  const current = { balda: 'c'.repeat(40), cards: 'd'.repeat(40) };
  return { dir, options, state, calls, current };
}

test('initial setup and later fetch use current main and preserve pinned baselines', t => {
  const f = fixture(t);
  const first = prepareWorkspace(f.options);
  assert.equal(first.balda, 'c'.repeat(40));
  assert.equal(first['baseline/balda'], 'b'.repeat(40));
  const clones = f.calls.filter(c => c.args[0] === 'clone').length;
  f.current.balda = 'e'.repeat(40);
  const second = prepareWorkspace(f.options);
  assert.equal(second.balda, 'e'.repeat(40));
  assert.equal(second['baseline/balda'], 'b'.repeat(40));
  assert.equal(f.calls.filter(c => c.args[0] === 'clone').length, clones);
  assert.equal(fs.existsSync(path.join(f.options.cacheRoot, 'marks-apps')), false);
});

test('refuses dirty or unexpected cached repositories', t => {
  const f = fixture(t);
  prepareWorkspace(f.options);
  const repo = f.state.get(path.join(f.options.cacheRoot, 'balda'));
  repo.dirty = true;
  assert.throws(() => prepareWorkspace(f.options), /Dirty cache/);
  repo.dirty = false;
  repo.url = 'unexpected';
  assert.throws(() => prepareWorkspace(f.options), /Unexpected origin/);
});

test('refuses unmanaged caches and overlapping paths', t => {
  const f = fixture(t);
  fs.mkdirSync(f.options.cacheRoot);
  fs.writeFileSync(path.join(f.options.cacheRoot, 'keep'), 'data');
  assert.throws(() => prepareWorkspace(f.options), /unmanaged cache/);
  assert.equal(fs.readFileSync(path.join(f.options.cacheRoot, 'keep'), 'utf8'), 'data');
  assert.throws(() => prepareWorkspace({ ...f.options, cacheRoot: f.options.shellRoot }), /separate/);
  assert.throws(() => prepareWorkspace({ ...f.options, cacheRoot: path.join(f.options.shellRoot, 'cache') }), /separate/);
});

test('rejects a baseline that resolves to a different commit', t => {
  const f = fixture(t);
  const original = f.options.git;
  f.options.git = (args, cwd) => args[0] === 'rev-parse' && cwd?.includes('test-fixtures') ? 'f'.repeat(40) : original(args, cwd);
  assert.throws(() => prepareWorkspace(f.options), /Unexpected commit/);
});
