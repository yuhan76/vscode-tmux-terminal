'use strict';

const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const path = require('node:path');

async function split(keys) {
  const client = promisify(execFile)('tmux', [
    '-L', `split-test-${process.pid}`, '-f', path.resolve(__dirname, '../tmux.conf'),
    '-C', 'new-session', '-x', '122', '-y', '38', 'sleep 10'
  ], { timeout: 10000 });
  // Keep control mode connected until the last run-shell completes.
  client.child.stdin.write([
    "if-shell -F '#{@drag-script}' { refresh-client -f new-layouts }",
    'set-option default-command "sleep 10"',
    ...keys.map(key => `send-keys -K C-b '${key}'`),
    "list-panes -F 'size #{pane_width}x#{pane_height}'",
    'kill-server', ''
  ].join('\n'));
  const { stdout } = await client;
  assert.doesNotMatch(stdout, /^%error/m);
  return Array.from(stdout.matchAll(/^size (.+)$/gm), match => match[1]);
}

async function test() {
  assert.deepEqual(await split(['%', '%']), ['40x38', '40x38', '40x38']);
  assert.deepEqual(await split(['"', '"']), ['122x12', '122x12', '122x12']);
  assert.deepEqual(await split(['%', '"', '"']), ['61x38', '60x12', '60x12', '60x12']);
  // A nested sibling occupies one column or row in the group being split.
  assert.deepEqual(await split(['%', '"', 'Left', '%']), ['40x38', '40x38', '40x19', '40x18']);
  assert.deepEqual(await split(['"', '%', 'Up', '"']), ['122x12', '122x12', '61x12', '60x12']);
  assert.deepEqual(await split(['%', '"', '%', 'Left', 'Left', '%']),
    ['40x38', '40x38', '40x19', '20x18', '19x18']);
}

test().catch(error => { console.error(error); process.exitCode = 1; });
