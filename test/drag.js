'use strict';

const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { setTimeout: pause } = require('node:timers/promises');
const vm = require('node:vm');

// Exercise the same geometry as the macOS overlay without opening any windows.
const script = readFileSync(path.resolve(__dirname, '../pane-drag.js'), 'utf8');
const { dropRect, dropZone } = vm.runInNewContext(script + '\n({ dropRect, dropZone })');
const target = { x: 30, y: 8, w: 40, h: 20 };
for (const [x, y, expected] of [
  [30, 18, [30, 8, 20, 20]], [69, 18, [50, 8, 20, 20]],
  [50, 8, [30, 8, 40, 10]], [50, 27, [30, 18, 40, 10]],
  [50, 18, [30, 8, 40, 20]]
]) {
  const rect = dropRect(target, dropZone(x, y, target));
  assert.deepEqual([rect.x, rect.y, rect.w, rect.h], expected);
}

// A second tmux supplies a real TTY to the client under test, including SGR mouse input.
const socket = `tmux-drag-${process.pid}`;
const terminal = name => (...args) =>
  execFileSync('tmux', ['-L', name, ...args], { encoding: 'utf8' }).trimEnd();
const tmux = terminal(socket);
const tty = terminal(socket + '-tty');
const send = text => tty('send-keys', '-l', text);
const panes = () => tmux('list-panes', '-F',
  '{"id":"#{pane_id}","pid":#{pane_pid},"x":#{pane_left},"y":#{pane_top},"w":#{pane_width},"h":#{pane_height},"active":#{pane_active}}'
).split('\n').map(line => JSON.parse(line));

async function until(check, message) {
  for (let i = 0; i < 80; i++) {
    if (check()) return;
    await pause(20);
  }
  assert.fail(message + ': ' + JSON.stringify(panes()));
}

