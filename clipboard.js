'use strict';

const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');

const run = promisify(execFile);
const script = `
ObjC.import('AppKit');
function run(argv) {
  const image = $.NSImage.alloc.initWithPasteboard($.NSPasteboard.generalPasteboard);
  if (image.isNil()) return '';
  const bitmap = $.NSBitmapImageRep.alloc.initWithData(image.TIFFRepresentation);
  if (bitmap.isNil()) throw new Error('Could not decode clipboard image');
  const png = bitmap.representationUsingTypeProperties($.NSBitmapImageFileTypePNG, $({}));
  if (png.isNil() || !png.writeToFileAtomically(argv[0], true)) throw new Error('Could not save clipboard image');
  return 'image';
}`;

async function saveClipboardImage() {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'tmux-terminal-paste-'));
  const file = path.join(directory, 'image.png');
  let saved = false;
  try {
    const { stdout } = await run('/usr/bin/osascript', ['-l', 'JavaScript', '-e', script, file], { timeout: 10000 });
    saved = stdout.trim() === 'image';
    // Keep successful pastes available for agents that read attachments later.
    return saved ? file : undefined;
  } finally {
    if (!saved) await fs.rm(directory, { recursive: true, force: true });
  }
}

async function paste(vscode) {
  const terminal = vscode.window.activeTerminal;
  if (!terminal) return;
  try {
    const file = await saveClipboardImage();
    if (file) {
      if (vscode.window.activeTerminal !== terminal) return;
      // A paste event lets agent CLIs recognize the path as an image attachment.
      terminal.sendText(`\x1b[200~'${file.replace(/'/g, "'\\''")}'\x1b[201~`, false);
      return;
    }
  } catch (error) {
    vscode.window.showWarningMessage(`Tmux Terminal could not paste an image: ${error.stderr?.trim() || error.message}`);
  }
  if (vscode.window.activeTerminal === terminal) {
    await vscode.commands.executeCommand('workbench.action.terminal.paste');
  }
}

module.exports = { paste, saveClipboardImage };
