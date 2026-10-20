# Tmux Terminal 官网

极简静态官网：VS Code 终端分屏循环动图、Marketplace 下载按钮。页面首次打开默认使用暗色主题，用户切换后会保存偏好，刷新页面恢复上次选择，可通过顶部 Apple 标志右侧的太阳／月亮图标切换主题。浅色采用暖灰与鼠尾草绿，暗色采用炭灰与雾绿；标题、VS Code 面板和下载按钮同步换色。

## 本地预览

在本目录执行 `python3 -m http.server 4173 --directory dist`，打开 http://localhost:4173。

## 自适应显示

页面按窗口宽高等比缩放，桌面和竖屏分别使用固定比例布局。标题、面板、按钮和署名始终完整显示在一屏内，不出现页面滚动条。

## 部署

`dist/` 可以直接部署到任意静态网站托管服务，无需安装依赖或构建。

## 资源

- `dist/assets/terminal-demo.svg`：左侧 nuclear-launch-control 项目文件目录、中间紧凑的 console.ts 代码区、右侧占据 60% 宽度的 tmux 终端的界面演示。终端左列为执行任务的 Codex，右上为 `git status`，第二列下方为持续滚动日志的 Shell 脚本；第三列上方为 curl 接口健康检查 JSON，下方为 btop 资源和进程监控。属于示意动画，并非实机录屏。
- `dist/assets/terminal-poster.svg`：系统开启减少动态效果时使用的静态版本。
- `dist/assets/split-title.svg`：图标先出现、Split～逐字显示、先左右分裂，再将左右两列终端和文字同步上下分裂，形成四个小终端，间隙显示淡色窗口分隔线，停留 2 秒后循环；减少动态效果时使用静态版本。
- `design/build-title.py`：重新生成标题动画与静态版本。
- `dist/theme.js`：浅／暗主题切换与偏好保存，首次打开默认暗色。
- `design/theme_assets.py`：两套 SVG 配色，统一输出浅色／暗色动画与静态版本。
- `design/build-demo.py`：重新生成动态 SVG 与静态封面。

网页文件与插件本体独立，未修改插件功能、版本或打包列表。
