#!/usr/bin/env python3
"""Indisponibilidades do PJe no TRF3: coleta as duas páginas oficiais e grava a base usada na tempestividade.

Fontes (só leitura):
  1. Registro de Indisponibilidade de Sistemas Judiciais Eletrônicos (SETI)
     https://www.trf3.jus.br/seti/indisponibilidade-dos-sistemas-judiciais-eletronicos
     Uma linha por queda: "Dia 05/12/2025 entre 09h e 09h25 | Sistema PJe de 1º Grau".
  2. Certidões de suspensão de prazos por indisponibilidade do PJe
     https://www.trf3.jus.br/pje/suspensao-de-prazos-por-indisponibilidade-do-sistema-pje
     Uma linha por certidão ou portaria, com o PDF: "19/11/2025 | 1º GRAU e 2º GRAU | Obter".
O status.trf3.jus.br mostra só a semana corrente e o robots.txt fecha o histórico; não é usado.

Saída (fonte única, a mesma em todos os apps):
  padrao/indisponibilidades-trf3.json      a base
  padrao/indisponibilidades-trf3.js        window.CMTIndispTRF3 = {...}  (lido por padrao/calendario-forense.js)
  extensao/padrao-indisponibilidades-trf3.js   cópia para a HERO18810
A regra de prazo (Lei 11.419, art. 10, § 2º; CPC, art. 224, § 1º; Res. CNJ 185/2013, art. 11) fica no calendário forense.

Uso (na raiz do procs-muta):
  python3 scripts/prazos/indisponibilidades_trf3.py                 coleta nas páginas do TRF3 e grava
  python3 scripts/prazos/indisponibilidades_trf3.py --html-seti a.html --html-cert b.html   lê páginas salvas
  python3 scripts/prazos/indisponibilidades_trf3.py --semente-seti s.txt --semente-cert c.txt   linhas "período | serviço"
  python3 scripts/prazos/indisponibilidades_trf3.py --so-js          regrava só o .js a partir do .json
A coleta nunca apaga registros: o que a página deixar de mostrar continua na base (as páginas são longas e às vezes cortadas).
O www.trf3.jus.br pode não responder da nuvem; nesse caso rode no computador do gabinete, como o coletar_djen.py.
"""
import argparse, html, json, re, sys, urllib.request
from datetime import date, datetime, timedelta, timezone
from html.parser import HTMLParser
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
JSON_P = RAIZ / 'padrao/indisponibilidades-trf3.json'
JS_P = RAIZ / 'padrao/indisponibilidades-trf3.js'
JS_EXT = RAIZ / 'extensao/padrao-indisponibilidades-trf3.js'
URL_SETI = 'https://www.trf3.jus.br/seti/indisponibilidade-dos-sistemas-judiciais-eletronicos'
URL_CERT = 'https://www.trf3.jus.br/pje/suspensao-de-prazos-por-indisponibilidade-do-sistema-pje'
UA = 'Mozilla/5.0 (gabinete; consulta de indisponibilidades)'


def limpa(s):
    return re.sub(r'\s+', ' ', html.unescape(s or '')).strip()


def graus(txt):
    t = limpa(txt).lower().replace('º', 'o').replace('°', 'o')
    g = []
    if re.search(r'\b1o\b', t): g.append('1G')
    if re.search(r'\b2o\b', t): g.append('2G')
    return g


def hora(h):
    """'09h', '09h25', '9h05', '00h10', '23h59', '11h' -> 'HH:MM'"""
    m = re.match(r'(\d{1,2})\s*h\s*(\d{2})?', h.strip().lower())
    if not m: return ''
    return '%02d:%02d' % (int(m.group(1)), int(m.group(2) or 0))


DATA = r'(\d{1,2})\s*/?\s*(\d{2})\s*/\s*(\d{4})'


def iso(d, m, a):
    try:
        return date(int(a), int(m), int(d)).isoformat()
    except ValueError:
        return ''


