import gzip, json, sys, tempfile, unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import enxugar_arquivo as E


def grava(p, d):
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(d, ensure_ascii=False), encoding="utf-8")


class Enxugar(unittest.TestCase):
    def montar(self, raiz):
        reg = lambda n, saiu: {"processo": n, "origem": {"saiu_do_gabinete": saiu, "Recursos": "Apelação", "Outras peças": "x",
                                                         "Benefício - NB": "123"},
                               "triagem": {"Síntese Fática": "texto", "Tema": "Saúde", "META": "Meta 2"},
                               "producao": {"SERVIDOR": "Victor", "Lote - Observação": "obs", "Acórdão - Publicado": "Sim",
                                            "Data da Assinatura": "2026-01-02"},
                               "pauta": {"sessoes": "[...]", "Item (Pauta de Julgamento)": "3"}}
        grava(raiz / "acervo/operacional-arquivo.json", {"schema": "x", "registros": [
            reg("0000001-01.2025.4.03.6000", "2026-01-01"), reg("0000002-02.2025.4.03.6000", "2026-12-01"),
            reg("0000003-03.2025.4.03.6000", "2026-01-01")]})
        grava(raiz / "acervo/operacional.json", {"registros": [{"processo": "0000003-03.2025.4.03.6000"}]})
        for n in ("0000001-01.2025.4.03.6000", "0000002-02.2025.4.03.6000"):
            (raiz / "acervo/autos").mkdir(parents=True, exist_ok=True)
            with gzip.open(raiz / f"acervo/autos/{n}.json.gz", "wt") as f: f.write("{}")
        grava(raiz / "acervo/prontuarios/00000010120254036000.json", {})
        grava(raiz / "acervo/datajud/relatorios/2026-10-01.json", {})
        grava(raiz / "acervo/datajud/relatorios/2026-12-10.json", {})

    def test_simulacao_nao_mexe(self):
        with tempfile.TemporaryDirectory() as t:
            raiz = Path(t); self.montar(raiz)
            st = E.main(["--raiz", t, "--hoje", "2026-12-12"])
            self.assertEqual((st["enxugados"], st["autos_apagados"], st["prontuarios_apagados"], st["relatorios_datajud_apagados"]), (1, 1, 1, 1))
            self.assertTrue((raiz / "acervo/autos/0000001-01.2025.4.03.6000.json.gz").exists())
            self.assertIn("Síntese Fática", json.loads((raiz / "acervo/operacional-arquivo.json").read_text())["registros"][0]["triagem"])

    def test_aplica_mantendo_historico(self):
        with tempfile.TemporaryDirectory() as t:
            raiz = Path(t); self.montar(raiz)
            E.main(["--raiz", t, "--hoje", "2026-12-12", "--aplicar"])
            R = json.loads((raiz / "acervo/operacional-arquivo.json").read_text())["registros"]
            a, b, c = R
            self.assertEqual(a["pauta"], {"sessoes": "[...]", "Item (Pauta de Julgamento)": "3"})
            self.assertEqual(a["origem"]["Recursos"], "Apelação")
            self.assertNotIn("Benefício - NB", a["origem"]); self.assertNotIn("Outras peças", a["origem"])
            self.assertEqual(a["triagem"], {"Tema": "Saúde", "META": "Meta 2"})
            self.assertEqual(a["producao"], {"SERVIDOR": "Victor", "Acórdão - Publicado": "Sim", "Data da Assinatura": "2026-01-02"})
            self.assertEqual(a["origem"]["enxugado_em"], "2026-12-12")
            self.assertIn("Síntese Fática", b["triagem"])  # saiu há menos de 90 dias
            self.assertIn("Síntese Fática", c["triagem"])  # voltou ao gabinete (está no operacional)
            self.assertFalse((raiz / "acervo/autos/0000001-01.2025.4.03.6000.json.gz").exists())
            self.assertTrue((raiz / "acervo/autos/0000002-02.2025.4.03.6000.json.gz").exists())
            self.assertFalse((raiz / "acervo/prontuarios/00000010120254036000.json").exists())
            self.assertFalse((raiz / "acervo/datajud/relatorios/2026-10-01.json").exists())
            self.assertTrue((raiz / "acervo/datajud/relatorios/2026-12-10.json").exists())
            st = E.main(["--raiz", t, "--hoje", "2026-12-12", "--aplicar"])
            self.assertEqual((st["enxugados"], st["ja_enxugados"]), (0, 1))


if __name__ == "__main__":
    unittest.main()
