"""Build a self-contained SVG demo: Explorer + editor + wide right-side tmux."""
from pathlib import Path
from theme_assets import write_themed
from html import escape
import re

OUT = Path(__file__).resolve().parents[1] / 'dist' / 'assets'
W, H = 1440, 810
TERMINAL_X = int(W * 0.4)


def text(x, y, value, fill='#b4bbc5', size=13, extra=''):
    return f'<text x="{x}" y="{y}" fill="{fill}" font-size="{size}" {extra}>{escape(value)}</text>'


def rect(x, y, width, height, fill, extra=''):
    return f'<rect x="{x}" y="{y}" width="{width}" height="{height}" fill="{fill}" {extra}/>'


def syntax_line(x, y, line):
    parts = []
    for token in re.split(r"('(?:[^'\\]|\\.)*'|//.*|\b(?:import|from|type|async|await|true|const|function|return|for|of|if|try|catch|undefined)\b)", line):
        color = '#ce9178' if token.startswith("'") else '#6a9955' if token.startswith('//') else '#c586c0' if token in ('import', 'from', 'type', 'async', 'await', 'function', 'return', 'for', 'of', 'if', 'try', 'catch') else '#569cd6' if token in ('const', 'true', 'undefined') else '#c6cdd5'
        parts.append(f'<tspan fill="{color}">{escape(token)}</tspan>')
    return f'<text x="{x}" y="{y}" font-size="12.5" xml:space="preserve">'+''.join(parts)+'</text>'


