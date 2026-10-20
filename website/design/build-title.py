"""Icon → type Split～ → horizontal split → vertical split → 2s hold."""
from pathlib import Path
from theme_assets import write_themed
from html import escape
import xml.etree.ElementTree as ET

OUT = Path(__file__).resolve().parents[1] / 'dist' / 'assets'
DURATION = 4.9
HORIZONTAL = (1.75, 2.20)
VERTICAL = (2.45, 2.90)


def motion(x, y, stage, animated):
    if not animated:
        return f'<animateTransform attributeName="transform" type="translate" values="{x} {y};{x} {y}" dur="1s" fill="freeze"/>'
    start, end = stage
    return (f'<animateTransform attributeName="transform" type="translate" '
            f'values="0 0;0 0;{x} {y};{x} {y}" '
            f'keyTimes="0;{start/DURATION:.9f};{end/DURATION:.9f};1" dur="{DURATION}s" '
            'calcMode="spline" keySplines="0 0 1 1;.22 1 .36 1;0 0 1 1" repeatCount="indefinite"/>')


def reveal(stage, animated):
    if not animated:
        return ''
    start, end = stage
    return (f'<animate attributeName="opacity" values="0;0;1;1" '
            f'keyTimes="0;{start/DURATION:.9f};{end/DURATION:.9f};1" '
            f'dur="{DURATION}s" repeatCount="indefinite"/>')


def split_visibility(before, after, animated):
    if not animated:
        return ''
    return (f'<animate attributeName="opacity" values="{before};{after};{after}" '
            f'keyTimes="0;{HORIZONTAL[0]/DURATION:.9f};1" dur="{DURATION}s" '
            'calcMode="discrete" repeatCount="indefinite"/>')


def left_outline():
    return '<path d="M52 26H28a8 8 0 0 0-8 8v32a8 8 0 0 0 8 8h24" fill="#30382e" stroke="#66745b" stroke-width="1.5"/>'


def prompt(x, y, compact=True, animated=False):
    # Keep >_ visible throughout; shrink both strokes when the icon splits.
    regular = f'M{x} {y-6}l6 6-6 6'
    smaller = f'M{x+2} {y-4.5}l4.5 4.5-4.5 4.5'
    cursor = f'M{x+9.5} {y+4.5}h4.5'
    regular_cursor = f'M{x+10} {y+6}h6'
    style = 'fill="none" stroke="#c3d2ab" stroke-linecap="round" stroke-linejoin="round"'
    if compact:
        return f'<g class="compact-prompt"><path d="{smaller}" {style} stroke-width="1.6"/><path d="{cursor}" {style} stroke-width="1.6"/></g>'
    if not animated:
        return prompt(x,y,True)
    times = f'0;{HORIZONTAL[0]/DURATION:.9f};{HORIZONTAL[1]/DURATION:.9f};1'
    return (f'<g class="initial-prompt"><path d="{regular}" {style} stroke-width="2">'
            f'<animate attributeName="d" values="{regular};{regular};{smaller};{smaller}" keyTimes="{times}" dur="{DURATION}s" repeatCount="indefinite"/>'
            f'<animate attributeName="stroke-width" values="2;2;1.6;1.6" keyTimes="{times}" dur="{DURATION}s" repeatCount="indefinite"/></path>'
            f'<path id="initial-cursor" d="{regular_cursor}" {style} stroke-width="2">'
            f'<animate attributeName="d" values="{regular_cursor};{regular_cursor};{cursor};{cursor}" keyTimes="{times}" dur="{DURATION}s" repeatCount="indefinite"/>'
            f'<animate attributeName="stroke-width" values="2;2;1.6;1.6" keyTimes="{times}" dur="{DURATION}s" repeatCount="indefinite"/></path></g>')


def word(animated):
    s=[]
    for group, letters, distance in [('left', [('S',118,.44),('p',147,.57)],-6),
                                     ('right',[('l',177,.70),('i',190,.83),('t',203,.96),('～',222,1.09)],9)]:
        s += [f'<g class="word-{group}">',motion(distance,0,HORIZONTAL,animated)]
        for char,x,start in letters:
            s.append(f'<text class="title-letter" x="{x}" y="66" font-size="{40 if char=="～" else 48}">{escape(char)}')
            if animated:
                s.append(f'<animate attributeName="opacity" values="0;0;1;1" keyTimes="0;{start/DURATION:.9f};{(start+.10)/DURATION:.9f};1" dur="{DURATION}s" repeatCount="indefinite"/>')
            s.append('</text>')
        s.append('</g>')
    return ''.join(s)


