#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Gera a projeção de leitura do Cognitio a partir das duas abas da matriz.

Entrada JSON:
{
  "matriz": {"values": [["Ordem", ...], [...302 linhas...]]},
  "ativos": {"values": [["Ordem", ...], [...280 linhas...]]}
}
Os valores são exportados de Monocráticas!A3:U305 e
Fila monocrática ativa!A1:U281, respectivamente.
A planilha continua sendo a fonte de trabalho; este arquivo é uma projeção
somente de leitura para o Cognitio. Não altera a ficha operacional nem a planilha.
"""
import json
import re
import sys
from collections import Counter
from datetime import date
from pathlib import Path

URL = "https://docs.google.com/spreadsheets/d/1B6dgRR9QDRrtd3GnPLUxC0QwRsg70uxiZUUaRqVhNPc/edit"
COLS = [
    "ordem", "certeza", "processo", "conferencia", "resposta", "proposta",
    "materia", "bloco", "classe", "minuta", "incluido_no_pje", "assinado",
    "id_decisao", "destino", "ficha", "pronto_para_julgar",
    "inteiro_teor_extraido", "data_extracao", "registro_conferencia",
    "indicacao_atual", "fila",
]
HEADERS = [
    "Ordem", "Certeza do tipo de caso", "Processo", "Conferência nos autos / pendência",
    "Resposta", "Proposta", "Matéria", "Bloco", "Classe", "Minuta",
    "Incluído no PJe", "Assinado", "ID da decisão", "Destino na ficha", "Ficha",
    "Pronto para julgar", "Inteiro teor extraído?", "Data da extração",
    "Registro de conferência na ficha", "Indicação atual para monocrática", "Fila monocrática",
]
PALETTE = [
    "#315f83", "#6a5a8a", "#8a5d46", "#3e766c", "#846b39", "#526c8a",
    "#7c5d76", "#4d7860", "#86614f", "#596b7d", "#8b6a3d", "#5b7180",
    "#75618a", "#4d766f",
]


def digits(value):
    return re.sub(r"\D", "", str(value or ""))


def text(value):
    if value is None or value == "":
        return None
    return str(value)


def parse_rows(block, label):
    values = block.get("values") if isinstance(block, dict) else None
    if not isinstance(values, list) or not values:
        raise ValueError(f"Aba {label}: intervalo vazio ou inválido.")
    header = values[0]
    if header != HEADERS:
        raise ValueError(f"Aba {label}: cabeçalho diferente do esquema esperado.")
    rows = []
    for raw in values[1:]:
        if len(raw) < 21 or len(digits(raw[2] if len(raw) > 2 else "")) != 20:
            continue
        item = {key: text(raw[i]) for i, key in enumerate(COLS)}
        try:
            item["ordem"] = int(item["ordem"])
        except (TypeError, ValueError):
            item["ordem"] = None
        rows.append(item)
    ids = [digits(x["processo"]) for x in rows]
    if len(ids) != len(set(ids)):
        raise ValueError(f"Aba {label}: CNJ duplicado.")
    return rows


def certainty(value):
    value = value or ""
    if re.search(r"1\s*[·-]\s*Alta", value, re.I):
        return "ALTA"
    if re.search(r"2\s*[·-]\s*Média", value, re.I):
        return "MEDIA"
    if re.search(r"3\s*[·-]\s*Baixa", value, re.I):
        return "BAIXA"
    return ""


def count(rows, field):
    return dict(Counter(x.get(field) or "(vazio)" for x in rows))


def build(data):
    matriz = parse_rows(data.get("matriz", {}), "Monocráticas")
    ativos = parse_rows(data.get("ativos", {}), "Fila monocrática ativa")
    mono = [x for x in matriz if (x.get("destino") or "").startswith("Monocrática")]
    sessao = [x for x in matriz if (x.get("destino") or "").startswith("Sessão")]
    mono_ids = {digits(x["processo"]) for x in mono}
    active_map = {digits(x["processo"]): x for x in ativos}
    if not matriz:
        raise ValueError("A matriz principal está vazia.")
    if len(mono) + len(sessao) != len(matriz):
        raise ValueError("Há destino diferente de Monocrática/Sessão na matriz; classifique antes de publicar.")
    if not mono:
        raise ValueError("A fila monocrática ativa está vazia.")
    if mono_ids != set(active_map):
        raise ValueError("A aba Fila monocrática ativa diverge da matriz filtrada por destino.")
    for item in mono:
        if item != active_map[digits(item["processo"])]:
            raise ValueError(f"Campos divergentes entre abas: {item['processo']}.")
    labels = sorted({x.get("bloco") or "Sem bloco" for x in mono})
    group_id = {label: f"b{i + 1:02d}" for i, label in enumerate(labels)}
    groups = [
        {"id": group_id[label], "rotulo": label, "cor": PALETTE[i % len(PALETTE)], "resultado": ""}
        for i, label in enumerate(labels)
    ]
    def enrich(item):
        x = dict(item)
        x.update({
            "grupo": group_id[x.get("bloco") or "Sem bloco"],
            "tipo_caso": x.get("bloco") or "Sem bloco",
            "assunto": x.get("materia") or "",
            "assunto_detalhado": x.get("materia") or "",
            "recurso": x.get("classe") or "",
            "variacoes": [certainty(x.get("certeza"))] if certainty(x.get("certeza")) else [],
            "verEquipe": True,
            "verRelator": True,
            "minuta": x.get("minuta") == "Sim",
            "pje": {"em": "registrado na planilha"} if x.get("minuta") == "No PJe" else None,
        })
        return x
    result = {
        "schema": "gabcmt.cognitio-monocraticas-planilha",
        "versao": 1,
        "id": "monocraticas-planilha",
        "tipo": "triagem",
        "titulo": "Fila monocrática ativa",
        "tarefa": "Triagem · Monocráticas",
        "origem": "Google Sheets · Monocráticas terminativas — matriz por grau de certeza",
        "fonte": {
            "url": URL,
            "sheet": "Monocráticas",
            "active_sheet": "Fila monocrática ativa",
            "regra": "itens = destino Monocrática; fora_fila = destino Sessão; a aba ativa deve coincidir nominalmente com os itens.",
        },
        "atualizado_em": date.today().isoformat(),
        "total_matriz": len(matriz),
        "total_ativos": len(mono),
        "total_colegiado": len(sessao),
        "resumo": {
            "certeza": count(mono, "certeza"),
            "minuta": count(mono, "minuta"),
            "pronto": {
                "Sim": sum(x.get("pronto_para_julgar") == "Sim" for x in mono),
                "Não": sum(x.get("pronto_para_julgar") != "Sim" for x in mono),
            },
            "fila": count(mono, "fila"),
            "inteiro_teor": count(mono, "inteiro_teor_extraido"),
            "analise": count(mono, "registro_conferencia"),
        },
        "grupos": groups,
        "colunas": [],
        "itens": [enrich(x) for x in mono],
        "fora_fila": [dict(x, grupo="sessao") for x in sessao],
    }
    overlay = data.get("consolidacao_28_11")
    if overlay:
        by_prefix = {}
        for group in overlay.get("grupos", []):
            meta = {
                "grupo": group.get("id"),
                "grupo_label": group.get("label"),
                "certeza": group.get("certeza"),
                "tipo_caso": group.get("tipo_caso") or ("Proposta monocrática prioritária" if group.get("id") in ("1", "2", "3") else group.get("label")),
                "destino_consolidado": group.get("destino"),
                "prioridade": group.get("prioridade"),
                "minuta_situacao": group.get("minuta"),
                "minuta_recuperada": group.get("minutaRecuperada"),
                "autos_admissibilidade": "Não conferidos no controle de 28/11",
            }
            for processo in group.get("processos", []):
                by_prefix[digits(processo)[:13]] = meta
        for item in result["itens"] + result["fora_fila"]:
            legacy = by_prefix.get(digits(item.get("processo"))[:13])
            if legacy:
                item["levantamento_28_11"] = dict(legacy)
        result["consolidacao_28_11"] = overlay
    return result


def main():
    if len(sys.argv) != 3:
        raise SystemExit("Uso: monocraticas_cognitio.py entrada.json saida.json")
    source = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    existing_path = Path(__file__).resolve().parents[2] / "acervo/lotes/monocraticas-planilha.json"
    if not source.get("consolidacao_28_11") and existing_path.exists():
        try:
            previous = json.loads(existing_path.read_text(encoding="utf-8"))
            source["consolidacao_28_11"] = previous.get("consolidacao_28_11")
        except (OSError, json.JSONDecodeError):
            pass
    result = build(source)
    Path(sys.argv[2]).write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({
        "matriz": result["total_matriz"],
        "ativos": result["total_ativos"],
        "sessao": result["total_colegiado"],
        "grupos": len(result["grupos"]),
        "certeza": result["resumo"]["certeza"],
        "minuta": result["resumo"]["minuta"],
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
