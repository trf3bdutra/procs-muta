#!/usr/bin/env python3
"""DJEN no acervo fonte: guarda as comunicações do Gab. A e completa acervo/fonte.json com elas.

Uso (na raiz do procs-muta):
  python3 scripts/djen/fonte_djen.py --aplicar             junta os lotes pendentes e aplica à fonte
  python3 scripts/djen/fonte_djen.py                       simula (mostra o que mudaria, não grava)
  python3 scripts/djen/fonte_djen.py --so-fonte --aplicar  só reaplica o histórico guardado à fonte (sem lotes)
                                                            (usado depois de cada carga do acervo fonte, para quem entrou)

Origem: os lotes que a coleta diária grava no computador do gabinete (scripts/jurisprudencia/coletar_djen.py), em
acervo/djen/entrada/AAAAMMDD-HHMMSS[-N].json.gz — lista de comunicações no formato de djen.bruto(): todos os tipos de
documento (despacho, decisão, acórdão, ato ordinatório…) publicados pelo Gab. A da Turma Regional de MS
(idOrgao 101584) no Diário de Justiça Eletrônico Nacional (DJEN, CNJ).

Regras:
- Histórico: acervo/djen/processos.json.gz guarda, por processo (só dígitos), uma entrada por documento publicado
  (mesmo link do PJe, ou, sem link, mesmo tipo, data e começo do texto). O DJEN repete a comunicação para cada
  destinatário; aqui os destinatários e advogados se juntam numa entrada só. Nada é apagado: comunicação nova
  entra, a já guardada é atualizada (destinatários somados, campos vazios preenchidos).
- Fonte: só completa quem já está em acervo/fonte.json (quem está no gabinete continua sendo decidido pela carga
  do PJe, scripts/painel/atualizar_fonte.py). Para esses, as colunas "DJEN · …" são acrescentadas ou atualizadas;
  quem não tem publicação guardada fica como está. Os demais campos não mudam.
- Ficha (acervo/operacional.json › producao): o DJEN registra a assinatura e a publicação, só em campo vazio (o que a
  equipe registrou nunca é trocado) e só para documento assinado depois do passo anterior registrado no app:
    monocrática (Destino = Monocrática, com MINUTADO): a primeira decisão do Gab. A assinada no dia do MINUTADO ou
      depois → "Data da Assinatura" (data lida do link), "Assinado" = Sim, "Mono - Data da publicação" e "Publicado" = Sim;
      com a assinatura já registrada pela equipe, só a decisão assinada nesse dia completa a publicação;
    acórdão (outro destino, com "Data da Liberação"): o primeiro acórdão assinado no dia da liberação ou depois →
      "Acórdão - Assinado" = Sim, "Acórdão - Data da publicação" e "Acórdão - Publicado" = Sim.
  A publicação é o primeiro dia com expediente depois da disponibilização, pelo calendário forense do gabinete
  (scripts/djen/publicacao.js; sem Node, fica sem a data e só o "Publicado"). A origem fica em "DJEN - Registro".
- Lotes processados saem de acervo/djen/entrada; lote ilegível vai para acervo/djen/entrada/recusadas/ com o motivo.
- Relatório da junção em acervo/djen/ultimo-relatorio.json.
- O procs-muta é público: o começo do texto vem sem CPF, e-mail e telefone (djen.saneia), e processo marcado como
  sigiloso na fonte não recebe nomes nem texto nas colunas (Último texto, Destinatários, Advogados).
- Datas em AAAA-MM-DD. "Disponibilização" é a data do DJEN; a publicação é o primeiro dia útil seguinte
  (Lei 11.419/2006, art. 4º, § 3º): calculada só para a ficha, como acima.
"""
import argparse, csv, gzip, io, json, os, re, sys
from datetime import datetime, timezone
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
COLS = [
    "DJEN · Publicações", "DJEN · Primeira disponibilização", "DJEN · Última disponibilização",
    "DJEN · Último documento", "DJEN · Última comunicação", "DJEN · Último documento assinado em",
    "DJEN · Último link", "DJEN · Último texto", "DJEN · Último despacho", "DJEN · Última decisão",
    "DJEN · Último acórdão", "DJEN · Acórdãos", "DJEN · Monocráticas", "DJEN · Relator",
    "DJEN · Classe", "DJEN · Destinatários", "DJEN · Advogados", "DJEN · Última coleta",
]
SIGILO_FORA = ("DJEN · Último texto", "DJEN · Destinatários", "DJEN · Advogados")
dig = lambda s: re.sub(r"\D", "", str(s or ""))