def periodo_seti(periodo, servico):
    """Linha do registro da SETI -> lista de registros (um por dia), com 'duvida' quando a linha tem erro evidente."""
    p, s = limpa(periodo), limpa(servico)
    g = graus(s)
    texto = p + ' | ' + s
    # "Do dia 16/02/2026 00h a 17/02/2026 17h46"
    m = re.search(r'[Dd]o dia\s+' + DATA + r'\s+(\d{1,2}h\d{0,2})\s+a(?:o dia)?\s+' + DATA + r'\s+(\d{1,2}h\d{0,2})', p)
    if m:
        d1, d2 = iso(*m.group(1, 2, 3)), iso(*m.group(5, 6, 7))
        h1, h2 = hora(m.group(4)), hora(m.group(8))
        if d1 and d2 and d1 <= d2:
            out, d = [], date.fromisoformat(d1)
            while d.isoformat() <= d2:
                di = d.isoformat()
                out.append({'data': di, 'inicio': h1 if di == d1 else '00:00', 'fim': h2 if di == d2 else '24:00', 'graus': g, 'texto': texto})
                d += timedelta(days=1)
            return out
    # "Dia 05/12/2025 entre 09h e 09h25" (aceita "Dia 0611/2026")
    m = re.search(r'[Dd]ia\s+' + DATA + r'\s+(?:entre|das)\s+(\d{1,2}\s*h\s*\d{0,2})\s+(?:e|às|as|a)\s+(\d{1,2}\s*h\s*\d{0,2})', p)
    if m:
        d1 = iso(*m.group(1, 2, 3))
        h1, h2 = hora(m.group(4)), hora(m.group(5))
        if not d1: return []
        r = {'data': d1, 'inicio': h1, 'fim': h2, 'graus': g, 'texto': texto}
        if h2 <= h1:
            r['fim'] = '24:00'
            r['duvida'] = 'hora final (%s) não é posterior à inicial no registro do TRF3; considerada até 24h' % h2
        if not re.search(r'\d{1,2}/\d{2}/\d{4}', p): r['duvida'] = (r.get('duvida', '') + '; ' if r.get('duvida') else '') + 'data escrita sem barra no registro do TRF3'
        if not g: r['duvida'] = (r.get('duvida', '') + '; ' if r.get('duvida') else '') + 'grau não identificado'
        return [r]
    return []


def certidao(dados, ambiente, links):
    """Linha da página de certidões -> registro de suspensão de prazos (dias que não contam)."""
    d, a = limpa(dados), limpa(ambiente)
    url_ano = next((m.group(0) for l in links for m in [re.search(r'20\d\d', l.get('url', ''))] if m), '')
    m = re.search(DATA + r'\s+a\s+' + DATA, d)
    if m:
        de, ate = iso(*m.group(1, 2, 3)), iso(*m.group(4, 5, 6))
    else:
        m = re.search(r'(\d{1,2})\s+a\s+(\d{1,2})\s*/\s*(\d{2})\s*/\s*(\d{2,4})', d)  # "24 a 25/07/202"
        if m:
            ano = m.group(4) if len(m.group(4)) == 4 else url_ano
            de, ate = iso(m.group(1), m.group(3), ano), iso(m.group(2), m.group(3), ano)
        else:
            m = re.search(DATA, d)
            de = ate = iso(*m.group(1, 2, 3)) if m else ''
    if not de: return None
    abr = ''
    m = re.search(r'\(([^)]*)\)', a)
    if m: abr = limpa(m.group(1))
    r = {'de': de, 'ate': ate or de, 'graus': graus(a), 'tipo': 'Portaria' if any(re.search('portaria', l.get('rotulo', ''), re.I) for l in links) else 'Certidão',
         'abrangencia': abr, 'restrita': bool(re.search(r'somente|apenas|subse', abr, re.I)), 'links': links, 'texto': d + ' | ' + a}
    # ressalva de matéria ("exceto competência exclusiva criminal"): vale para os demais processos, com aviso na calculadora
    if re.search(r'\bexceto\b|\bsalvo\b|ressalvad', abr, re.I): r['excecao'] = abr
    if re.search(r'/\d{3}\b', d) and not re.search(r'/\d{4}\b', d): r['duvida'] = 'ano incompleto no site; tirado do nome do PDF'
    return r


class Tabelas(HTMLParser):
    """Linhas de todas as tabelas: [[(texto, [(rótulo, href)]) por célula]]."""
    def __init__(self, base):
        super().__init__(); self.base = base; self.tabs = []; self.lin = None; self.cel = None; self.a = None
    def handle_starttag(self, t, at):
        at = dict(at)
        if t == 'table': self.tabs.append([])
        elif t == 'tr' and self.tabs: self.lin = []
        elif t in ('td', 'th') and self.lin is not None: self.cel = ['', []]
        elif t == 'a' and self.cel is not None and at.get('href'):
            href = urllib.request.urljoin(self.base, at['href']); self.a = [href, '']
        elif t == 'br' and self.cel is not None: self.cel[0] += ' '
    def handle_endtag(self, t):
        if t == 'a' and self.a and self.cel is not None: self.cel[1].append({'rotulo': limpa(self.a[1]) or 'Obter', 'url': self.a[0]}); self.a = None
        elif t in ('td', 'th') and self.cel is not None and self.lin is not None: self.lin.append((limpa(self.cel[0]), self.cel[1])); self.cel = None
        elif t == 'tr' and self.lin is not None and self.tabs: self.tabs[-1].append(self.lin); self.lin = None
    def handle_data(self, d):
        if self.cel is not None: self.cel[0] += d
        if self.a is not None: self.a[1] += d


def linhas_html(txt, base):
    p = Tabelas(base); p.feed(txt); return p.tabs


def ler_seti_html(txt):
    out = []
    for tab in linhas_html(txt, URL_SETI):
        for lin in tab:
            if len(lin) >= 2 and re.search(r'\bdia\b', lin[0][0], re.I): out += periodo_seti(lin[0][0], lin[1][0])
    return out


