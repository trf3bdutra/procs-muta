#!/usr/bin/env python3
"""Tema escuro do Cognitio (cognitio/index.html), para quando ele abre dentro do Ex Officio (Triagem) no modo noturno.

O Cognitio nasceu só claro: a paleta principal (:root) e ~200 cores fixas não tinham versão escura. Este script lê o CSS
da página e grava, entre os marcadores do bloco <style id="cog-tema-escuro">, a paleta escura (a mesma do Ex Officio
escuro: papel #10222e, linhas #1e3747, tinta #ebeff1, ouro #e6c27a) e, para cada regra com cor fixa clara de fundo ou
de borda, ou com texto escuro, a versão html[data-theme=dark]. Partes que já têm tema escuro próprio ficam de fora.
Rode de novo depois de mexer no CSS do Cognitio:  python3 scripts/cognitio/tema_escuro.py
"""
import re
from pathlib import Path

ARQ = Path(__file__).resolve().parents[2] / 'cognitio/index.html'
INI = '<style id="cog-tema-escuro">'
FIM = '</style><!-- /cog-tema-escuro -->'
PALETA = (':root[data-theme=dark]{--bg:#0a1821;--p:#10222e;--w:#132835;--tx:#ebeff1;--m:#a7b3b9;--m2:#c5d2d8;--b:#2c4a5c;--b2:#3b5d71;'
          '--l:#1e3747;--l2:#16303e;--v:#e8eef0;--v2:#7cc6b0;--vb:#2c6a62;--g:#e6c27a;--g2:#e6c27a;--g3:#e6c27a;--ok:#7fcfa3;--ok2:#6eba8a;'
          '--az:#8fb7e3;--az2:#76bae6;--r:#f2a397;--r2:#6b3a33;--cz:#7f8f96;--t:#7cc6b0;--mut:#a7b3b9;--lin:#1e3747;--sup:#132835}')
# ajustes que o CSS não alcança: controles sem fundo próprio (cor padrão do navegador), cores postas pelo JavaScript no atributo style
EXTRA = ('html[data-theme=dark] :is(button,input,select,textarea){color-scheme:dark}'
         'html[data-theme=dark] .cog-xls-icon{background:var(--w);color:var(--tx);border-color:var(--b)}'
         'html[data-theme=dark] .mp-ob{background:var(--l2)!important}html[data-theme=dark] .mp-ob em{filter:invert(.8) hue-rotate(180deg)}'
         'html[data-theme=dark] [style*="background:#e3ecf2"]{background:color-mix(in srgb,#e3ecf2 16%,var(--p))!important}'
         'html[data-theme=dark] [style*="border-top:1px solid #ece8de"]{border-top-color:var(--b)!important}')
PULA = re.compile(r'data-theme|\.cwe|#cog-over-panel|\.cpx|:host|data-tema-escuro|#top\b')
HEX = re.compile(r'#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b')

def rgb(h):
    h = h[1:]
    if len(h) == 3: h = ''.join(c * 2 for c in h)
    return [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]

def lum(h):
    c = [x / 12.92 if x <= .03928 else ((x + .055) / 1.055) ** 2.4 for x in rgb(h)]
    return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]

def neutro(h):
    r = rgb(h); return max(r) - min(r) < .05

def fundo(v):
    m = re.fullmatch(r'\s*(#[0-9a-fA-F]{3,8})\s*(!important)?\s*', v)
    if re.fullmatch(r'\s*var\(--v2?\)\s*(!important)?\s*', v):
        return 'var(--vb)' + (' !important' if 'important' in v else '')
    if not m or len(m.group(1)) == 9: return None
    h, imp = m.group(1), (' !important' if m.group(2) else '')
    if lum(h) < .55: return None
    if neutro(h): return ('var(--w)' if lum(h) > .97 else 'var(--p)') + imp
    return f'color-mix(in srgb,{h} 16%,var(--p))' + imp

