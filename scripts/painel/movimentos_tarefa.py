#!/usr/bin/env python3
"""Histórico das movimentações de tarefa no PJe, a partir de cada carga do acervo fonte.

Uso (o workflow acervo-fonte.yml roda depois da regra do gabinete):
  cp acervo/fonte.json /tmp/fonte-antes.json            antes da carga
  python3 scripts/painel/atualizar_fonte.py --carga …    a carga
  python3 scripts/painel/movimentos_tarefa.py --antes /tmp/fonte-antes.json --aplicar

A fonte guarda só onde o processo está agora (tarefa_atual, data_entrada_tarefa) e a tarefa anterior. Este script
compara a fonte de antes e a de depois da carga e acrescenta a acervo/movimentos/tarefas.json.gz, por processo
(só dígitos), um evento para cada mudança:
  entrou     entrou no acervo do gabinete (com a tarefa em que chegou)
  mudou      passou de uma tarefa a outra
  saiu       saiu da tarefa e não apareceu em outra lista (continua no acervo)
  baixou     saiu do acervo do gabinete
Cada evento: {em (data da chegada na tarefa, pelo PJe; sem ela, a data da carga), ev, de, para, carga}.
Nada é apagado; o mesmo evento não se repete. Na fonte, as colunas "Tarefa · Movimentações" (quantas) e
"Tarefa · Última movimentação" (texto) de quem está nela.
"""
import argparse, gzip, json, os, re
from datetime import datetime, timezone
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
ARQ = "acervo/movimentos/tarefas.json.gz"
COLS = ["Tarefa · Movimentações", "Tarefa · Última movimentação"]
dig = lambda s: re.sub(r"\D", "", str(s or ""))


def br(iso):
    return f"{iso[8:10]}/{iso[5:7]}/{iso[:4]}" if iso and len(iso) >= 10 else ""


def regs(doc):
    return {dig(r.get("processo") or r.get("Processo")): r for r in (doc or {}).get("registros", []) if dig(r.get("processo") or r.get("Processo"))}


def eventos(antes, depois, hoje):
    """Compara duas fontes e devolve {dígitos: [evento]}."""
    A, D, out = regs(antes), regs(depois), {}
    for n in sorted(set(A) | set(D)):
        a, d = A.get(n), D.get(n)
        ta, td = (a or {}).get("tarefa_atual", "") or "", (d or {}).get("tarefa_atual", "") or ""
        em = ((d or {}).get("data_entrada_tarefa") or "")[:10] or hoje
        if a is None:
            ev = {"ev": "entrou", "de": "", "para": td, "em": em}
        elif d is None:
            ev = {"ev": "baixou", "de": ta, "para": "", "em": hoje}
        elif ta != td and td:
            ev = {"ev": "mudou", "de": ta, "para": td, "em": em}
        elif ta and not td:
            ev = {"ev": "saiu", "de": ta, "para": "", "em": (d.get("saiu_da_tarefa_em") or hoje)[:10]}
        else:
            continue
        out[n] = [ev]
    return out


def texto(ev):
    if ev["ev"] == "entrou":
        return f"Entrou no gabinete em {br(ev['em'])}" + (f" · {ev['para']}" if ev["para"] else "")
    if ev["ev"] == "baixou":
        return f"Saiu do gabinete em {br(ev['em'])}" + (f" · estava em {ev['de']}" if ev["de"] else "")
    if ev["ev"] == "saiu":
        return f"Saiu de {ev['de']} em {br(ev['em'])}"
    return f"{ev['de']} → {ev['para']} em {br(ev['em'])}"


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--antes", type=Path, required=True)
    ap.add_argument("--raiz", type=Path, default=RAIZ)
    ap.add_argument("--aplicar", action="store_true")
    a = ap.parse_args(argv)
    agora = datetime.now(timezone.utc).isoformat()
    hoje = agora[:10]
    antes = json.loads(a.antes.read_text(encoding="utf-8")) if a.antes.exists() else None
    fp = a.raiz / "acervo/fonte.json"
    depois = json.loads(fp.read_text(encoding="utf-8"))
    if antes is None:
        print("Sem a fonte de antes da carga: nada a comparar.")
        return {}
    novos = eventos(antes, depois, hoje)
    hp = a.raiz / ARQ
    hist = json.loads(gzip.decompress(hp.read_bytes()).decode("utf-8")) if hp.exists() else {"processos": {}}
    P = hist.setdefault("processos", {})
    acrescentados = 0
    for n, evs in novos.items():
        lst = P.setdefault(n, [])
        for ev in evs:
            ev["carga"] = agora
            if lst and all(lst[-1].get(k) == ev.get(k) for k in ("ev", "de", "para", "em")):
                continue
            lst.append(ev)
            acrescentados += 1
    cont = {}
    for evs in novos.values():
        cont[evs[0]["ev"]] = cont.get(evs[0]["ev"], 0) + 1
    print(json.dumps({"eventos": acrescentados, "por_tipo": cont}, ensure_ascii=False))
    if not a.aplicar or not acrescentados:
        return cont
    hist.update(schema="gabcmt.movimentos.tarefas", versao=1, atualizado_em=agora,
                fonte="cargas do acervo fonte (planilhas do PJe com a coluna Tarefa)",
                totais={"processos": len(P), "eventos": sum(len(v) for v in P.values())})
    hp.parent.mkdir(parents=True, exist_ok=True)
    tmp = hp.with_name(hp.name + ".tmp")
    tmp.write_bytes(gzip.compress(json.dumps(hist, ensure_ascii=False, separators=(",", ":"), sort_keys=True).encode("utf-8"), 9))
    os.replace(tmp, hp)
    # colunas da fonte para quem está nela
    D = regs(depois)
    for n, r in D.items():
        evs = P.get(n) or []
        if evs:
            r["Tarefa · Movimentações"] = str(len(evs))
            r["Tarefa · Última movimentação"] = texto(evs[-1])
    for k in COLS:
        if k not in depois.setdefault("colunas", []):
            depois["colunas"].append(k)
    tmp = fp.with_name(fp.name + ".tmp")
    tmp.write_text(json.dumps(depois, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp, fp)
    import sys
    sys.path.insert(0, str(RAIZ / "scripts/djen"))
    import fonte_djen
    fonte_djen.exportar_csv(depois, a.raiz / "acervo/fonte.csv")
    return cont


if __name__ == "__main__":
    main()
