"""Export matched light/dark SVG palettes without changing animation geometry."""
from pathlib import Path
import re

OUT = Path(__file__).resolve().parents[1] / 'dist' / 'assets'

LIGHT = {
    '#181818':'#e8e9e3', '#1e1e1e':'#fbfaf7', '#202020':'#f0f0e9',
    '#202326':'#f3f4ed', '#232323':'#f1f3eb', '#252526':'#efefe8',
    '#282828':'#dedfd7', '#292929':'#eaece3', '#303a3e':'#dce2d6',
    '#34432d':'#dce6d2', '#353a40':'#d5d9ce', '#37373d':'#dce4d2',
    '#383838':'#d4d8ce', '#3c3c3c':'#d1d6ca', '#3c454c':'#cdd5c8',
    '#3d3d3d':'#cbd2c6', '#41494e':'#cad3c4', '#656565':'#bec8b6',
    '#569cd6':'#306986', '#79a7c6':'#42758c', '#7ba2c5':'#719174',
    '#87b7d1':'#3f7385', '#89b2bd':'#729894', '#8dbacb':'#416e7b',
    '#8fb4d0':'#3d6c85', '#c586c0':'#895f86', '#ce9178':'#a36344',
    '#cebe7b':'#8b783c', '#cfac77':'#966f38', '#cfbd86':'#887640',
    '#d3b37c':'#8d763f', '#d4b46e':'#957239', '#d4c17b':'#8b793d',
    '#a6c888':'#5d7b48', '#aec98c':'#839f6a', '#b5c99a':'#73945b',
    '#b6d09c':'#48633b', '#8cad78':'#8daa78', '#8dad79':'#8daa78',
}
for color in ('#8cad76','#8fae78','#a2c786','#a5c48c','#a6c48c',
              '#a7c58e','#a8c38c','#b3c79e','#b6c7a8','#b6cb9c'):
    LIGHT[color] = '#567142'
for color in ('#686c74','#737d89','#778593','#7c8793','#7f8b98','#8098a6',
              '#868d96','#888e97','#89929e','#89939f','#8a929c','#8b9098',
              '#8c929a','#90969e','#949eaa','#969da7','#989ca2','#999fa7',
              '#a1a5ad','#a2a8af','#a5a9b2'):
    LIGHT[color] = '#687563'
for color in ('#b4bec9','#b5b6bd','#b6bec9','#b7bcc4','#bbc1c9','#bcc4ce',
              '#bfc2c8','#c2c8d0','#c5c9d0','#c6c6c6','#c6cdd5','#c9ccd2'):
    LIGHT[color] = '#495345'
for color in ('#d6d9df','#dddddf','#e0e3e8','#e1e4e9','#e3e6ec','#e4e5e9'):
    LIGHT[color] = '#2d382a'

DARK = {
    '#181818':'#1b211e','#1e1e1e':'#202622','#202020':'#222a24',
    '#202326':'#232b26','#232323':'#252e27','#252526':'#252c27',
    '#282828':'#2c342d','#292929':'#2b352d','#303a3e':'#39463b',
    '#34432d':'#35482f','#353a40':'#3b463c','#37373d':'#364330',
    '#383838':'#3b453c','#3c3c3c':'#414d41','#3c454c':'#414d42',
    '#3d3d3d':'#404a40','#41494e':'#465345','#656565':'#5a6956',
}
TITLE_LIGHT={'#30352d':'#2d392c','#30382e':'#e0e8d7','#66745b':'#9bac8e',
             '#87917d':'#728369','#c3d2ab':'#47603c'}
TITLE_DARK={'#30352d':'#e2eadb','#30382e':'#2c3d2c','#66745b':'#6c865b',
            '#87917d':'#b9c9a9','#c3d2ab':'#d0dfbd'}


def recolor(svg, palette):
    return re.sub(r'#[0-9a-fA-F]{6}', lambda m: palette.get(m[0].lower(),m[0]),svg)


def write_themed(stem, svg, title=False):
    OUT.mkdir(parents=True,exist_ok=True)
    (OUT/f'{stem}.svg').write_text(recolor(svg,TITLE_LIGHT if title else LIGHT),encoding='utf-8')
    (OUT/f'{stem}-dark.svg').write_text(recolor(svg,TITLE_DARK if title else DARK),encoding='utf-8')
