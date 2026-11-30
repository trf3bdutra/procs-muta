import os, sys, unittest
sys.path.insert(0, os.path.dirname(__file__))
from reabrir_triagem import aplicar, gatilho


class Reabrir(unittest.TestCase):
    def test_gatilhos(self):
        for t in ['Recebidos com Embargos de Declaração', '[ED] Minutar ato judicial', '[Ag. Int] Minutar ato judicial',
                  'Recebidos para juízo de retratação']:
            self.assertTrue(gatilho(t), t)
        for t in ['[Sessão - ED] Aguardando a sessão', '[Sessão] Aguardando a sessão', 'Triagem de Gabinete', 'Minutar ato judicial']:
            self.assertFalse(gatilho(t), t)

    def test_reabre_uma_vez_e_respeita_triagem_nova(self):
        ficha = {'registros': [
            {'processo': 'A', 'triagem': {'Status da triagem': 'Triado', 'Destino - Confirmado em': '2026-10-01'}},
            {'processo': 'B', 'triagem': {'Status da triagem': 'Triado', 'Destino - Confirmado em': '2026-11-20'}},
            {'processo': 'C', 'triagem': {'Status da triagem': 'A reconferir'}},
            {'processo': 'D', 'triagem': {'Status da triagem': 'Triado'}},
            {'processo': 'E', 'triagem': {'Status da triagem': 'Triado', 'Tipo de Julgamento': 'Embargos de Declaração'}},
        ]}
        fonte = [{'processo': p, 'tarefa_atual': 'Recebidos com Embargos de Declaração', 'data_entrada_tarefa': '2026-11-10'} for p in 'ABCE']
        fonte.append({'processo': 'D', 'tarefa_atual': '[Sessão - ED] Aguardando a sessão', 'data_entrada_tarefa': '2026-11-10'})
        mud = aplicar(ficha, fonte)
        R = {r['processo']: r['triagem'] for r in ficha['registros']}
        self.assertEqual([m[0] for m in mud], ['A'])
        self.assertEqual(R['A']['Status da triagem'], 'A triar')
        self.assertEqual(R['B']['Status da triagem'], 'Triado')
        self.assertEqual(R['D']['Status da triagem'], 'Triado')
        R['A']['Status da triagem'] = 'Triado'  # a pessoa triou de novo, ainda na mesma tarefa
        self.assertEqual(aplicar(ficha, fonte), [])
        self.assertEqual(R['A']['Status da triagem'], 'Triado')


if __name__ == '__main__':
    unittest.main()
