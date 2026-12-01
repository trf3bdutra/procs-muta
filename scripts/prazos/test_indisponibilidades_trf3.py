"""Testes do coletor de indisponibilidades do PJe no TRF3 (sem rede): python3 -m unittest scripts/prazos/test_indisponibilidades_trf3.py"""
import sys, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import indisponibilidades_trf3 as M  # noqa: E402

SETI = '''<table><thead><tr><th>Período</th><th>Serviço</th></tr></thead><tbody>
<tr><td>Dia 05/12/2025 entre 09h e 09h25</td><td>Sistema PJe de 1º Grau</td></tr>
<tr><td>Do dia 16/02/2026 00h a 17/02/2026 17h46</td><td>Sistema PJe de 1º Grau</td></tr>
<tr><td>Dia 0611/2026 entre 09h02 e 09h23</td><td>Sist13ma PJe de 1º e 2º  Grau</td></tr>
<tr><td>Dia 23/01/2026 entre 09h e 00h</td><td>Sistema PJe de 1º e 2º Grau</td></tr>
</tbody></table>'''
CERT = '''<table><tr><th>DADOS</th><th>AMBIENTE</th><th>CERTIDÃO/PORTARIA</th></tr>
<tr><td>19/11/2025</td><td>1º GRAU e 2º GRAU</td><td><a href="/documentos/dpje/Certidoes_de_indisponibilidade/19NOV25.pdf">Obter</a></td></tr>
<tr><td>24 a 25/07/202</td><td>1º GRAU e 2º GRAU</td><td><a href="/documentos/dpje/Certidoes_de_indisponibilidade/24_25_JULHO_2025.pdf">Obter</a></td></tr>
<tr><td>02/03/2026</td><td>1º GRAU (somente na 1ª Subseção Judiciária do Estado de São Paulo)</td><td><a href="/documentos/dpje/02MAR26_2G.pdf">Portaria</a></td></tr>
<tr><td>16/03/2026 a 20/03/2026</td><td>1º e 2º GRAU (exceto competência exclusiva criminal)</td><td><a href="a.pdf">1º Grau</a> <a href="b.pdf">2º Grau</a></td></tr>
</table>'''


class Coletor(unittest.TestCase):
    def test_registro(self):
        r = M.ler_seti_html(SETI)
        a = [x for x in r if x['data'] == '2025-12-05'][0]
        self.assertEqual((a['inicio'], a['fim'], a['graus']), ('09:00', '09:25', ['1G']))
        dois = [x for x in r if x['data'] in ('2026-02-16', '2026-02-17')]
        self.assertEqual([(x['data'], x['inicio'], x['fim']) for x in dois], [('2026-02-16', '00:00', '24:00'), ('2026-02-17', '00:00', '17:46')])
        sem_barra = [x for x in r if x['data'] == '2026-11-06'][0]
        self.assertEqual(sem_barra['graus'], ['1G', '2G']); self.assertIn('duvida', sem_barra)
        meia_noite = [x for x in r if x['data'] == '2026-01-23'][0]
        self.assertEqual(meia_noite['fim'], '24:00'); self.assertIn('duvida', meia_noite)

    def test_certidoes(self):
        c = M.ler_cert_html(CERT)
        self.assertEqual(len(c), 4)
        self.assertEqual((c[0]['de'], c[0]['graus'], c[0]['links'][0]['url']), ('2025-11-19', ['1G', '2G'], 'https://www.trf3.jus.br/documentos/dpje/Certidoes_de_indisponibilidade/19NOV25.pdf'))
        self.assertEqual((c[1]['de'], c[1]['ate']), ('2025-07-24', '2025-07-25'))
        self.assertTrue(c[2]['restrita']); self.assertEqual(c[2]['tipo'], 'Portaria')
        self.assertEqual((c[3]['de'], c[3]['ate'], c[3]['restrita'], c[3]['excecao']), ('2026-03-16', '2026-03-20', False, 'exceto competência exclusiva criminal'))

    def test_base_gravada(self):
        import json
        b = json.loads(M.JSON_P.read_text(encoding='utf-8'))
        self.assertTrue(any(r['data'] == '2025-12-05' for r in b['registros']))
        self.assertFalse(any(r['data'] == '2025-12-04' for r in b['registros']))
        self.assertTrue(any(c['de'] == '2025-11-19' for c in b['certidoes']))
        self.assertEqual(M.JS_P.read_text(encoding='utf-8'), M.JS_EXT.read_text(encoding='utf-8'))


if __name__ == '__main__':
    unittest.main()
