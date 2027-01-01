#!/usr/bin/env python3
"""Ementário recente da Turma para o conector (api/mcp.js › ver_ementario e ver_ementa): os julgados mais novos de cada
gabinete (Gab. A, o Relator; Gabs. B e C), com a ementa inteira do acórdão ou o dispositivo da monocrática.
Gerado na publicação (vercel-caput.yml) em site/api/_ementario.json; não fica no Git. Sem nomes de partes: da monocrática
só entra o dispositivo, e não a abertura."""
import argparse, gzip, json, re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
# ramo do direito, pela primeira frase da ementa (ou pelo dispositivo, quando não há ementa)
MATERIAS = [("Previdenciário", r"previdenci|assistencial"), ("Tributário", r"tribut[áa]ri|execu[çc][ãa]o fiscal|aduaneir"),
            ("Administrativo", r"administrativ|servidor|militar|ambiental|constitucional"),
            ("Civil", r"civil|consumidor|banc[áa]ri|habita[çc]|contrat")]


def limpa(s):
    return re.sub(r"\s+", " ", str(s or "")).strip()


def materia(ementa):
    alto = limpa(ementa)[:260]
    primeira = re.sub(r"processual civil|processo civil", "", alto.split(".")[0], flags=re.I)
    if re.search(r"medicament|sa[úu]de suplementar|\bsus\b", alto, re.I):
        return "Saúde"
    for trecho in (primeira, re.sub(r"processual civil|processo civil", "", alto, flags=re.I)):
        for nome, rx in MATERIAS:
            if re.search(rx, trecho, re.I):
                return nome
    return "Processual" if re.match(r"direito|processual|processo", alto, re.I) else ""


# título curto para a lista: os verbetes que dizem a matéria, sem a classe e o ramo, em caixa baixa
GENERICO = re.compile(r"^(direito|processual|processo civil|apela[çc]|remessa|reexame|agravo|embargos de declara|recurso|mandado de seguran|a[çc][ãa]o (ordin|civil|de)|ementa|ju[íi]zo de retrata)", re.I)
SIGLAS = set("INSS BPC LOAS SUS FGTS CEF STF STJ TNU EC CDA ICMS PIS COFINS INCRA IBAMA ANTT ANATEL ANVISA CNIS DER DIB DII PPP EPI SFH MCMV FAR FIES OAB CREA CRM CPC CF IRPF IRPJ CSLL IPI ISS MS MP LC CNJ TRF GDASS RMI RPPS RGPS CTPS IN UFMS IFMS DNIT FUNAI FUNASA IRDR PAD NB TR IPCA INPC SELIC".split())
DIZ = re.compile(r"\b(nego|dou|julgo|n[ãa]o conhe[çc]o|conhe[çc]o|homologo|defiro|indefiro|declino|rejeito|acolho|extingo|reconhe[çc]o|determino|concedo|anulo|reconsidero)\b", re.I)


def frase(x):
    p = [w if re.sub(r"\W", "", w) in SIGLAS or re.search(r"\d|^[IVXLC]+\W*$", w) or "/" in w else w.lower() for w in x.split()]
    x = " ".join(p)
    return x[:1].upper() + x[1:]


def titulo(s, tipo):
    if tipo == "M":
        m = DIZ.search(s)
        return frase_livre(s[m.start():] if m else s)
    v = [x.strip(" .") for x in re.split(r"\.(?:\s+|$)", s)]
    bons = [x for x in v if len(x) > 3 and not GENERICO.match(x)] or v
    return ". ".join(frase(x) for x in bons)[:220]


def frase_livre(x):
    x = x.strip(" .")[:220]
    return x[:1].upper() + x[1:]


def resumo(r, tipo):
    if tipo == "A":
        # "I. CASO EM EXAME" abre o corpo da ementa; antes dele está a verbetação
        return limpa(re.split(r"\bI\s*[.\-–]\s*CASO EM EXAME", limpa(r.get("ementa")), flags=re.I)[0])
    return limpa(re.split(r"\b(?:Publique-se|Comunique-se|Intimem?-se|Oportunamente)\b", limpa(r.get("dispositivo")))[0])


def resultado(r):
    x = limpa(r.get("resultado")) or limpa(r.get("resultado_colegiado"))
    m = re.search(r"por (?:unanimidade|maioria)[^.;]*", x, re.I)
    return (m.group(0) if m else x)[:200].split(", nos termos")[0]


def le(pasta, nome, tipo, n):
    out = []
    for f in sorted((pasta / nome).glob("*.json.gz"), reverse=True):
        out += json.load(gzip.open(f, "rt", encoding="utf-8"))["registros"]
        if len(out) > 6 * n:
            break
    return out


def item(r, tipo, gab, relator):
    em = limpa(r.get("ementa")) if tipo == "A" else limpa(r.get("dispositivo"))
    d = r.get("data_iso") or r.get("data_julgamento_iso") or r.get("data_decisao_iso") or ""
    return {"id": r["id"], "t": tipo, "n": r.get("numero_processo") or "", "c": r.get("classe_sigla") or "", "d": d, "g": gab, "rl": relator,
            "m": materia(em), "a": titulo(resumo(r, tipo), tipo), "r": resultado(r) if tipo == "A" else "", "e": em[:6000]}


def gerar(relator, collegium, n):
    tudo = [item(r, t, "A", "CARLOS MUTA") for p, t in (("acordaos", "A"), ("monocraticas", "M")) for r in le(relator, p, t, n)]
    for p, t in (("acordaos", "A"), ("monocraticas", "M")):
        for r in le(collegium, p, t, n):
            g = re.match(r"Gab\. ([BC])\b", r.get("gabinete") or "")
            if g:
                tudo.append(item(r, t, g.group(1), limpa(r.get("relator")).upper()))
    tudo = [x for x in tudo if x["n"] and x["d"] and x["e"]]
    tudo.sort(key=lambda x: (x["d"], x["id"]), reverse=True)
    conta, out = {}, []
    for x in tudo:
        k = (x["g"], x["t"])
        conta[k] = conta.get(k, 0) + 1
        if conta[k] <= (n if x["t"] == "A" else n // 2):
            out.append(x)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--saida", required=True)
    ap.add_argument("--n", type=int, default=300, help="acórdãos por gabinete; monocráticas, a metade")
    a = ap.parse_args()
    L = gerar(RAIZ / "precedentes/jurisprudencia", RAIZ / "precedentes/collegium", a.n)
    assert L, "nenhum julgado recente"
    Path(a.saida).write_text(json.dumps({"itens": L}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"ementário recente: {len(L)} julgados, de {L[-1]['d']} a {L[0]['d']}")


if __name__ == "__main__":
    main()
