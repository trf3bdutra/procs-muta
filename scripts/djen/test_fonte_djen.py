"""Testes de scripts/djen/fonte_djen.py (DJEN no acervo fonte).  python3 -m unittest scripts/djen/test_fonte_djen.py"""
import gzip, json, sys, tempfile, unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "jurisprudencia"))
import fonte_djen as F  # noqa: E402
import djen  # noqa: E402

P1, P2, P3 = "5000001-11.2024.4.03.6000", "5000002-22.2024.4.03.6000", "5000003-33.2024.4.03.6000"


def item(p, tipo, dia, link, nome, polo="A", adv=None, iid=1):
    return {"id": iid, "idOrgao": 101584, "nomeOrgao": "Gab. A da Turma Regional de Mato Grosso do Sul",
            "numeroprocessocommascara": p, "tipoDocumento": tipo, "tipoComunicacao": "Intimação",
            "data_disponibilizacao": dia, "link": link, "nomeClasse": "APELAÇÃO CÍVEL", "codigoClasse": 198,
            "texto": "PODER JUDICIÁRIO ... RELATOR: Gab. A - DES. FED. CARLOS MUTA APELANTE: FULANO DECISÃO Vistos.",
            "destinatarios": [{"nome": nome, "polo": polo}],
            "destinatarioadvogados": [{"advogado": {"nome": adv, "numero_oab": "123", "uf_oab": "MS"}}] if adv else []}