def scene(animated):
    initial = 0 if animated else 1
    s=['<svg xmlns="http://www.w3.org/2000/svg" width="284" height="100" viewBox="0 0 284 100" role="img" aria-labelledby="title desc">',
       '<title id="title">Split～</title><desc id="desc">终端图标出现，逐字展示 Split～，先左右分裂，再把左右两列同时上下分裂，文字同步上下分开，停留两秒后循环。</desc>',
       '<defs><clipPath id="left-top"><rect x="18" y="18" width="37" height="32"/></clipPath><clipPath id="left-bottom"><rect x="18" y="50" width="37" height="34"/></clipPath>',
       '<clipPath id="right-top"><rect x="50" y="18" width="37" height="32"/></clipPath><clipPath id="right-bottom"><rect x="50" y="50" width="37" height="34"/></clipPath>',
       '<clipPath id="word-top"><rect x="95" y="15" width="189" height="36"/></clipPath><clipPath id="word-bottom"><rect x="95" y="51" width="189" height="40"/></clipPath></defs>',
       '<g id="terminal-icon">']
    if animated:
        s.append(f'<animate attributeName="opacity" values="0;1;1" keyTimes="0;{.25/DURATION:.9f};1" dur="{DURATION}s" repeatCount="indefinite"/>')
    if animated:
        s += ['<g id="unified-icon">',split_visibility(1,0,animated),
              '<rect x="20" y="26" width="64" height="48" rx="8" fill="#30382e" stroke="#66745b" stroke-width="1.5"/>',
              '<path d="m30 44 6 6-6 6m10 0h6" fill="none" stroke="#c3d2ab" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></g>']
    s += [f'<g id="icon-left" opacity="{initial}">',split_visibility(0,1,animated),motion(-7,0,HORIZONTAL,animated)]
    for name, offset in [('top',-4),('bottom',4)]:
        s += [f'<g id="icon-left-{name}">',motion(0,offset,VERTICAL,animated),f'<g clip-path="url(#left-{name})">',left_outline(),
              f'<path d="M52 26v48" fill="none" stroke="#66745b" stroke-width="1.5" opacity="{initial}">',reveal(HORIZONTAL,animated),'</path>',
              f'<path d="M20 50h32" fill="none" stroke="#66745b" stroke-width="1.5" opacity="{initial}">',reveal(VERTICAL,animated),'</path></g></g>']
    s += ['<g id="left-original-prompt">']
    if animated:
        s.append(f'<animateTransform attributeName="transform" type="translate" values="0 0;0 0;0 -16;0 -16" keyTimes="0;{VERTICAL[0]/DURATION:.9f};{VERTICAL[1]/DURATION:.9f};1" dur="{DURATION}s" repeatCount="indefinite"/>')
    else:
        s.append('<animateTransform attributeName="transform" type="translate" values="0 -16;0 -16" dur="1s" fill="freeze"/>')
    s += [prompt(30,50,False,animated),'</g>',f'<g opacity="{initial}">',reveal(VERTICAL,animated),prompt(30,66),'</g></g>']
    s += [f'<g id="icon-right" opacity="{initial}">',split_visibility(0,1,animated),motion(7,0,HORIZONTAL,animated)]
    for name,offset in [('top',-4),('bottom',4)]:
        s += [f'<g id="icon-right-{name}">',motion(0,offset,VERTICAL,animated),f'<g clip-path="url(#right-{name})">',
              '<path d="M52 26h24a8 8 0 0 1 8 8v32a8 8 0 0 1-8 8H52" fill="#30382e" stroke="#66745b" stroke-width="1.5"/>',
              f'<path d="M52 26v48" fill="none" stroke="#66745b" stroke-width="1.5" opacity="{initial}">',reveal(HORIZONTAL,animated),'</path>',
              f'<path d="M52 50h32" fill="none" stroke="#66745b" stroke-width="1.5" opacity="{initial}">',reveal(VERTICAL,animated),'</path></g></g>']
    s += [f'<g opacity="{initial}">',reveal(HORIZONTAL,animated),'<g id="right-original-prompt">',motion(0,-16,VERTICAL,animated),prompt(62,50),'</g></g>',
          f'<g opacity="{initial}">',reveal(VERTICAL,animated),prompt(62,66),'</g></g></g>',
          '<g fill="#30352d" font-family="Inter,-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif" font-weight="600" letter-spacing="-1.5">']
    for name,offset in [('top',-4),('bottom',4)]:
        s += [f'<g id="word-{name}-slice">',motion(0,offset,VERTICAL,animated),f'<g clip-path="url(#word-{name})">',word(animated),'</g></g>']
    s.append('</g>')
    s += [f'<g id="vertical-boundaries" opacity="{initial}" stroke="#87917d" stroke-width=".8" stroke-linecap="round" fill="none">',
          reveal(HORIZONTAL,animated),'<path d="M52 22v56M178 28v46" opacity=".28"/></g>',
          f'<g id="horizontal-boundaries" opacity="{initial}" stroke="#87917d" stroke-width=".8" stroke-linecap="round" fill="none">',
          reveal(VERTICAL,animated),'<path d="M13 50h78M110 51h164" opacity=".28"/></g></svg>']
    result = ''.join(s)
    if not animated:
        ET.register_namespace('', 'http://www.w3.org/2000/svg')
        root = ET.fromstring(result)
        for parent in root.iter():
            for child in list(parent):
                if child.tag.endswith('animateTransform'):
                    position = child.attrib['values'].split(';')[-1]
                    parent.set('transform', f'translate({position})')
                    parent.remove(child)
        result = ET.tostring(root, encoding='unicode')
    return result


if __name__=='__main__':
    OUT.mkdir(parents=True,exist_ok=True)
    write_themed('split-title',scene(True),title=True)
    write_themed('split-title-poster',scene(False),title=True)
    print('Split～: type → horizontal 1.75–2.20s → vertical 2.45–2.90s → hold 2s → loop 4.90s.')
