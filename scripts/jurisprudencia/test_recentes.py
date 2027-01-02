"""python3 -m unittest scripts/jurisprudencia/test_recentes.py"""
import re, subprocess, sys, json, unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import recentes as R

CASOS = [
    ("por unanimidade, negou provimento ao agravo de instrumento e julgou prejudicado o agravo interno", "Desprovido"),
    ("por unanimidade, julgou prejudicado o agravo interno e negou provimento à apelação", "Desprovido"),
    ("por unanimidade, deu provimento à remessa oficial e julgou prejudicada a apelação fazendária", "Provido"),
    ("por unanimidade, deu parcial provimento ao agravo de instrumento, prejudicado o agravo interno", "Parcialmente provido"),
    ("por unanimidade, rejeitou os embargos de declaração e julgou prejudicado o agravo interno", "Embargos rejeitados"),
    ("não conheço do agravo de instrumento, e julgo prejudicado o agravo interno", "Não conhecido"),
    ("julgo prejudicado o agravo de instrumento e dele não conheço", "Prejudicado"),
    ("julgo prejudicado o agravo, diante da sentença que deu provimento ao pedido", "Prejudicado"),
    ("julgou o processo extinto, sem resolução do mérito, restando prejudicada a apelação", "Prejudicado"),
    ("não conheço do agravo de instrumento, em razão da perda superveniente do objeto", "Prejudicado"),
    ("julgo prejudicado o agravo de instrumento por perda superveniente do objeto", "Prejudicado"),
]


class Recentes(unittest.TestCase):
    def test_resultado_do_recurso_principal(self):
        for texto, espera in CASOS:
            self.assertEqual(R.classe_res(texto), espera, texto)

    def test_site_e_widget_com_a_mesma_regra(self):
        fonte = (R.RAIZ / "apoio/modus-operandi/fonte/ementario.js").read_text(encoding="utf-8")
        js = re.search(r"function resPrincipal\(s\)\{.*?\n\}\nfunction classRes\(r\)\{.*?\n\}", fonte, re.S).group(0)
        js = "const nz=x=>String(x||'').normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase();" + js + ";console.log(JSON.stringify(" + json.dumps([c[0] for c in CASOS]) + ".map(classRes)))"
        out = json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True, check=True).stdout)
        self.assertEqual(out, [c[1] for c in CASOS])

    def test_tese_so_com_o_rotulo(self):
        self.assertEqual(R.tese("as teses de julgamento de casos repetitivos definidas pelo art. 928 do CPC. 9. A tutela exige perigo."), "")
        self.assertEqual(R.tese("Recurso desprovido. Tese de julgamento: Dispositivos relevantes citados: CF/1988, art. 5º."), "")
        self.assertEqual(R.tese("Recurso desprovido. Tese de julgamento: “A prova é necessária.” Dispositivos relevantes citados: CPC."), "A prova é necessária.")


if __name__ == "__main__":
    unittest.main()
