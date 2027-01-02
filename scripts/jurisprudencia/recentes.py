#!/usr/bin/env python3
"""Ementário recente da Turma para o conector (api/mcp.js › ver_ementario): os julgados mais novos de cada
gabinete (Gab. A, o Relator; Gabs. B e C), com o básico de cada precedente: assunto, resultado, tese e a parte inicial da ementa
(ou o dispositivo da monocrática). Assunto e tese vêm do Ementário curado (precedentes.jsonl) quando o julgado está nele; a classe
do resultado usa as mesmas expressões do site (ementario.js › classRes). O precedente inteiro abre no Compendium ou no Amicus.
Gerado na publicação (vercel-caput.yml) em site/api/_ementario.json; não fica no Git. Sem nomes de partes: da monocrática
só entra o dispositivo, e não a abertura."""
import argparse, gzip, json, re, unicodedata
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
GENERICO = re.compile(r"^(direito|(previdenci|tribut|administrat|constituci|assistenci|aduaneir)[^ ]*( e .{0,40})?$|processual|processo civil|apela[çc]|remessa|reexame|agravo|embargos de declara|acordao|ac[óo]rd[ãa]o|recurso|mandado de seguran|a[çc][ãa]o (ordin|civil|de)|ementa|ju[íi]zo de retrata)", re.I)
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


def sem_timbre(x):
    # alguns documentos trazem o cabeçalho do PJe antes da ementa
    x = limpa(x)
    if re.match(r"poder judici|tribunal regional", x, re.I):
        m = re.search(r"\bE\s?M\s?E\s?N\s?T\s?A\b\s*[:.\-]?\s*|(?=\bDIREITO [A-ZÀ-Ú]{5})", x)
        x = x[m.end():] if m else ""
    return re.sub(r"^E\s?M\s?E\s?N\s?T\s?A\b\s*[:.\-]?\s*", "", x)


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


def nz(x):
    return unicodedata.normalize("NFD", str(x or "")).encode("ascii", "ignore").decode().lower()


# as mesmas expressões de ementario.js › classRes, na mesma ordem
CLASSES = [("Prejudicado", r"prejudicad|perda (superveniente )?(de |do )?objeto"),
           ("Embargos acolhidos", r"^(?=.*embarg)(?=.*acolh)(?!.*rejeit)(?!.*nao acolh)"),
           ("Embargos rejeitados", r"rejeit\w*\s+(os\s+)?embarg|embarg[^.]{0,40}rejeit"),
           ("Parcialmente provido", r"parcial\s+provimento|provimento\s+parcial|parcialmente\s+provid|provid\w*\s+em\s+parte|parcial\s+procedencia"),
           ("Não conhecido", r"nao\s+conhe|nao\s+conhecimento|deix\w+\s+de\s+conhec"),
           ("Seguimento negado", r"neg\w*\s*(-?lhe\s+)?seguimento"),
           ("Desprovido", r"neg\w*\s*(-?lhe\s+)?(\w+\s+){0,2}provimento|desprov|improv"),
           ("Provido", r"(dar|deu|dou|dando|deram|dado)\s*(-?lhe\s+)?(\w+\s+){0,2}provimento|provejo|\bprovid[oa]s?\b"),
           ("Extinção", r"extin")]
CURADO = {"desprovido": "Desprovido", "provido": "Provido", "parcialmente provido": "Parcialmente provido", "rejeitados": "Embargos rejeitados",
          "acolhidos": "Embargos acolhidos", "prejudicado/extinto": "Prejudicado", "não conhecido": "Não conhecido"}


# nomes do catálogo que só se entendem dentro da árvore do site
CURTO = {"Rural": "Aposentadoria por idade rural", "Híbrida": "Aposentadoria por idade híbrida", "Índice de 28,86% Lei 8.622/1993 e 8.627/1993": "Índice de 28,86%"}


def principal(x):
    """O recurso principal teve resultado próprio e só o acessório ficou prejudicado (ementario.js › resPrincipal)."""
    x = re.sub(r"\b(que|qual|quais)\s+(lhes?\s+)?(neg|deu|dar|rejeit|acolh|nao\s+conhec)\w*", " ", x)
    return bool(re.search(r"\b(neg(o|ou|ar|ando)|dou|deu|dar|dando)\s*(-?lhes?\s+)?(\w+\s+){0,2}provimento|\bprovid\w*\s+em\s+parte|\brejeit\w*\s+(os\s+)?embarg|\bacolh\w*\s+(parcialmente\s+)?(os\s+)?embarg", x)
                or not re.search(r"perda (superveniente )?(de |do )?objeto|superveniente perda", x) and re.match(r"((?!prejudicad).)*\b(nao\s+conhec|nao\s+conheco|deix\w+\s+de\s+conhec)", x, re.S))