def scene(animated=True):
    s = ['<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="810" viewBox="0 0 1440 810" role="img" aria-labelledby="title desc">',
         '<title id="title">VS Code：代码编辑与 tmux 多终端协作</title>',
         '<desc id="desc">左侧文件目录，中间打开 console.ts 代码文件。右侧占据 60% 宽度的终端左列为执行任务的 Codex，第二列上方显示 git status，下方运行 Shell 脚本并持续滚动日志，第三列上方使用 curl 查看本地健康检查 JSON，下方使用 btop 显示资源和进程状态。界面为示意动画。</desc>',
         '<defs><clipPath id="window"><rect width="1440" height="810" rx="12"/></clipPath>',
         '<clipPath id="editor"><rect x="224" y="97" width="351" height="668"/></clipPath>',
         '<clipPath id="codex"><rect x="591" y="82" width="292" height="668"/></clipPath>',
         '<clipPath id="git"><rect x="909" y="82" width="244" height="285"/></clipPath>',
         '<clipPath id="logs"><rect x="909" y="449" width="244" height="303"/></clipPath><clipPath id="health"><rect x="1181" y="82" width="244" height="285"/></clipPath><clipPath id="monitor"><rect x="1181" y="390" width="244" height="363"/></clipPath></defs>',
         '<g clip-path="url(#window)" font-family="SFMono-Regular,Consolas,Menlo,monospace">',
         rect(0,0,W,H,'#1e1e1e'),rect(0,0,W,37,'#282828'),
         '<circle cx="19" cy="19" r="5" fill="#ed746b"/><circle cx="36" cy="19" r="5" fill="#e9be5c"/><circle cx="53" cy="19" r="5" fill="#83b66e"/>',
         rect(471,7,500,24,'#202020','rx="5" stroke="#3c3c3c"'),text(523,23,'nuclear-launch-control — Visual Studio Code','#989ca2',11),
         rect(0,37,44,749,'#252526'),rect(44,37,180,749,'#252526'),
         '<g fill="none" stroke="#8b9098" stroke-width="1.5"><path d="M13 58h15v19H13zM18 53h15v19"/><circle cx="21" cy="113" r="8"/><path d="m27 120 6 6M15 157v24m0-16h13v-12"/><circle cx="15" cy="154" r="3"/><circle cx="15" cy="184" r="3"/><circle cx="28" cy="150" r="3"/><rect x="13" y="219" width="19" height="17" rx="2"/></g>',
         '<path stroke="#c6c6c6" stroke-width="2" d="M1 50v35"/>',
         text(60,62,'EXPLORER','#bfc2c8',10),text(57,94,'⌄ NUCLEAR-LAUNCH-CONTROL','#c5c9d0',9),
         text(73,124,'⌄ scripts','#b7bcc4',12),text(88,151,'$','#8cad76',12),text(106,151,'check-console.sh','#b6c7a8',11),
         text(73,180,'⌄ test','#b7bcc4',12),text(88,207,'JS','#cebe7b',10),text(110,207,'console.test.ts','#b7bcc4',11),
         rect(45,223,178,27,'#37373d'),text(73,241,'TS','#cebe7b',10),text(96,241,'console.ts','#d6d9df',11),text(205,241,'M','#d4b46e',10),
         text(73,271,'TS','#cebe7b',10),text(96,271,'telemetry.ts','#b7bcc4',11),
         text(73,300,'{}','#d3b37c',11),text(96,300,'package.json','#b7bcc4',11),text(73,329,'#','#87b7d1',13),text(96,329,'README.md','#b7bcc4',11),
         text(73,358,'≡','#8c929a',12),text(96,358,'console.config.ts','#b7bcc4',11),
         '<path stroke="#383838" d="M44 728h180M44 756h180"/>',text(59,746,'› OUTLINE','#a1a5ad',10),text(59,775,'› TIMELINE','#a1a5ad',10),
         rect(224,37,352,38,'#181818'),rect(224,37,174,38,'#1e1e1e'),text(240,61,'TS','#d4c17b',11),text(266,61,'console.ts','#c9ccd2',12),text(380,61,'×','#999fa7',14),
         '<path stroke="#7ba2c5" d="M224 38h174"/>',text(240,95,'src  ›  console.ts  ›  refreshConsole','#888e97',10),
         '<g clip-path="url(#editor)">']
    code = ["import { readTelemetry } from './api';", "import { renderPanel } from './view';", '', 'type ConsoleState = {', "  environment: 'simulation';", "  connection: 'online' | 'offline';", '  lastUpdated: string;', '  services: ServiceStatus[];', '};', '', 'const consoleConfig = {', "  title: 'Nuclear Launch Control',", "  environment: 'simulation',", '  refreshInterval: 200,', '  showServiceHealth: true,', '  showAuditTrail: true,', '};', '', 'async function refreshConsole() {', '  const snapshot =', '    await readTelemetry();', '', '  const state: ConsoleState = {', "    environment: 'simulation',", '    connection: snapshot.connection,', '    lastUpdated: snapshot.timestamp,', '    services: snapshot.services,', '  };', '', '  renderPanel(state, consoleConfig);', '}', '', 'setInterval(refreshConsole, 200);', 'refreshConsole();']
    s += [rect(225,294,350,220,'#a6c888','opacity=".035"'),'<path stroke="#aec98c" stroke-width="2" d="M226 295v219"/>']
    for i,line in enumerate(code):
        y=123+i*18.6
        s += [text(252,y,str(i+1),'#686c74',11,'text-anchor="end"'),syntax_line(269,y,line)]
    s += ['</g>','<path stroke="#3d3d3d" d="M224 37v749M576 37v749"/>',
          rect(TERMINAL_X,37,864,38,'#252526'),text(595,61,'TERMINAL','#dddddf',11),'<path stroke="#b5c99a" stroke-width="2" d="M595 74h65"/>',text(1250,61,'zsh','#90969e',11),text(1310,62,'＋  ⊞  ⋯','#a2a8af',17),
          '<path stroke="#656565" d="M896 76v690M1168 76v690M896 380h544"/>',
          '<g clip-path="url(#codex)">',text(595,100,'❯ codex','#e0e3e8',13),
          rect(595,121,284,75,'#232323','rx="5" stroke="#3c3c3c"'),text(608,145,'OpenAI Codex','#e4e5e9',15),text(608,168,'model: gpt-5-codex','#a5a9b2',11),text(608,186,'~/nuclear-launch-control','#868d96',11),
          text(595,228,'› Build the control dashboard.','#e3e6ec',13),text(607,249,'Connect telemetry and status views.','#e3e6ec',13),
          text(595,290,'• I’ll build the telemetry dashboard','#bcc4ce',12),text(607,311,'and connect the service status views.','#bcc4ce',12),
          text(595,353,'• Explored','#e1e4e9',12),text(607,376,'Read console.ts, telemetry.ts','#949eaa',11),text(607,399,'Read console.config.ts, api.ts','#949eaa',11),
          text(595,440,'• Edited console.ts +8 −2','#b6cb9c',12),text(607,466,'+ refreshInterval: 200','#a8c38c',11),text(607,488,'+ showServiceHealth: true','#a8c38c',11),
          '<path stroke="#353a40" d="M595 517h284"/>']
    tasks=[('Updating the monitoring dashboard…','Connecting telemetry and service health.'),('Running console checks…','Waiting for the shell task to finish.'),('Reviewing status panel updates…','Checking the simulation environment.')]
    for i,(title,detail) in enumerate(tasks):
        s.append(f'<g opacity="{1 if i==0 else 0}">')
        if animated:
            values=['1;0;0;1','0;1;0;0','0;0;1;0'][i]
            s.append(f'<animate attributeName="opacity" values="{values}" keyTimes="0;0.33;0.66;1" dur="12s" repeatCount="indefinite" calcMode="discrete"/>')
        s += [text(614,553,title,'#cfbd86',12),text(595,578,detail,'#89939f',11),'</g>']
    s.append('<g id="codex-spinner"><path d="M603 541a6 6 0 1 1-6 6" fill="none" stroke="#cfbd86" stroke-width="1.6"/>')
    if animated: s.append('<animateTransform attributeName="transform" type="rotate" from="0 603 547" to="360 603 547" dur="1.6s" repeatCount="indefinite"/>')
    s += ['</g>',rect(595,666,284,43,'#292929','rx="4"'),text(606,692,'› Working on your task…','#7c8793',12),text(595,738,'esc to interrupt','#737d89',10),'</g>',
          '<g clip-path="url(#git)">',text(911,100,'~/nuclear-launch-control','#8fae78',11),text(911,127,'❯ git status','#e0e3e8',13),
          text(911,163,'On branch main','#c2c8d0',12),text(911,187,"Your branch is up to date with",'#89929e',11),text(911,206,"'origin/main'.",'#89929e',11),
          text(911,241,'Changes not staged for commit:','#bbc1c9',11),text(924,266,'modified:   console.ts','#cfac77',11),text(911,299,'Untracked files:','#bbc1c9',11),text(924,324,'scripts/check-console.sh','#a6c48c',11),text(911,355,'❯','#a6c48c',13),'</g>',
          '<g>',text(911,407,'~/nuclear-launch-control','#8fae78',11),text(911,435,'❯ sh scripts/check-console.sh','#e0e3e8',11),'</g>',
          '<g clip-path="url(#logs)"><g id="shell-log-stream">']
    if animated: s.append('<animateTransform attributeName="transform" type="translate" from="0 0" to="0 -360" dur="12s" repeatCount="indefinite"/>')
    logs=[('INFO', 'Loading console configuration'), ('INFO', 'Environment: simulation'), ('PASS', 'Telemetry schema validated'), ('INFO', 'Connecting status feed'), ('PASS', 'Simulation feed connected'), ('INFO', 'Reading service health'), ('PASS', 'Status panel rendered'), ('PASS', 'Audit timeline rendered'), ('INFO', 'Checking dashboard routes'), ('PASS', 'Console route available'), ('INFO', 'Building UI components'), ('PASS', 'TypeScript checks passed'), ('INFO', 'Watching source files…'), ('INFO', 'Change detected: console.ts'), ('INFO', 'Refreshing telemetry view'), ('PASS', 'Health indicators updated'), ('INFO', 'Snapshot saved locally'), ('INFO', 'Running console checks…')]
    for i,(level,message) in enumerate(logs*3 if animated else logs):
        color='#a2c786' if level=='PASS' else '#79a7c6'
        y=467+i*20
        s += [text(911,y,level,color,10),text(948,y,message,'#b4bec9',10)]
    s += ['</g></g>']
    s += extra_column(animated)
    s += [rect(576,766,864,20,'#34432d'),text(591,780,'[0] 0:codex*  1:zsh','#b6d09c',10),text(1359,780,'tmux','#b6d09c',10),
          rect(0,786,1440,24,'#252526'),text(15,802,'⑂ main*','#b5b6bd',10),text(100,802,'✓ 0  ⚠ 0','#8a929c',10),text(1157,802,'Ln 18, Col 31   UTF-8   TypeScript','#969da7',10),'</g></svg>']
    return ''.join(s)