def texto(v):
    m = re.fullmatch(r'\s*(#[0-9a-fA-F]{3,8})\s*(!important)?\s*', v)
    if not m or len(m.group(1)) == 9: return None
    h, imp = m.group(1), (' !important' if m.group(2) else '')
    if lum(h) > .2: return None
    return ('var(--tx)' if neutro(h) or lum(h) < .03 else f'color-mix(in srgb,{h} 45%,#ffffff)') + imp

def borda(v):
    if 'gradient' in v or 'url(' in v: return None
    mud = False
    def tr(m):
        nonlocal mud
        h = m.group(0)
        if len(h) == 9 or lum(h) < .55: return h
        mud = True
        return 'var(--b)' if neutro(h) else f'color-mix(in srgb,{h} 25%,var(--l))'
    out = HEX.sub(tr, v)
    return out if mud else None

def partes(sel):
    """Separa a lista de seletores só nas vírgulas de primeiro nível (não dentro de :is(), :not() etc.)."""
    out, prof, cur = [], 0, ''
    for c in sel:
        if c in '([': prof += 1
        elif c in ')]': prof -= 1
        if c == ',' and prof == 0: out.append(cur); cur = ''
        else: cur += c
    return out + [cur]

def prefixo(sel):
    r = []
    for s in partes(sel):
        s = s.strip()
        if not s: continue
        if s.startswith(':root'): r.append(':root[data-theme=dark]' + s[5:])
        elif re.match(r'html\b', s): r.append('html[data-theme=dark]' + s[4:])
        else: r.append('html[data-theme=dark] ' + s)
    return ','.join(r)

def regras(css):
    """(media, seletor, declarações) das regras de primeiro e segundo nível."""
    css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
    i, n, pilha, out, buf = 0, len(css), [], [], ''
    while i < n:
        c = css[i]
        if c == '{':
            cab = buf.strip(); buf = ''
            if cab.startswith('@'):
                pilha.append(cab); i += 1; continue
            j = css.index('}', i)
            out.append((pilha[-1] if pilha else '', cab, css[i + 1:j])); i = j + 1; continue
        if c == '}':
            if pilha: pilha.pop()
            buf = ''; i += 1; continue
        buf += c; i += 1
    return out

def gerar(html):
    sem = re.sub(re.escape(INI) + '.*?' + re.escape(FIM), '', html, flags=re.S)
    scripts = [(m.start(), m.end()) for m in re.finditer(r'<script\b.*?</script>', sem, re.S)]
    css = ''.join(m.group(1) for m in re.finditer(r'<style[^>]*>(.*?)</style>', sem, re.S)
                  if not any(a <= m.start() < b for a, b in scripts))
    blocos = {}
    for media, sel, decl in regras(css):
        if not sel or PULA.search(sel) or media.startswith('@media print') or media.startswith('@keyframes') or media.startswith('@font-face'): continue
        novas = []
        for d in decl.split(';'):
            if ':' not in d: continue
            p, v = d.split(':', 1); p = p.strip().lower()
            if p in ('background', 'background-color'): nv = fundo(v)
            elif p == 'color': nv = texto(v)
            elif p.startswith('border') or p == 'outline' or p == 'outline-color': nv = borda(v)
            else: nv = None
            if nv: novas.append(f'{p}:{nv}')
        if novas:
            blocos.setdefault(media, []).append(prefixo(sel) + '{' + ';'.join(novas) + '}')
    out = [PALETA, ':root[data-theme=dark] body{color:var(--tx)}', EXTRA]
    for media, L in blocos.items():
        out.append((media + '{' + ''.join(L) + '}') if media else ''.join(L))
    return '\n'.join(out)

def main():
    html = ARQ.read_text(encoding='utf-8')
    bloco = INI + '\n/* gerado por scripts/cognitio/tema_escuro.py; não editar à mão */\n' + gerar(html) + '\n' + FIM
    if INI in html:
        html = re.sub(re.escape(INI) + '.*?' + re.escape(FIM), lambda m: bloco, html, flags=re.S)
    else:
        html = html.replace('</head>', bloco + '\n</head>', 1)
    ARQ.write_text(html, encoding='utf-8')
    print('Cognitio: tema escuro gerado,', bloco.count('{'), 'regras')

if __name__ == '__main__':
    main()