async function test() {
  tmux('-f', path.resolve(__dirname, '../tmux.conf'), 'new-session', '-d', '-x', '122', '-y', '30', 'sleep 60');
  if (!tmux('display', '-p', '#{window_layout}').startsWith('{')) {
    console.log('Skipping drag preview on tmux before 3.8');
    return;
  }
  assert.ok(tmux('show', '-gqv', '@drag-script').endsWith('/pane-drag.js'));
  tmux('split-window', '-h', 'sleep 60');
  tmux('split-window', '-h', 'sleep 60');
  tmux('select-layout', '-E');
  const original = panes();
  const layout = tmux('display-message', '-p', '#{window_layout}');
  tty('-f', '/dev/null', 'new-session', '-d', '-x', '122', '-y', '31',
    'env', '-u', 'TMUX', 'TERM=xterm-256color', 'tmux', '-L', socket, 'attach');
  await until(() => tmux('list-clients'), 'client did not attach');

  for (const [x, y, action, expected] of [
    [1, 15, 'Left', [0, 0, 40, 30]], [40, 15, 'Right', [41, 0, 40, 30]],
    [20, 1, 'Top', [0, 0, 61, 15]], [20, 30, 'Bottom', [0, 16, 61, 14]],
    [20, 15, 'Swap', [0, 0, 40, 30]]
  ]) {
    tmux('select-layout', layout);
    send(`\x1b[<0;95;10M\x1b[<32;90;10M\x1b[<32;${x};${y}M`);
    await until(() => tty('capture-pane', '-p').includes(action), 'missing drag target ' + action);
    send(`\x1b[<0;${x};${y}m`);
    await until(() => panes()[2].x !== 82 && !tmux('display', '-p', '#{pane_mode}'), 'drop failed');
    const result = panes();
    const moved = result[2];
    assert.deepEqual([moved.x, moved.y, moved.w, moved.h], expected);
    assert.equal(moved.active, 1);
    assert.deepEqual(result.map(p => p.pid), original.map(p => p.pid));
    if (x === 20 && y === 15) assert.equal(result[0].x, 82, 'center swaps');
  }

  tmux('select-layout', layout);
  send('\x1b[<0;95;10M\x1b[<32;90;10M\x1b[<32;20;15M');
  await until(() => tty('capture-pane', '-p').includes('Swap'), 'missing drag target');
  const start = tty('capture-pane', '-p').indexOf('Swap');
  send('\x1b[<32;28;15M');
  await until(() => tty('capture-pane', '-p').indexOf('Swap') === start + 8, 'preview did not follow pointer');
  send('\x1b[<32;28;1M');
  await until(() => tty('capture-pane', '-p').includes('Top'), 'preview did not change direction');
  send('\x1b');
  await until(() => !tmux('display', '-p', '#{pane_mode}'), 'Escape did not cancel');
  send('\x1b[<0;28;1m');
  await pause(150);
  assert.deepEqual(panes(), original);

  // A divider is not a drop target.
  send('\x1b[<0;95;10M\x1b[<32;90;10M\x1b[<32;41;10M\x1b[<0;41;10m');
  await pause(200);
  assert.deepEqual(panes(), original);

  // A fast drag, then move the bottom pane back to a column, without a reset.
  send('\x1b[<0;95;10M\x1b[<32;20;28M\x1b[<0;20;28m');
  await until(() => panes()[2].y === 16, 'fast drag failed');
  send('\x1b[<0;20;26M\x1b[<32;25;26M\x1b[<32;2;10M\x1b[<0;2;10m');
  await until(() => panes()[2].w === 40 && panes()[2].x === 0, 'nested split did not merge');
  assert.deepEqual(panes().map(p => p.x), [41, 82, 0]);

  // Dragging an inactive pane also focuses it.
  send('\x1b[<0;58;12M\x1b[<32;65;12M\x1b[<32;105;14M\x1b[<0;105;14m');
  await until(() => panes()[0].x === 82 && !tmux('display', '-p', '#{pane_mode}'), 'inactive source did not move');
  assert.deepEqual(panes().map(p => p.x), [82, 41, 0]);
  assert.equal(panes()[0].active, 1);

  send('\x1b[<0;41;10M\x1b[<32;45;10M\x1b[<0;45;10m');
  await until(() => panes()[2].w === 44, 'plain border drag did not resize');
  send('\x1b[<8;3;6M\x1b[<40;10;6M');
  await until(() => tmux('display', '-p', '#{pane_mode}') === 'copy-mode', 'Option selection did not start');
  send('\x1b[<8;10;6m');

  // Close a column after dragging, then exit a shell in an unfocused group.
  tmux('select-layout', layout);
  send('\x02X');
  await until(() => panes().map(p => p.w).join() === '61,60', 'close did not equalize columns');
  tmux('resize-pane', '-t', '%0', '-x', '75');
  tmux('split-window', '-v', '-t', '%1', 'sleep 60');
  const shell = tmux('split-window', '-v', '-P', '-F', '#{pane_id}', '-e', 'PS1=ready>', '/bin/zsh', '-f');
  tmux('select-layout', '-E');
  tmux('select-pane', '-t', '%0');
  await until(() => tmux('capture-pane', '-pt', shell).includes('ready>'), 'zsh did not start');
  tmux('send-keys', '-t', shell, 'exit', 'Enter');
  await until(() => panes().map(p => p.h).join() === '30,15,14', 'exit did not equalize rows');
  assert.deepEqual(panes().map(p => p.w), [75, 46, 46]);
  assert.equal(panes()[0].active, 1);

  tmux('split-window', '-h', 'sleep 60');
  tmux('split-window', '-h', 'sleep 60');
  send('\x02X\x02X');
  await until(() => panes().map(p => p.w).join() === '61,60,60', 'rapid closes missed a nested column');

  tmux('kill-pane', '-a');
  send('\x1b[<0;3;6M\x1b[<32;10;6M');
  await until(() => tmux('display', '-p', '#{pane_mode}') === 'copy-mode', 'single-pane text selection failed');
  send('\x1b[<0;10;6m');
}

test().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => {
  for (const name of [socket, socket + '-tty']) spawnSync('tmux', ['-L', name, 'kill-server']);
});