def agora():
    return datetime.now(timezone.utc).isoformat()


def chave(c):
    """Um documento = um link do PJe; sem link, tipo + data + começo do texto."""
    if c.get("l"):
        return "l:" + c["l"].split("&ca=")[0]
    return "t:%s|%s|%s" % (c.get("t", ""), c.get("d", ""), (c.get("ini") or "")[:120])


def _junta_lista(a, b, k):
    vistos = {tuple(x.get(j, "") for j in k) for x in a}
    for x in b or []:
        t = tuple(x.get(j, "") for j in k)
        if t not in vistos:
            vistos.add(t)
            a.append(x)
    return a


def junta(velho, novo):
    """Mesma comunicação vista de novo: soma destinatários e advogados, preenche o que faltava."""
    for k, v in novo.items():
        if k in ("dest", "adv"):
            continue
        if v not in (None, "", []) and velho.get(k) in (None, "", []):
            velho[k] = v
    if novo.get("d") and velho.get("d") and novo["d"] < velho["d"]:
        velho["d"] = novo["d"]   # fica a primeira disponibilização
    _junta_lista(velho.setdefault("dest", []), novo.get("dest"), ("nome", "polo"))
    _junta_lista(velho.setdefault("adv", []), novo.get("adv"), ("nome", "oab", "uf"))
    ids = set(velho.get("ids") or ([velho["id"]] if velho.get("id") is not None else []))
    if novo.get("id") is not None:
        ids.add(novo["id"])
    velho["ids"] = sorted(ids, key=str)
    return velho


def consolidar(itens, base=None):
    """Junta comunicações (lista de djen.bruto) no histórico {dígitos: {chave: comunicação}}. Devolve (base, novas)."""
    base = base if base is not None else {}
    novas = 0
    for c in itens or []:
        n = dig(c.get("p"))
        if len(n) != 20:
            continue
        c = dict(c)
        c.setdefault("dest", []); c.setdefault("adv", [])
        if c.get("id") is not None:
            c["ids"] = [c["id"]]
        k = chave(c)
        proc = base.setdefault(n, {})
        if k in proc:
            junta(proc[k], c)
        else:
            proc[k] = c
            novas += 1
    return base, novas


def ler_gz(p):
    with gzip.open(p, "rt", encoding="utf-8") as f:
        return json.load(f)


def grava_gz(p, obj):
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_name(p.name + ".tmp")
    with gzip.open(tmp, "wt", encoding="utf-8", compresslevel=9) as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
    os.replace(tmp, p)


def grava_json(p, obj):
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_name(p.name + ".tmp")
    tmp.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp, p)


def carregar_historico(raiz):
    p = raiz / "acervo/djen/processos.json.gz"
    if not p.exists():
        return {}
    doc = ler_gz(p)
    return {n: {chave(c): c for c in lst} for n, lst in (doc.get("processos") or {}).items()}


def salvar_historico(raiz, base, quando):
    procs = {n: sorted(cs.values(), key=lambda c: (c.get("d", ""), c.get("a", ""), c.get("t", ""))) for n, cs in sorted(base.items())}
    grava_gz(raiz / "acervo/djen/processos.json.gz", {
        "schema": "gabcmt.djen.processos", "versao": 1, "atualizado_em": quando,
        "orgao": {"idOrgao": 101584, "nome": "Gab. A da Turma Regional de Mato Grosso do Sul"},
        "fonte": "DJEN (CNJ) — comunicaapi.pje.jus.br/api/v1/comunicacao",
        "processos": procs, "totais": {"processos": len(procs), "comunicacoes": sum(len(v) for v in procs.values())}})


