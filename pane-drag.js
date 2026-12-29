'use strict';

// The cell nearest an edge wins. The middle half of both axes swaps panes.
function dropZone(x, y, pane) {
  const dx = 2 * (x - pane.x) + 1 - pane.w;
  const dy = 2 * (y - pane.y) + 1 - pane.h;
  if (2 * Math.abs(dx) < pane.w && 2 * Math.abs(dy) < pane.h) return 'swap';
  if (Math.abs(dx) * pane.h > Math.abs(dy) * pane.w) return dx < 0 ? 'left' : 'right';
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

// The overlay follows the macOS pointer. Only tmux decides where the drop lands.
function dropRect(pane, zone) {
  const { x, y, w, h } = pane;
  if (zone === 'left' || zone === 'right') {
    return { x: zone === 'left' ? x : x + w / 2, y, w: w / 2, h };
  }
  if (zone === 'top' || zone === 'bottom') {
    return { x, y: zone === 'top' ? y : y + h / 2, w, h: h / 2 };
  }
  return { x, y, w, h };
}

function targetAt(panes, x, y) {
  return panes.find(p => x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h);
}

function preview(panes, src, socket, tmux, cw, ch) {
  ObjC.import('AppKit');
  const workspace = $.NSWorkspace.sharedWorkspace;
  const front = () => ObjC.unwrap(workspace.frontmostApplication.bundleIdentifier);
  const editor = front();
  if (!/^com\.microsoft\.VSCode(Insiders)?$/i.test(editor) || !($.NSEvent.pressedMouseButtons & 1)) return;
  const app = $.NSApplication.sharedApplication;
  app.setActivationPolicy($.NSApplicationActivationPolicyProhibited);

  function read(...args) {
    const task = $.NSTask.alloc.init;
    const pipe = $.NSPipe.pipe;
    task.launchPath = tmux;
    task.arguments = ['-S', socket, ...args];
    task.standardOutput = pipe;
    task.launch;
    const data = pipe.fileHandleForReading.readDataToEndOfFile;
    return $.NSString.alloc.initWithDataEncoding(data, $.NSUTF8StringEncoding).js;
  }

  function panel(width, height, background) {
    const win = $.NSPanel.alloc.initWithContentRectStyleMaskBackingDefer(
      $.NSMakeRect(0, 0, width, height), $.NSWindowStyleMaskNonactivatingPanel, $.NSBackingStoreBuffered, false);
    win.opaque = false;
    win.backgroundColor = $.NSColor.clearColor;
    win.ignoresMouseEvents = true;
    win.level = $.NSFloatingWindowLevel;
    win.collectionBehavior = $.NSWindowCollectionBehaviorCanJoinAllSpaces | $.NSWindowCollectionBehaviorFullScreenAuxiliary;
    const box = $.NSBox.alloc.initWithFrame(win.contentView.bounds);
    box.boxType = $.NSBoxCustom;
    box.fillColor = background;
    box.cornerRadius = 9;
    box.borderColor = $.NSColor.systemBlueColor;
    box.borderWidth = 2;
    box.autoresizingMask = $.NSViewWidthSizable | $.NSViewHeightSizable;
    win.contentView.addSubview(box);
    return win;
  }

  const region = panel(1, 1, $.NSColor.systemBlueColor.colorWithAlphaComponent(0.24));
  const width = Math.min(320, Math.max(160, Math.round(src.w * cw * 0.55)));
  const height = Math.min(190, Math.max(90, Math.round(src.h * ch * 0.55)));
  const ghost = panel(width, height, $.NSColor.colorWithWhiteAlpha(0.09, 0.92));
  ghost.hasShadow = true;
  ghost.level = $.NSFloatingWindowLevel + 1;
  // Capture only this pane's visible text. Never put terminal output in argv or on disk.
  const text = read('capture-pane', '-p', '-t', src.I).trimEnd().split('\n');
  const title = $.NSTextField.labelWithString('Moving');
  title.font = $.NSFont.boldSystemFontOfSize(12);
  title.textColor = $.NSColor.whiteColor;
  title.frame = $.NSMakeRect(10, height - 25, width - 20, 17);
  ghost.contentView.addSubview(title);
  const body = $.NSTextField.labelWithString(text.slice(-Math.floor((height - 36) / 11)).join('\n'));
  body.font = $.NSFont.monospacedSystemFontOfSizeWeight(9, 0);
  body.textColor = $.NSColor.colorWithWhiteAlpha(1, 0.84);
  body.lineBreakMode = $.NSLineBreakByClipping;
  body.maximumNumberOfLines = 0;
  body.frame = $.NSMakeRect(10, 6, width - 20, height - 36);
  ghost.contentView.addSubview(body);
  // Poll tmux only for the drop region. Pointer movement uses the macOS event loop.
  let nextCheck = 0;
  const deadline = Date.now() + 15000;
  while (($.NSEvent.pressedMouseButtons & 1) && Date.now() < deadline) {
    if (Date.now() >= nextCheck) {
      const state = read('display-message', '-p', '-t', src.I, '#{pane_mode} #{@drop-x} #{@drop-y}').trim().split(' ');
      if (state[0] !== 'panes-mode' || front() !== editor) break;
      const x = Number(state[1]), y = Number(state[2]);
      const target = targetAt(panes, x, y);
      if (target && cw > 0 && ch > 0) {
        const zone = dropZone(x, y, target);
        const r = dropRect(target, zone);
        const mouse = $.NSEvent.mouseLocation;
        const left = mouse.x + (r.x - x - 0.5) * cw;
        const bottom = mouse.y - (r.y + r.h - y - 0.5) * ch;
        region.setFrameDisplay($.NSMakeRect(left, bottom, r.w * cw, r.h * ch), true);
        region.orderFrontRegardless;
        title.stringValue = { swap: '↔  Swap', left: '←  Move left', right: '→  Move right', top: '↑  Move above', bottom: '↓  Move below' }[zone];
      } else {
        region.orderOut(null);
        title.stringValue = 'Moving';
      }
      nextCheck = Date.now() + 55;
    }
    const mouse = $.NSEvent.mouseLocation;
    ghost.setFrameOrigin($.NSMakePoint(mouse.x - width / 2, mouse.y - height + 16));
    if (!ghost.isVisible) ghost.orderFrontRegardless;
    $.NSRunLoop.currentRunLoop.runUntilDate($.NSDate.dateWithTimeIntervalSinceNow(0.014));
  }
  ghost.orderOut(null);
  region.orderOut(null);
}

function run([raw, source, action, value, tmux, cw, ch]) {
  const layout = JSON.parse(raw);
  const root = layout.L;
  if (layout.V !== 2 || !root.c) return '';
  if (action === 'close') {
    afterClose(JSON.parse(value).L, root);
    return JSON.stringify(layout);
  }
  const panes = [];
  let src, group;
  function find(cell, parent) {
    if (cell.c) cell.c.forEach(child => find(child, cell));
    else if (cell.I === source) {
      src = cell;
      group = parent;
    } else if (cell.z === undefined) panes.push(cell);
  }
  find(root);
  if (!src || !src.a || src.z !== undefined) return '';
  if (action === 'preview') {
    preview(panes, src, value, tmux, Number(cw), Number(ch));
    return '';
  }
  // Splits have no mouse coordinates. Only equalize the new pane's parent.
  if (action === undefined) {
    equalize(group);
    return JSON.stringify(layout);
  }
  const x = Number(action), y = Number(value);
  const dst = targetAt(panes, x, y);
  if (!dst) return '';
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
