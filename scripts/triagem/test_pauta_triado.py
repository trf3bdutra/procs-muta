import os, sys, unittest
sys.path.insert(0, os.path.dirname(__file__))
import json, tempfile
from pauta_triado import aplicar, cnjs_pautados


class PautaTriado(unittest.TestCase):
    def test_pautado_vira_triado_sem_trocar_destino_nem_reconferencia(self):
        ficha = {'registros': [
            {'processo': 'A', 'triagem': {'Status da triagem': ''}, 'producao': {'Destino': ''}},
            {'processo': 'B', 'triagem': {'Status da triagem': 'A triar'}, 'producao': {'Destino': 'Monocrática'}},
            {'processo': 'C', 'triagem': {'Status da triagem': 'A reconferir'}, 'producao': {'Destino': 'Sessão'}},
            {'processo': 'D', 'triagem': {'Status da triagem': 'Triado'}, 'producao': {'Destino': 'Sessão'}},
            {'processo': 'E', 'triagem': {}, 'producao': {}},
        ]}
        mud = aplicar(ficha, {'A': '2026-12-07', 'B': '2026-12-07', 'C': '2026-12-07', 'D': '2026-12-07', 'N': '2026-12-15'})
        R = {r['processo']: r for r in ficha['registros']}
        self.assertEqual(R['A']['triagem']['Status da triagem'], 'Triado'); self.assertEqual(R['A']['producao']['Destino'], 'Sessão')
        self.assertEqual(R['B']['triagem']['Status da triagem'], 'Triado'); self.assertEqual(R['B']['producao']['Destino'], 'Monocrática')
        self.assertEqual(R['C']['triagem']['Status da triagem'], 'A reconferir')
        self.assertNotIn('E', [m[0] for m in mud])
        self.assertNotIn('N', R, 'processo fora da ficha não ganha registro novo')
        self.assertEqual(sorted(m[0] for m in mud), ['A', 'B'])
        self.assertNotIn('Destino - Confirmado por', R['A']['triagem'])

    def test_sessao_ja_realizada_nao_conta(self):
        with tempfile.TemporaryDirectory() as d:
            for data, cnj in [('2026-11-13', 'VELHO'), ('2026-11-30', 'HOJE'), ('2026-12-07', 'FUTURO')]:
                json.dump({'itens': [{'cnj': cnj}], 'previa': [{'cnj': 'PREVIA'}]}, open(os.path.join(d, data + '.json'), 'w'))
            json.dump({'x': 1}, open(os.path.join(d, 'calendario.json'), 'w'))
            self.assertEqual(cnjs_pautados(d, '2026-11-30'), {'HOJE': '2026-11-30', 'FUTURO': '2026-12-07'})


if __name__ == '__main__':
    unittest.main()
