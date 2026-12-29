'use strict';

// The cell nearest an edge wins. The middle half of both axes swaps panes.
function dropZone(x, y, pane) {
  const dx = (2 * (x - pane.x) + 1) / pane.w - 1;
  const dy = (2 * (y - pane.y) + 1) / pane.h - 1;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 0.5) return 'swap';
  if (Math.abs(dx) > Math.abs(dy)) return dx < 0 ? 'left' : 'right';
  return dy < 0 ? 'top' : 'bottom';
}

// tmux 3.8's JSON layout keeps pane indexes and processes intact. Only resize
// groups that gained/lost a pane or whose available space changed.
function arrange(cell, x, y, w, h, changed) {
  if (w < 1 || h < 1) throw new Error('Not enough space to move this pane');
  const horizontal = cell.t === 'h';
  const resize = changed.has(cell) || (horizontal ? w !== cell.w : h !== cell.h);
  Object.assign(cell, { x, y, w, h });
  if (!cell.c) return;
  const count = cell.c.length;
  const space = (horizontal ? w : h) - count + 1;
  for (let i = 0; i < count; i++) {
    const child = cell.c[i];
    const size = Math.floor(space / count) + (i < space % count ? 1 : 0);
    const cw = horizontal ? (resize ? size : child.w) : w;
    const ch = horizontal ? h : (resize ? size : child.h);
    arrange(child, x, y, cw, ch, changed);
    if (horizontal) x += cw + 1;
    else y += ch + 1;
  }
}

// Collapse the gap at the source and merge adjacent splits on the same axis.
function move(cell, src, dst, zone, changed) {
  if (cell === src) return null;
  if (cell === dst) {
    const horizontal = zone === 'left' || zone === 'right';
    const before = zone === 'left' || zone === 'top';
    const split = { t: horizontal ? 'h' : 'v', w: dst.w, h: dst.h, c: before ? [src, dst] : [dst, src] };
    changed.add(split);
    return split;
  }
  if (!cell.c) return cell;
  const children = [];
  for (const child of cell.c) {
    const next = move(child, src, dst, zone, changed);
    if (!next) changed.add(cell);
    else if (next.t === cell.t) {
      children.push(...next.c);
      changed.add(cell);
    } else children.push(next);
  }
  if (children.length === 1) return children[0];
  cell.c = children;
  return cell;
}

function equalize(group) {
  arrange(group, group.x, group.y, group.w, group.h, new Set([group]));
}

// A two-pane group collapses when one exits. Its parent keeps the same slots.
function afterClose(previous, current) {
  if (!current.c || previous.t !== current.t) return;
  if (previous.c.length > current.c.length) equalize(current);
  else if (previous.c.length === current.c.length) {
    current.c.forEach((child, i) => afterClose(previous.c[i], child));
  }
}

// Invoked by macOS osascript. Only layout metadata crosses the process boundary.
function run([raw, source, action, value]) {
  const layout = JSON.parse(raw);
  const root = layout.L;
  if (layout.V !== 2 || !root.c) return '';
  if (action === 'close') {
    afterClose(JSON.parse(value).L, root);
    return JSON.stringify(layout);
  }
  const x = Number(action), y = Number(value);
  let src, dst, group;
  function find(cell, parent) {
    if (cell.c) cell.c.forEach(child => find(child, cell));
    else if (cell.I === source) {
      src = cell;
      group = parent;
    } else if (x >= cell.x && x < cell.x + cell.w && y >= cell.y && y < cell.y + cell.h) dst = cell;
  }
  find(root);
  if (!src || !src.a || src.z !== undefined) return '';
  // Splits have no mouse coordinates. Only equalize the new pane's parent.
  if (action === undefined) {
    equalize(group);
    return JSON.stringify(layout);
  }
  if (!dst || dst.z !== undefined) return '';
  const zone = dropZone(x, y, dst);
  if (zone === 'swap') {
    for (const key of ['i', 'I', 'a', 'l']) [src[key], dst[key]] = [dst[key], src[key]];
  } else {
    const changed = new Set();
    layout.L = move(root, src, dst, zone, changed);
    arrange(layout.L, 0, 0, root.w, root.h, changed);
  }
  return JSON.stringify(layout);
}
