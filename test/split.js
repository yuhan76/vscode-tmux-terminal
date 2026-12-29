'use strict';

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');

function split(keys) {
  const output = execFileSync('tmux', [
    '-L', `split-test-${process.pid}`, '-f', path.resolve(__dirname, '../tmux.conf'),
    '-C', 'new-session', '-x', '122', '-y', '38', 'sleep 10'
  ], {
    encoding: 'utf8',
    input: [
      'set-option default-command "sleep 10"',
      ...keys.map(key => `send-keys -K C-b '${key}'`),
      "list-panes -F 'size #{pane_width}x#{pane_height}'",
      'kill-server', ''
    ].join('\n')
  });
  assert.doesNotMatch(output, /^%error/m);
  return Array.from(output.matchAll(/^size (.+)$/gm), match => match[1]);
}

assert.deepEqual(split(['%', '%']), ['40x38', '40x38', '40x38']);
assert.deepEqual(split(['"', '"']), ['122x12', '122x12', '122x12']);
assert.deepEqual(split(['%', '"', '"']), ['61x38', '60x12', '60x12', '60x12']);