class FonteDjen(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        (self.tmp / "acervo/djen/entrada").mkdir(parents=True)
        fonte = {"schema": "gabA.acervo", "colunas": ["Processo"], "registros": [
            {"id": "acv-1", "processo": P1, "tarefa_atual": "Minutar"},
            {"id": "acv-2", "processo": P2, "DJEN · Publicações": "9", "outra": "fica"}]}
        (self.tmp / "acervo/fonte.json").write_text(json.dumps(fonte, ensure_ascii=False), encoding="utf-8")

    def lote(self, nome, itens):
        with gzip.open(self.tmp / "acervo/djen/entrada" / nome, "wt", encoding="utf-8") as f:
            json.dump([djen.bruto(i) for i in itens], f, ensure_ascii=False)

    def fonte(self):
        return {r["processo"]: r for r in json.loads((self.tmp / "acervo/fonte.json").read_text(encoding="utf-8"))["registros"]}

    def test_bruto_le_campos_e_data_da_assinatura(self):
        b = djen.bruto(item(P1, "Despacho", "2026-12-10", "https://pje?x=26120914000&ca=1", "INSS", "P", "DR. ADV"))
        self.assertEqual((b["p"], b["t"], b["tc"], b["d"], b["a"]), (P1, "Despacho", "Intimação", "2026-12-10", "2026-12-09"))
        self.assertEqual(b["adv"], [{"nome": "DR. ADV", "oab": "123", "uf": "MS"}])
        self.assertIn("CARLOS MUTA", b["rel"])

    def test_repeticao_por_destinatario_vira_um_documento(self):
        base, novas = F.consolidar([djen.bruto(item(P1, "Despacho", "2026-12-10", "https://pje?x=26120914&ca=a", "FULANO", iid=1)),
                                    djen.bruto(item(P1, "Despacho", "2026-12-10", "https://pje?x=26120914&ca=b", "INSS", "P", iid=2))])
        self.assertEqual(novas, 1)
        (c,) = base[F.dig(P1)].values()
        self.assertEqual([d["nome"] for d in c["dest"]], ["FULANO", "INSS"])
        self.assertEqual(c["ids"], [1, 2])

    def test_aplica_so_a_quem_esta_na_fonte_e_atualiza(self):
        self.lote("20261211-010000.json.gz", [
            item(P1, "Despacho", "2026-11-03", "https://pje?x=26110110", "FULANO", adv="DR. A", iid=1),
            item(P1, "Acórdão", "2026-12-10", "https://pje?x=26120511", "INSS", "P", iid=2),
            item(P2, "Decisão Monocrática Terminativa com Resolução de Mérito", "2026-12-01", "https://pje?x=26112710", "BELTRANO", iid=3),
            item(P3, "Despacho", "2026-12-01", "https://pje?x=26112712", "FORA DA FONTE", iid=4)])
        rel = F.main(["--raiz", str(self.tmp), "--aplicar"])
        f = self.fonte()
        self.assertNotIn(P3, f)                                   # não acrescenta processo à fonte
        r1 = f[P1]
        self.assertEqual(r1["DJEN · Publicações"], "2")
        self.assertEqual(r1["DJEN · Última disponibilização"], "2026-12-10")
        self.assertEqual(r1["DJEN · Último documento"], "Acórdão")
        self.assertEqual(r1["DJEN · Último documento assinado em"], "2026-12-05")
        self.assertTrue(r1["DJEN · Último acórdão"].startswith("Acórdão · disponibilizado em 10/12/2026"))
        self.assertTrue(r1["DJEN · Último despacho"].startswith("Despacho · disponibilizado em 03/11/2026"))
        self.assertIn("DR. A (OAB 123/MS)", r1["DJEN · Advogados"])
        self.assertEqual(r1["tarefa_atual"], "Minutar")           # os demais campos não mudam
        self.assertEqual(f[P2]["DJEN · Publicações"], "1")         # atualizado
        self.assertEqual(f[P2]["DJEN · Monocráticas"], "1")
        self.assertEqual(f[P2]["outra"], "fica")
        self.assertEqual(rel["fonte"]["com_djen_novos"], 1)
        self.assertEqual(rel["fonte"]["atualizados"], 1)
        self.assertEqual(list((self.tmp / "acervo/djen/entrada").glob("*.json.gz")), [])   # lote consumido
        hist = F.ler_gz(self.tmp / "acervo/djen/processos.json.gz")
        self.assertEqual(hist["totais"], {"processos": 3, "comunicacoes": 4})     # o histórico guarda também o de fora
        csv = (self.tmp / "acervo/fonte.csv").read_text(encoding="utf-8")
        self.assertIn("DJEN · Última disponibilização", csv.splitlines()[0])

    def test_segunda_passada_sem_mudanca_nao_regrava_e_nada_se_apaga(self):
        self.lote("a.json.gz", [item(P1, "Despacho", "2026-11-03", "https://pje?x=26110110", "FULANO")])
        F.main(["--raiz", str(self.tmp), "--aplicar"])
        antes = (self.tmp / "acervo/fonte.json").read_text(encoding="utf-8")
        rel = F.main(["--raiz", str(self.tmp), "--aplicar", "--so-fonte"])
        self.assertEqual(rel["fonte"]["iguais"], 1)
        self.assertEqual((self.tmp / "acervo/fonte.json").read_text(encoding="utf-8"), antes)
        # lote seguinte só com outro processo: o histórico do primeiro permanece
        self.lote("b.json.gz", [item(P2, "Despacho", "2026-12-11", "https://pje?x=26121110", "X")])
        F.main(["--raiz", str(self.tmp), "--aplicar"])
        self.assertEqual(self.fonte()[P1]["DJEN · Publicações"], "1")

    def test_saneia_e_sigiloso_sem_nomes(self):
        it = item(P1, "Despacho", "2026-12-10", "https://pje?x=26120914", "FULANO", adv="DR. A")
        it["texto"] = "CPF 123.456.789-00, fulano@exemplo.com, (67) 99999-1234 processo 5000001-11.2024.4.03.6000"
        b = djen.bruto(it)
        self.assertEqual(b["ini"], "CPF [CPF], [e-mail], [telefone] processo 5000001-11.2024.4.03.6000")
        d = json.loads((self.tmp / "acervo/fonte.json").read_text(encoding="utf-8"))
        d["registros"][0]["Sigiloso"] = "sim"
        (self.tmp / "acervo/fonte.json").write_text(json.dumps(d, ensure_ascii=False), encoding="utf-8")
        self.lote("s.json.gz", [it])
        F.main(["--raiz", str(self.tmp), "--aplicar"])
        r = self.fonte()[P1]
        self.assertEqual((r["DJEN · Destinatários"], r["DJEN · Advogados"], r["DJEN · Último texto"]), ("", "", ""))
        self.assertEqual(r["DJEN · Publicações"], "1")

    def ficha(self, regs):
        (self.tmp / "acervo/operacional.json").write_text(json.dumps({"registros": regs}, ensure_ascii=False, indent=1), encoding="utf-8")

    def lida(self):
        return {r["processo"]: r["producao"] for r in json.loads((self.tmp / "acervo/operacional.json").read_text(encoding="utf-8"))["registros"]}

    def test_assinatura_e_publicacao_da_monocratica_e_do_acordao_na_ficha(self):
        self.ficha([{"processo": P1, "producao": {"Destino": "Monocrática", "MINUTADO": "2026-12-01"}},
                    {"processo": P2, "producao": {"Destino": "Sessão", "Data da Liberação": "2026-11-20"}},
                    {"processo": P3, "producao": {"Destino": "Monocrática", "MINUTADO": "2026-12-01", "Data da Assinatura": "2026-12-02", "Assinado": "Sim"}}])
        self.lote("f.json.gz", [
            item(P1, "Decisão", "2026-11-05", "https://pje?x=26110410", "X", iid=1),                                  # antes da minuta: não vale
            item(P1, "Decisão Monocrática Terminativa com Resolução de Mérito", "2026-12-10", "https://pje?x=26120911", "X", iid=2),
            item(P2, "Acórdão", "2026-12-10", "https://pje?x=26120412", "Y", iid=3),
            item(P3, "Decisão", "2026-12-10", "https://pje?x=26120913", "Z", iid=4),                                  # outra data: não completa
            item(P3, "Decisão", "2026-12-03", "https://pje?x=26120214", "Z", iid=5)])
        rel = F.main(["--raiz", str(self.tmp), "--aplicar"])
        f = self.lida()
        self.assertEqual(f[P1]["Data da Assinatura"], "2026-12-09")
        self.assertEqual(f[P1]["Assinado"], "Sim")
        self.assertEqual(f[P1]["Publicado"], "Sim")
        self.assertIn("DJEN", f[P1]["DJEN - Registro"])
        self.assertEqual(f[P2]["Acórdão - Assinado"], "Sim")
        self.assertEqual(f[P2]["Acórdão - Publicado"], "Sim")
        self.assertEqual(f[P3]["Data da Assinatura"], "2026-12-02")       # o registrado pela equipe não muda
        if F.publicacoes(["2026-12-10"]):                                  # com Node: data da publicação pelo calendário
            self.assertEqual(f[P1]["Mono - Data da publicação"], "2026-12-11")
            self.assertEqual(f[P2]["Acórdão - Data da publicação"], "2026-12-11")
            self.assertEqual(f[P3]["Mono - Data da publicação"], "2026-12-04")
        self.assertEqual(rel["ficha"]["registrados"], 3)
        rel2 = F.main(["--raiz", str(self.tmp), "--aplicar", "--so-fonte"])  # segunda passada não repete
        self.assertEqual(rel2["ficha"]["registrados"], 0)

    def test_lote_ilegivel_vai_para_recusadas(self):
        (self.tmp / "acervo/djen/entrada/ruim.json.gz").write_bytes(b"isto nao e gzip")
        rel = F.main(["--raiz", str(self.tmp), "--aplicar"])
        self.assertEqual(len(rel["recusados"]), 1)
        self.assertTrue((self.tmp / "acervo/djen/entrada/recusadas/ruim.json.gz").exists())


if __name__ == "__main__":
    unittest.main()