def _br(iso):
    return f"{iso[8:10]}/{iso[5:7]}/{iso[:4]}" if iso and len(iso) >= 10 else ""


def _ultimo(cs, rx):
    x = [c for c in cs if re.search(rx, c.get("t") or "", re.I)]
    return x[-1] if x else None


def _rot(c):
    if not c:
        return ""
    s = (c.get("t") or "") + " · disponibilizado em " + _br(c.get("d"))
    return s + (" · assinado em " + _br(c["a"]) if c.get("a") else "")


def colunas(cs, quando):
    """Colunas "DJEN · …" de um processo a partir das comunicações guardadas (em ordem de disponibilização)."""
    cs = sorted(cs, key=lambda c: (c.get("d", ""), c.get("a", "")))
    u = cs[-1]
    adv, dest = [], []
    for c in cs:
        _junta_lista(adv, c.get("adv"), ("nome", "oab", "uf"))
    _junta_lista(dest, u.get("dest"), ("nome", "polo"))
    rel = next((c.get("rel") for c in reversed(cs) if c.get("rel")), "")
    return {
        "DJEN · Publicações": str(len(cs)),
        "DJEN · Primeira disponibilização": cs[0].get("d", ""),
        "DJEN · Última disponibilização": u.get("d", ""),
        "DJEN · Último documento": u.get("t", ""),
        "DJEN · Última comunicação": u.get("tc", ""),
        "DJEN · Último documento assinado em": u.get("a", ""),
        "DJEN · Último link": u.get("l", ""),
        "DJEN · Último texto": (u.get("ini") or "")[:300],
        "DJEN · Último despacho": _rot(_ultimo(cs, r"^despacho")),
        "DJEN · Última decisão": _rot(_ultimo(cs, r"^decis")),
        "DJEN · Último acórdão": _rot(_ultimo(cs, r"^ac[óo]rd[ãa]o")),
        "DJEN · Acórdãos": str(sum(1 for c in cs if re.match(r"ac[óo]rd[ãa]o", c.get("t") or "", re.I))),
        "DJEN · Monocráticas": str(sum(1 for c in cs if re.match(r"decis[ãa]o monocr", c.get("t") or "", re.I))),
        "DJEN · Relator": rel,
        "DJEN · Classe": u.get("c", ""),
        "DJEN · Destinatários": "; ".join(d["nome"] + (f" ({d['polo']})" if d.get("polo") else "") for d in dest),
        "DJEN · Advogados": "; ".join(a["nome"] + (f" (OAB {a['oab']}/{a['uf']})" if a.get("oab") else "") for a in adv),
        "DJEN · Última coleta": quando,
    }


def aplicar_fonte(doc, base, quando):
    """Acrescenta ou atualiza as colunas DJEN de quem já está na fonte. Devolve o resumo."""
    regs = doc.setdefault("registros", [])
    novos = atualizados = iguais = sem = 0
    for r in regs:
        n = dig(r.get("processo") or r.get("Processo"))
        cs = list((base.get(n) or {}).values())
        if not cs:
            sem += 1
            continue
        cols = colunas(cs, quando)
        if str(r.get("Sigiloso") or "").strip().lower() in ("sim", "true", "1"):
            for k in SIGILO_FORA:   # processo sigiloso: sem nomes nem texto na fonte (o histórico fica com o DJEN)
                cols[k] = ""
        antes = {k: r.get(k) for k in COLS if k != "DJEN · Última coleta"}
        depois = {k: cols[k] for k in COLS if k != "DJEN · Última coleta"}
        if not any(r.get(k) for k in COLS):
            novos += 1
        elif antes != depois:
            atualizados += 1
        else:
            iguais += 1
            continue   # nada mudou: não mexe nem na data da coleta (evita commit vazio)
        r.update({k: v for k, v in cols.items()})
        r["atualizado_em"] = quando
    for k in COLS:
        if k not in doc.setdefault("colunas", []):
            doc["colunas"].append(k)
    if novos or atualizados:
        doc["atualizado_em"] = quando
    return {"na_fonte": len(regs), "com_djen_novos": novos, "atualizados": atualizados, "iguais": iguais, "sem_publicacao": sem}


