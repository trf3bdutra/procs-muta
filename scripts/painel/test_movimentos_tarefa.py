"""Testes de scripts/painel/movimentos_tarefa.py.  python3 -m unittest scripts/painel/test_movimentos_tarefa.py"""
import gzip, json, sys, tempfile, unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import movimentos_tarefa as M  # noqa: E402

A, B, C, D = "5000001-11.2024.4.03.6000", "5000002-22.2024.4.03.6000", "5000003-33.2024.4.03.6000", "5000004-44.2024.4.03.6000"


def fonte(*regs):
    return {"colunas": ["Processo"], "registros": [dict(r) for r in regs]}


class Movimentos(unittest.TestCase):
    def setUp(self):
        self.t = Path(tempfile.mkdtemp())
        (self.t / "acervo").mkdir()

    def roda(self, antes, depois):
        (self.t / "antes.json").write_text(json.dumps(antes, ensure_ascii=False), encoding="utf-8")
        (self.t / "acervo/fonte.json").write_text(json.dumps(depois, ensure_ascii=False), encoding="utf-8")
        return M.main(["--antes", str(self.t / "antes.json"), "--raiz", str(self.t), "--aplicar"])

    def hist(self):
        return json.loads(gzip.decompress((self.t / M.ARQ).read_bytes()))["processos"]

    def test_entrou_mudou_saiu_baixou(self):
        antes = fonte({"processo": A, "tarefa_atual": "Minutar"}, {"processo": B, "tarefa_atual": "Assinar"},
                      {"processo": C, "tarefa_atual": "Revisar"}, {"processo": "5000009-99.2024.4.03.6000", "tarefa_atual": "Igual"})
        depois = fonte({"processo": A, "tarefa_atual": "[Sessão] Aguardando a sessão", "data_entrada_tarefa": "2026-12-11"},
                       {"processo": B, "tarefa_atual": "", "saiu_da_tarefa_em": "2026-12-11"},
                       {"processo": D, "tarefa_atual": "Triagem", "data_entrada_tarefa": "2026-12-10"},
                       {"processo": "5000009-99.2024.4.03.6000", "tarefa_atual": "Igual"})
        cont = self.roda(antes, depois)
        self.assertEqual(cont, {"mudou": 1, "saiu": 1, "baixou": 1, "entrou": 1})
        h = self.hist()
        self.assertEqual(h[M.dig(A)][0]["ev"], "mudou")
        self.assertEqual((h[M.dig(A)][0]["de"], h[M.dig(A)][0]["para"], h[M.dig(A)][0]["em"]), ("Minutar", "[Sessão] Aguardando a sessão", "2026-12-11"))
        self.assertNotIn(M.dig("5000009-99.2024.4.03.6000"), h)
        f = {r["processo"]: r for r in json.loads((self.t / "acervo/fonte.json").read_text(encoding="utf-8"))["registros"]}
        self.assertEqual(f[A]["Tarefa · Última movimentação"], "Minutar → [Sessão] Aguardando a sessão em 11/12/2026")
        self.assertEqual(f[D]["Tarefa · Última movimentação"], "Entrou no gabinete em 10/12/2026 · Triagem")

    def test_historico_acumula_e_nao_repete(self):
        self.roda(fonte({"processo": A, "tarefa_atual": "Minutar"}), fonte({"processo": A, "tarefa_atual": "Revisar", "data_entrada_tarefa": "2026-12-01"}))
        self.roda(fonte({"processo": A, "tarefa_atual": "Minutar"}), fonte({"processo": A, "tarefa_atual": "Revisar", "data_entrada_tarefa": "2026-12-01"}))
        self.roda(fonte({"processo": A, "tarefa_atual": "Revisar"}), fonte({"processo": A, "tarefa_atual": "Assinar", "data_entrada_tarefa": "2026-12-05"}))
        self.assertEqual([e["para"] for e in self.hist()[M.dig(A)]], ["Revisar", "Assinar"])


if __name__ == "__main__":
    unittest.main()
