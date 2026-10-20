# Tmux Terminal

Use tmux panes in the VS Code integrated terminal on macOS. Each pane runs zsh, and you can click a pane to focus it.

## Preview

![Tmux Terminal with multiple panes running Codex, Claude Code, and zsh](https://i.postimg.cc/cLVwfT09/terminal-preview.png)

## Setup

Requires VS Code 1.139 or later and Homebrew. After installing the extension, open a new VS Code terminal to start tmux. On first activation, the extension selects its terminal profile as the default and adds the shortcuts below to your VS Code user keybindings. Those shortcuts still work as usual outside the terminal.

If you later choose another default terminal profile, the extension respects your choice. Run **Tmux Terminal: Use as Default Terminal** to switch back. When you first open a tmux terminal, the extension checks for tmux and, if needed, runs `brew install --no-ask tmux` without an installation confirmation prompt. Progress appears in a VS Code notification; installation errors appear in **Output → Tmux Terminal**.

The terminal stays wherever you have placed the VS Code terminal view. If task and debug terminal shells have not been configured, the extension sets them to zsh.

| Shortcut | Action |
| --- | --- |
| `⌘D` | Split left and right |
| `⌘⇧D` | Split top and bottom |
| `⌘⌥` + arrow key | Focus the pane in that direction |
| `⌘W` | Close the current pane immediately |
| `⇧Enter` | Insert a newline in zsh, Codex, and Coco input |

These shortcuts apply on macOS when this extension is the default terminal profile and the terminal has focus. `⇧Enter` inserts a literal newline in zsh and sends `Alt+Enter` to other programs. If a program uses custom keybindings, configure `Alt+Enter` to insert a newline there. `⌘W` terminates the process running in the current pane.

Each new VS Code terminal starts a separate tmux session. The extension uses the `vscode-integrated` tmux socket and does not change your iTerm2 configuration.

## Buy me a coffee / 请我喝杯咖啡

If Tmux Terminal makes your work a little smoother, you can buy me a coffee. Thank you for your support! ☕

如果 Tmux Terminal 让你用终端更顺手，欢迎请我喝杯咖啡。感谢你的支持！☕

<img src="https://i.postimg.cc/rmD49TX4/coffee-qr.png" alt="Coffee donation QR code / 咖啡打赏二维码" width="280">