RX_DEC = re.compile(r"^decis[ãa]o", re.I)
RX_ACO = re.compile(r"^ac[óo]rd[ãa]o", re.I)


def publicacoes(datas):
    """{disponibilização: publicação} pelo calendário forense do repositório (Node). Sem Node, devolve {}."""
    import shutil, subprocess
    datas = sorted({d for d in datas if d})
    if not datas or not shutil.which("node"):
        return {}
    try:
        r = subprocess.run(["node", str(RAIZ / "scripts/djen/publicacao.js")], input=json.dumps(datas), text=True,
                           capture_output=True, timeout=60, cwd=RAIZ)
        return json.loads(r.stdout or "{}") if r.returncode == 0 else {}
    except Exception:
        return {}


def _primeiro(cs, rx, desde):
    """Primeiro documento do tipo, assinado em `desde` ou depois (sem data de assinatura, vale a disponibilização)."""
    x = sorted((c for c in cs if rx.search(c.get("t") or "") and (c.get("a") or c.get("d") or "") >= desde),
               key=lambda c: (c.get("a") or c.get("d") or "", c.get("d") or ""))
    return x[0] if x else None


def candidatos_ficha(op, base):
    """[(registro da ficha, tipo 'mono'|'acordao', documento do DJEN)] que podem ser registrados."""
    out = []
    for r in op.get("registros", []):
        cs = list((base.get(dig(r.get("processo"))) or {}).values())
        if not cs:
            continue
        p = r.get("producao") or {}
        if p.get("Destino") == "Monocrática":
            if p.get("MINUTADO") and not (p.get("Data da Assinatura") and p.get("Mono - Data da publicação")):
                ass = (p.get("Data da Assinatura") or "")[:10]
                # assinatura já registrada pela equipe: só vale a decisão assinada nesse mesmo dia
                c = next((x for x in cs if RX_DEC.search(x.get("t") or "") and x.get("a") == ass), None) if ass \
                    else _primeiro(cs, RX_DEC, p["MINUTADO"][:10])
                if c:
                    out.append((r, "mono", c))
        elif p.get("Data da Liberação") and not (p.get("Acórdão - Assinado") == "Sim" and p.get("Acórdão - Data da publicação")):
            c = _primeiro(cs, RX_ACO, p["Data da Liberação"][:10])
            if c:
                out.append((r, "acordao", c))
    return out


def registrar_ficha(op, base, quando, pub=None):
    """Assinatura e publicação na ficha a partir do DJEN, só em campo vazio. Devolve a lista do que registrou."""
    cand = candidatos_ficha(op, base)
    pub = pub if pub is not None else publicacoes([c.get("d") for _, _, c in cand])
    feitos = []
    for r, tipo, c in cand:
        p = r.setdefault("producao", {})
        dp = pub.get(c.get("d"), "")
        if tipo == "mono":
            novos = {"Data da Assinatura": c.get("a") or "", "Assinado": "Sim" if c.get("a") else "",
                     "Mono - Data da publicação": dp, "Publicado": "Sim"}
        else:
            novos = {"Acórdão - Assinado": "Sim", "Acórdão - Data da publicação": dp, "Acórdão - Publicado": "Sim"}
        mud = {k: v for k, v in novos.items() if v and not p.get(k)}
        if not mud:
            continue
        p.update(mud)
        reg = f"{c.get('t')} assinado em {_br(c.get('a'))}, disponibilizado no DJEN em {_br(c.get('d'))}"
        p["DJEN - Registro"] = (reg + f" · {', '.join(mud)} · {quando[:10]}")[:500]
        p["atualizado_em"] = quando
        feitos.append({"processo": r.get("processo"), "tipo": tipo, "campos": mud, "documento": c.get("l") or c.get("t")})
    if feitos:
        op["atualizado_em"] = quando
    return feitos


