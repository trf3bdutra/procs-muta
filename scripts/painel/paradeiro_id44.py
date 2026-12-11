#!/usr/bin/env python3
"""Paradeiro (tarefa do PJe) pela "Relação do Acervo dos Gabinetes (2º Grau) - Atribuição do Gabinete" (relatório
gerencial ID 44 do PJe 2G, exportado em CSV com ';').

Só atualiza quem já está na fonte: tarefa_atual, data_entrada_tarefa, prioridade, etiquetas e paradeiro_em.
Não acrescenta nem retira processos da fonte e não mexe na ficha (acervo/operacional.json) — para isso há o
botão "Atualizar acervo fonte" (scripts/painel/atualizar_fonte.py). Quem não aparece no relatório fica como estava.

Uso: python3 scripts/painel/paradeiro_id44.py RELATORIO.csv [--raiz .]
"""
import argparse, csv, datetime, json, re
from pathlib import Path

dig = lambda s: re.sub(r"\D", "", str(s or ""))


def iso(d):
    m = re.match(r"(\d{2})/(\d{2})/(\d{4})", d or "")
    return f"{m[3]}-{m[2]}-{m[1]}" if m else (d or "")


def ler(p):
    t = Path(p).read_text(encoding="utf-8-sig")
    linhas = list(csv.DictReader(t.splitlines(), delimiter=";"))
    if not linhas or "tarefa_atual" not in linhas[0] or "processo" not in linhas[0]:
        raise SystemExit("Não é a relação ID 44 (faltam as colunas processo e tarefa_atual).")
    return {dig(r["processo"]): r for r in linhas if len(dig(r["processo"])) == 20}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("relatorio"); ap.add_argument("--raiz", default=".")
    a = ap.parse_args()
    A = Path(a.raiz) / "acervo"
    rel = ler(a.relatorio)
    doc = json.loads((A / "fonte.json").read_text(encoding="utf-8"))
    agora = datetime.datetime.now(datetime.timezone.utc).isoformat(); hoje = agora[:10]
    st = {"no_relatorio": len(rel), "na_fonte": len(doc["registros"]), "atualizados": 0, "mudaram_de_tarefa": 0, "fora_do_relatorio": 0}
    for r in doc["registros"]:
        p = rel.get(dig(r.get("processo")))
        if not p:
            st["fora_do_relatorio"] += 1; continue
        novo = {"tarefa_atual": p["tarefa_atual"].strip(), "data_entrada_tarefa": iso(p.get("data_entrada_tarefa", "")),
                "prioridade": "Sim" if str(p.get("prioridade", "")).strip().lower() in ("sim", "true", "1") else "Não"}
        if "etiquetas" in p:
            for k in ("Etiquetas", "etiquetas", "Etiquetas Originais"): novo[k] = p["etiquetas"]
        if r.get("tarefa_atual") != novo["tarefa_atual"]:
            st["mudaram_de_tarefa"] += 1
            if r.get("tarefa_atual"): novo["tarefa_anterior"] = r["tarefa_atual"]
        if any(r.get(k) != v for k, v in novo.items()):
            r.update(novo); r["paradeiro_em"] = hoje; r["atualizado_em"] = agora; st["atualizados"] += 1
        r.pop("saiu_da_tarefa_em", None)
    doc["atualizado_em"] = agora
    (A / "fonte.json").write_text(json.dumps(doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    cols = doc.get("colunas", [])
    for k in ("tarefa_anterior", "paradeiro_em"):
        if k not in cols: cols.append(k)
    cel = lambda v: "" if v is None else ('"' + str(v).replace('"', '""') + '"' if re.search(r'[",\n\r]', str(v)) else str(v))
    linhas = [",".join(cel(c) for c in cols)] + [",".join(cel(r.get("processo") if c == "Processo" else r.get(c)) for c in cols) for r in doc["registros"]]
    (A / "fonte.csv").write_text("﻿" + "\r\n".join(linhas) + "\r\n", encoding="utf-8", newline="")
    print(json.dumps(st, ensure_ascii=False))


if __name__ == "__main__":
    main()
