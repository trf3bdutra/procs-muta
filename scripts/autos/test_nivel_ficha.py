import gzip, json, os, sys, tempfile, unittest
sys.path.insert(0, os.path.dirname(__file__))
from nivel_ficha import nivel, aplicar


def arq(d, cnj, lista, faltam):
    p = os.path.join(d, cnj + '.json.gz')
    with gzip.open(p, 'wt') as f:
        json.dump({'cnj': cnj, 'extraido_em': '2026-11-26T10:00:00Z', 'lista': json.dumps(lista), 'faltam': faltam, 'texto': 'x'}, f)
    return p


class Nivel(unittest.TestCase):
    def test_niveis(self):
        L = [['1', 'Sentença', 'Sentença'], ['2', 'Apelação', 'Apelação'], ['3', 'Documento Comprobatório', 'Foto']]
        with tempfile.TemporaryDirectory() as d:
            self.assertEqual(nivel(arq(d, 'A', L, []))[1]['nivel'], 'Completo')
            self.assertEqual(nivel(arq(d, 'B', L, ['3']))[1]['nivel'], 'Lacunas em peças secundárias')
            c, v = nivel(arq(d, 'C', L, ['2', '3']))
            self.assertEqual(v['nivel'], 'Peça essencial sem texto'); self.assertEqual(v['essenciais'], '2 (Apelação)')
            ficha = {'registros': [{'processo': 'C', 'origem': {'Autos - Extraído em': '2026-11-01', 'Autos - Total': '1'}}]}
            self.assertEqual(aplicar(ficha, {'C': v, 'X': v}), 1)
            o = ficha['registros'][0]['origem']
            self.assertEqual(o['Autos - Inteiro teor'], 'Peça essencial sem texto')
            self.assertEqual((o['Autos - Extraído em'], o['Autos - Total']), ('2026-11-26', '3'))
            self.assertEqual(aplicar(ficha, {'C': v}), 0)


if __name__ == '__main__':
    unittest.main()