def exportar_csv(doc, caminho):
    """Mesmo formato de scripts/datajud/sincronizar_banco.py › exportar_csv."""
    cols = doc.get("colunas") or sorted({k for r in doc.get("registros", []) for k in r})
    out = io.StringIO(newline="")
    w = csv.DictWriter(out, fieldnames=cols, extrasaction="ignore")
    w.writeheader()
    w.writerows({**r, "Processo": r.get("Processo") or r.get("processo", "")} for r in doc.get("registros", []))
    caminho.write_text("﻿" + out.getvalue(), encoding="utf-8")


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--raiz", type=Path, default=RAIZ)
    ap.add_argument("--aplicar", action="store_true", help="grava (sem isso, só simula)")
    ap.add_argument("--so-fonte", action="store_true", help="não lê lotes: só reaplica o histórico guardado à fonte")
    a = ap.parse_args(argv)
    raiz, quando = a.raiz, agora()
    base = carregar_historico(raiz)
    ent = raiz / "acervo/djen/entrada"
    lotes = [] if a.so_fonte else sorted(ent.glob("*.json.gz")) if ent.exists() else []
    lidos, recusados, novas, vistas = [], [], 0, 0
    for p in lotes:
        try:
            itens = ler_gz(p)
            if not isinstance(itens, list):
                raise ValueError("o lote não é uma lista de comunicações")
        except Exception as e:  # lote ilegível: separa e segue
            recusados.append((p, f"{type(e).__name__}: {e}"))
            continue
        base, n = consolidar(itens, base)
        novas += n; vistas += len(itens); lidos.append(p)
    fp = raiz / "acervo/fonte.json"
    doc = json.loads(fp.read_text(encoding="utf-8"))
    res = aplicar_fonte(doc, base, quando)
    opp = raiz / "acervo/operacional.json"
    op = json.loads(opp.read_text(encoding="utf-8")) if opp.exists() else {"registros": []}
    ficha = registrar_ficha(op, base, quando)
    rel = {"schema": "gabcmt.djen.relatorio", "em": quando, "lotes": [p.name for p in lidos],
           "recusados": [{"lote": p.name, "motivo": m} for p, m in recusados],
           "comunicacoes_lidas": vistas, "documentos_novos": novas,
           "historico": {"processos": len(base), "documentos": sum(len(v) for v in base.values())}, "fonte": res,
           "ficha": {"registrados": len(ficha), "itens": ficha}}
    print(json.dumps(rel, ensure_ascii=False, indent=1))
    if not a.aplicar:
        return rel
    if lidos or not (raiz / "acervo/djen/processos.json.gz").exists():
        salvar_historico(raiz, base, quando)
    if res["com_djen_novos"] or res["atualizados"]:
        grava_json(fp, doc)
        exportar_csv(doc, raiz / "acervo/fonte.csv")
    if ficha:   # mesmo formato do arquivo (indent=1, sem quebra final)
        tmp = opp.with_name(opp.name + ".tmp")
        tmp.write_text(json.dumps(op, ensure_ascii=False, indent=1), encoding="utf-8")
        os.replace(tmp, opp)
    for p in lidos:
        p.unlink()
    for p, m in recusados:
        dst = ent / "recusadas"
        dst.mkdir(parents=True, exist_ok=True)
        os.replace(p, dst / p.name)
        (dst / (p.name + ".txt")).write_text(m + "\n", encoding="utf-8")
    if lidos or recusados or res["com_djen_novos"] or res["atualizados"] or ficha:
        grava_json(raiz / "acervo/djen/ultimo-relatorio.json", rel)
    return rel


if __name__ == "__main__":
    main()