def ler_cert_html(txt):
    out = []
    for tab in linhas_html(txt, URL_CERT):
        for lin in tab:
            if len(lin) >= 3 and re.search(r'\d{1,2}/\d{2}', lin[0][0]):
                c = certidao(lin[0][0], lin[1][0], [l for cel in lin[2:] for l in cel[1]])
                if c: out.append(c)
    return out


def ler_semente(path, tipo):
    out = []
    for l in Path(path).read_text(encoding='utf-8').splitlines():
        if not l.strip(): continue
        partes = [x.strip() for x in l.split(' | ')]
        if tipo == 'seti': out += periodo_seti(partes[0], partes[1] if len(partes) > 1 else '')
        else:
            links = []
            for x in partes[2:]:
                if ' = ' in x: r, u = x.split(' = ', 1); links.append({'rotulo': r.strip(), 'url': u.strip()})
            c = certidao(partes[0], partes[1] if len(partes) > 1 else '', links)
            if c: out.append(c)
    return out


def baixar(url):
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': 'text/html'})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read().decode(r.headers.get_content_charset() or 'utf-8', 'replace')


def chave_reg(r): return (r['data'], r['inicio'], r['fim'], tuple(r['graus']))
def chave_cert(c): return (c['de'], c['ate'], tuple(c['graus']), c.get('abrangencia', ''))


def juntar(velhos, novos, chave):
    d = {chave(x): x for x in velhos}
    for x in novos: d[chave(x)] = x
    return list(d.values())


def gravar_js(base):
    corpo = json.dumps({k: v for k, v in base.items() if k != 'coleta'}, ensure_ascii=False, separators=(',', ':'))
    js = ('/* Indisponibilidades do PJe no TRF3 (registro da SETI e certidões de suspensão de prazos). Gerado por\n'
          '   scripts/prazos/indisponibilidades_trf3.py a partir de padrao/indisponibilidades-trf3.json: não edite à mão.\n'
          '   Lido pelo calendário forense (padrao/calendario-forense.js) na contagem dos prazos. */\n'
          'window.CMTIndispTRF3 = ' + corpo + ';\n')
    JS_P.write_text(js, encoding='utf-8'); JS_EXT.write_text(js, encoding='utf-8')


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument('--html-seti'); ap.add_argument('--html-cert')
    ap.add_argument('--semente-seti'); ap.add_argument('--semente-cert')
    ap.add_argument('--so-js', action='store_true')
    a = ap.parse_args()
    base = json.loads(JSON_P.read_text(encoding='utf-8')) if JSON_P.exists() else {'registros': [], 'certidoes': []}
    if a.so_js: gravar_js(base); print('js regravado'); return
    reg, cert, erros, fontes = [], [], [], {}
    if a.semente_seti or a.semente_cert:
        if a.semente_seti: reg = ler_semente(a.semente_seti, 'seti'); fontes['registro'] = 'semente: ' + Path(a.semente_seti).name
        if a.semente_cert: cert = ler_semente(a.semente_cert, 'cert'); fontes['certidoes'] = 'semente: ' + Path(a.semente_cert).name
    else:
        for nome, url, arq, leitor in (('registro', URL_SETI, a.html_seti, ler_seti_html), ('certidoes', URL_CERT, a.html_cert, ler_cert_html)):
            try:
                txt = Path(arq).read_text(encoding='utf-8') if arq else baixar(url)
                r = leitor(txt)
                if not r: raise ValueError('nenhuma linha reconhecida (layout da página mudou?)')
                (reg if nome == 'registro' else cert).extend(r); fontes[nome] = url
            except Exception as e:  # noqa: BLE001
                erros.append('%s: %s' % (nome, e))
    antes = (len(base['registros']), len(base['certidoes']))
    velho = json.dumps([base['registros'], base['certidoes']], sort_keys=True)
    base['registros'] = sorted(juntar(base['registros'], reg, chave_reg), key=lambda r: (r['data'], r['inicio']), reverse=True)
    base['certidoes'] = sorted(juntar(base['certidoes'], cert, chave_cert), key=lambda c: c['de'], reverse=True)
    mudou = velho != json.dumps([base['registros'], base['certidoes']], sort_keys=True)
    base['fontes'] = {'registro': URL_SETI, 'certidoes': URL_CERT}
    agora = datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%MZ')
    if mudou: base['atualizado'] = agora
    base['coleta'] = {'em': agora, 'origem': fontes, 'erros': erros}
    base['regra'] = ('Certidão de suspensão: o dia não conta para o prazo. Queda registrada no primeiro ou no último dia do prazo: '
                     'prorroga para o dia útil seguinte se passar de 60 minutos entre 6h e 23h ou houver queda entre 23h e 24h '
                     '(Lei 11.419/2006, art. 10, § 2º; CPC, art. 224, § 1º; Res. CNJ 185/2013, art. 11).')
    JSON_P.write_text(json.dumps(base, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    gravar_js(base)
    print('registros %d -> %d · certidões %d -> %d' % (antes[0], len(base['registros']), antes[1], len(base['certidoes'])))
    for e in erros: print('ERRO', e, file=sys.stderr)
    if erros and not (reg or cert): sys.exit(1)


if __name__ == '__main__':
    main()