def classe_res(x):
    x = nz(x)
    return next((n for n, rx in CLASSES if re.search(rx, x, re.S) and not (n == "Prejudicado" and principal(x))), "Outro")


def curados():
    out = {}
    for linha in open(RAIZ / "precedentes/precedentes.jsonl", encoding="utf-8"):
        x = json.loads(linha)
        t = "A" if re.match("voto", x.get("pronunciamento") or "Voto", re.I) else "M"
        out.setdefault((re.sub(r"\D", "", x.get("processo") or ""), t), []).append(x)
    return out


def corta(x, n):
    x = limpa(x)
    return x if len(x) <= n else x[:n].rsplit(" ", 1)[0].rstrip(" ,;:(") + "…"


def tese(em):
    m = re.search(r"Teses? de julgamento:\s*(?!Dispositivos? (?:relevantes?|legais?|citados?)|Jurisprud[êe]ncia)(.+?)(?:\s*_{3,}|\s*Dispositivos? (?:relevantes?|legais?|citados?)|\s*Jurisprud[êe]ncia relevante|$)", em, re.I)
    return re.sub(r"^[\s:“”\"']+|[\s“”\"']+$", "", m.group(1)) if m else ""


def item(r, tipo, gab, relator, cur):
    em = sem_timbre(r.get("ementa")) if tipo == "A" else limpa(r.get("dispositivo"))
    if tipo == "A":
        r = dict(r, ementa=em)
    d = r.get("data_iso") or r.get("data_julgamento_iso") or r.get("data_decisao_iso") or ""
    res = resultado(r) if tipo == "A" else em
    # o mesmo processo pode ter dois julgados (o recurso e os embargos): vale o curado da mesma data, ou nenhum
    c = next((x for x in cur.get((re.sub(r"\D", "", r.get("numero_processo") or ""), tipo), []) if x.get("dataJulgamento") == d), {}) if gab == "A" else {}
    partes = titulo(resumo(r, tipo), tipo).split(". ", 1) if tipo == "A" else [titulo(resumo(r, tipo), tipo)]
    ass = re.sub(r"\s*\(Art[^)]*\)", "", limpa(c.get("assunto")))
    ass = (CURTO.get(ass) or frase(ass)) if ass else partes[0]
    det = limpa((c.get("catalogacao") or {}).get("temaRotulo")) if c.get("assunto") else (partes[1] if len(partes) > 1 else "")
    return {"id": r["id"], "t": tipo, "n": r.get("numero_processo") or "", "c": r.get("classe_sigla") or "", "d": d, "g": gab, "rl": relator, "m": materia(em if tipo == "A" else "") or (materia("Direito " + c["ramoDireito"]) if c.get("ramoDireito") else ""),
            "a": corta(ass, 60), "x": corta("" if nz(det) == nz(ass) else det, 160), "k": CURADO.get(c.get("sentidoResultado") or "") or classe_res(res),
            "r": corta(c.get("resultado") or (res if tipo == "A" else ""), 260),
            "s": corta((c.get("curadoria") or {}).get("tese") or tese(em), 420), "e": corta(resumo(r, tipo), 420)}


def gerar(relator, collegium, n):
    cur = curados()
    tudo = [item(r, t, "A", "CARLOS MUTA", cur) for p, t in (("acordaos", "A"), ("monocraticas", "M")) for r in le(relator, p, t, n)]
    for p, t in (("acordaos", "A"), ("monocraticas", "M")):
        for r in le(collegium, p, t, n):
            g = re.match(r"Gab\. ([BC])\b", r.get("gabinete") or "")
            if g:
                tudo.append(item(r, t, g.group(1), limpa(r.get("relator")).upper(), cur))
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
    ap.add_argument("--n", type=int, default=1500, help="acórdãos por gabinete; monocráticas, a metade")
    a = ap.parse_args()
    L = gerar(RAIZ / "precedentes/jurisprudencia", RAIZ / "precedentes/collegium", a.n)
    assert L, "nenhum julgado recente"
    Path(a.saida).write_text(json.dumps({"itens": L}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"ementário recente: {len(L)} julgados, de {L[-1]['d']} a {L[0]['d']}")


if __name__ == "__main__":
    main()