def extra_column(animated):
    s = ['<g clip-path="url(#health)">',
         text(1183,100,'~/nuclear-launch-control','#8fae78',11),
         text(1183,127,'❯ curl -s localhost:8080/health \\','#e0e3e8',10.5),
         text(1183,148,'  | jq .','#e0e3e8',11),
         text(1183,184,'{','#b6bec9',12),
         text(1195,208,'"status": "ok",','#a7c58e',11),
         text(1195,232,'"mode": "simulation",','#a7c58e',11),
         text(1195,256,'"services": 3,','#8fb4d0',11),
         text(1195,280,'"connections": 12,','#8fb4d0',11)]
    for i, latency in enumerate((12,9,15)):
        s.append(f'<g class="health-phase" opacity="{1 if i==0 else 0}">')
        if animated:
            values=['1;0;0;1','0;1;0;0','0;0;1;0'][i]
            s.append(f'<animate attributeName="opacity" values="{values}" keyTimes="0;0.33;0.66;1" dur="12s" repeatCount="indefinite" calcMode="discrete"/>')
        s += [text(1195,304,f'"latency_ms": {latency}','#8fb4d0',11),'</g>']
    s += [text(1183,328,'}','#b6bec9',12),text(1183,354,'HTTP 200  •  application/json','#778593',10),
          '</g><g clip-path="url(#monitor)">',text(1183,407,'~/nuclear-launch-control','#8fae78',11),
          text(1183,435,'❯ btop','#e0e3e8',12),
          rect(1183,454,240,124,'#202326','rx="4" stroke="#41494e"'),
          text(1193,475,'CPU','#8dbacb',11)]
    for i, percentage in enumerate((18,32,24)):
        s.append(f'<g class="cpu-phase" opacity="{1 if i==0 else 0}">')
        if animated:
            values=['1;0;0;1','0;1;0;0','0;0;1;0'][i]
            s.append(f'<animate attributeName="opacity" values="{values}" keyTimes="0;0.33;0.66;1" dur="12s" repeatCount="indefinite" calcMode="discrete"/>')
        s += [text(1344,475,f'{percentage}%','#a5c48c',11),'</g>']
    for i in range(4):
        y=491+i*19
        s += [text(1193,y+7,f'{i+1:02d}','#7f8b98',9),rect(1216,y,167,6,'#303a3e','rx="1"')]
        s.append(f'<rect class="cpu-bar" x="1216" y="{y}" width="{24+i*13}" height="6" rx="1" fill="{("#8cad78","#89b2bd")[i%2]}">')
        if animated:
            values=f'{24+i*13};{71-i*8};{42+i*10};{24+i*13}'
            s.append(f'<animate attributeName="width" values="{values}" keyTimes="0;0.33;0.66;1" dur="12s" repeatCount="indefinite"/>')
        s.append('</rect>')
    s += [rect(1183,589,240,45,'#202326','rx="4" stroke="#41494e"'),text(1193,607,'MEM','#8dbacb',10),
          text(1281,607,'6.2G / 16.0G','#b4bec9',10),rect(1193,616,218,5,'#303a3e','rx="1"'),
          rect(1193,616,84,5,'#8dad79','rx="1"'),
          text(1183,660,'PID   CPU%  MEM%  PROCESS','#8098a6',10),
          '<path stroke="#3c454c" d="M1183 670h240"/>',
          text(1183,689,'4312  12.4   3.1  codex','#b3c79e',10),
          text(1183,711,'4280   4.2   1.8  api','#b4bec9',10),
          text(1183,733,'4261   0.3   0.1  zsh','#b4bec9',10),'</g>']
    return s


if __name__=='__main__':
    OUT.mkdir(parents=True,exist_ok=True)
    write_themed('terminal-demo',scene())
    write_themed('terminal-poster',scene(False))
    print('Generated 1440×810 SVG: Explorer 180px, editor 352px, terminal 864px (60%).')
