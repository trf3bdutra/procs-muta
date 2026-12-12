#!/usr/bin/env python3
"""Monta o pacote HERO18810 diretamente da interface universal canônica.

Nenhum shim, marca MUTA_PREVIA ou ajuste de origem da prévia entra no ZIP.
O painel anterior (painel.html) permanece disponível para compatibilidade.

Uso: python3 scripts/extensao/pacote.py --saida site/public/extensao/muta-pje.zip
     python3 scripts/extensao/pacote.py --gestor --saida /caminho/hero-gestor.zip   (com o Monitoramento e os relatórios)

O que só o gestor usa fica fora do pacote público e entra só com --gestor (0.83.15): o Monitoramento inteiro (chegadas
e "Ler e preencher", ronda das pautas, leitor do Painel do magistrado) e os relatórios. No público saem também as
referências a esses arquivos (<script> dos painéis, importScripts do fundo.js, o leitor e a permissão do colegiado-frontend
no manifesto). O "abrir no PJe" das listas, que é de todos, fica no autos-fundo.js.
"""
import argparse
import json
import re
import pathlib
import shutil
import sys
import tempfile
import zipfile

RAIZ = pathlib.Path(__file__).resolve().parents[2]
EXT = RAIZ / 'extensao'
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import previa  # noqa: E402


# Só do gestor (0.83.13 relatórios; 0.83.15 o Monitoramento inteiro): fora do pacote público (/extensao/muta-pje.zip)
SO_GESTOR = ('relatorio-monitoramento.html', 'relatorio-monitoramento.js', 'relatorio-monitoramento.css',
             'relatorio-monitoramento-dados.js', 'relatorio-arte.js',
             'monitor.js', 'ronda.js', 'ronda-fundo.js', 'ronda-sessao.js',
             'acervo-pje-fundo.js', 'ponte-site.js')
HOST_GESTOR = ('https://colegiado-frontend.trf3.jus.br/*',)


def limpar_publico(pac: pathlib.Path, man: dict) -> None:
    """Tira do pacote público as referências aos arquivos do gestor, para nada pedir arquivo ausente."""
    for h in pac.glob('*.html'):
        t = h.read_text(encoding='utf-8')
        n = t
        for f in SO_GESTOR:
            n = re.sub(r'[ \t]*<script src="' + re.escape(f) + r'"></script>\n?', '', n)
        if n != t:
            h.write_text(n, encoding='utf-8')
    fu = pac / 'fundo.js'
    t = fu.read_text(encoding='utf-8')
    fu.write_text('\n'.join(l for l in t.split('\n') if not any("importScripts('" + f + "')" in l for f in SO_GESTOR)), encoding='utf-8')
    man['content_scripts'] = [c for c in man.get('content_scripts', []) if not all(j in SO_GESTOR for j in c.get('js', []))]
    for k in ('host_permissions', 'permissions'):
        if k in man:
            man[k] = [h for h in man[k] if h not in HOST_GESTOR]


def montar(zip_saida: pathlib.Path, gestor: bool = False) -> None:
    with tempfile.TemporaryDirectory() as t:
        tmp = pathlib.Path(t)
        pac = tmp / 'pacote'
        ignorar = ('README.md',) if gestor else ('README.md',) + SO_GESTOR
        shutil.copytree(EXT, pac, ignore=shutil.ignore_patterns(*ignorar))
        # Montagem limpa: não cria nem importa a prévia; o manifesto aponta para o painel universal.
        previa.montar_universal(pac)
        man = json.loads((pac / 'manifest.json').read_text(encoding='utf-8'))
        man.setdefault('side_panel', {})['default_path'] = 'universal.html'
        if not gestor:
            limpar_publico(pac, man)
        else:
            # 0.83.19: o atualizador do pacote do desenvolvedor baixa pelo navegador (login de gestor), não do endereço público
            shutil.copyfile(pathlib.Path(__file__).resolve().parent / 'atualizar-dev.cmd', pac / 'atualizar-muta.cmd')
        # 0.83.19: os dois pacotes saem do mesmo commit, com a mesma versão; pacote.json diz qual é (saude.js, alertas.js)
        (pac / 'pacote.json').write_text(json.dumps({'tipo': 'desenvolvedor' if gestor else 'padrao', 'versao': man.get('version', '')}, ensure_ascii=False) + '\n', encoding='utf-8')
        (pac / 'manifest.json').write_text(json.dumps(man, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        zip_saida.parent.mkdir(parents=True, exist_ok=True)
        if zip_saida.exists():
            zip_saida.unlink()
        with zipfile.ZipFile(zip_saida, 'w', zipfile.ZIP_DEFLATED) as z:
            for f in sorted(pac.rglob('*')):
                if f.is_file():
                    z.write(f, f.relative_to(pac).as_posix())
    print('pacote da extensão (prontuário universal' + (', com o Monitoramento e os relatórios do gestor' if gestor else '') + ') em', zip_saida)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument('--saida', required=True, type=pathlib.Path)
    ap.add_argument('--gestor', action='store_true', help='inclui o Monitoramento e os relatórios (só do gestor)')
    a = ap.parse_args()
    montar(a.saida, a.gestor)


if __name__ == '__main__':
    main()
