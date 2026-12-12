#!/usr/bin/env python3
"""Monta o pacote HERO18810 diretamente da interface universal canônica.

Nenhum shim, marca MUTA_PREVIA ou ajuste de origem da prévia entra no ZIP.
O painel anterior (painel.html) permanece disponível para compatibilidade.

Uso: python3 scripts/extensao/pacote.py --saida site/public/extensao/muta-pje.zip
     python3 scripts/extensao/pacote.py --gestor --saida /caminho/hero-gestor.zip   (com os relatórios do Monitoramento)

Os relatórios do Monitoramento (0.83.13) são só do gestor: ficam fora do pacote público e entram só com --gestor.
"""
import argparse
import json
import pathlib
import shutil
import sys
import tempfile
import zipfile

RAIZ = pathlib.Path(__file__).resolve().parents[2]
EXT = RAIZ / 'extensao'
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import previa  # noqa: E402


# 0.83.13 · só do gestor: o gerador de relatórios do Monitoramento não vai no pacote público (/extensao/muta-pje.zip)
SO_GESTOR = ('relatorio-monitoramento.html', 'relatorio-monitoramento.js', 'relatorio-monitoramento.css',
             'relatorio-monitoramento-dados.js', 'relatorio-arte.js')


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
        (pac / 'manifest.json').write_text(json.dumps(man, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        zip_saida.parent.mkdir(parents=True, exist_ok=True)
        if zip_saida.exists():
            zip_saida.unlink()
        with zipfile.ZipFile(zip_saida, 'w', zipfile.ZIP_DEFLATED) as z:
            for f in sorted(pac.rglob('*')):
                if f.is_file():
                    z.write(f, f.relative_to(pac).as_posix())
    print('pacote da extensão (prontuário universal' + (', com os relatórios do gestor' if gestor else '') + ') em', zip_saida)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument('--saida', required=True, type=pathlib.Path)
    ap.add_argument('--gestor', action='store_true', help='inclui os relatórios do Monitoramento (só do gestor)')
    a = ap.parse_args()
    montar(a.saida, a.gestor)


if __name__ == '__main__':
    main()
