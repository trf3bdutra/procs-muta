#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Gera a projeção de leitura do Cognitio a partir das duas abas da matriz.

Entrada: a exportação da planilha inteira (texto com "## Sheet name: <aba>" seguido do CSV
de cada aba, como sai do Google Drive) ou o JSON antigo:
{
  "matriz": {"values": [["Ordem", ...], [...302 linhas...]]},
  "ativos": {"values": [["Ordem", ...], [...280 linhas...]]}
}
Os valores são exportados de Monocráticas!A3:U305 e
Fila monocrática ativa!A1:U281, respectivamente.
A planilha continua sendo a fonte de trabalho; este arquivo é uma projeção
somente de leitura para o Cognitio. Não altera a ficha operacional nem a planilha.
"""
import csv
import io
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
    "indicacao_atual", "fila", "etapa",
]
HEADERS = [
    "Ordem", "Certeza do tipo de caso", "Processo", "Conferência nos autos / pendência",
    "Resposta", "Proposta", "Matéria", "Bloco", "Classe", "Minuta",
    "Incluído no PJe", "Assinado", "ID da decisão", "Destino na ficha", "Ficha",
    "Pronto para julgar", "Inteiro teor extraído?", "Data da extração",
    "Registro de conferência na ficha", "Indicação atual para monocrática", "Fila monocrática",
]
# coluna acrescentada em 30/11/2026; opcional para aceitar exportações antigas
HEADER_ETAPA = "Etapa operacional (derivada)"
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
    header = [str(h).strip() for h in values[0]]
    while header and not header[-1]:
        header.pop()
    if header[:21] != HEADERS or header[21:] not in ([], [HEADER_ETAPA]):
        raise ValueError(f"Aba {label}: cabeçalho diferente do esquema esperado.")
    ncols = len(header)
    rows = []
    for raw in values[1:]:
        if len(raw) < 21 or len(digits(raw[2] if len(raw) > 2 else "")) != 20:
            continue
        item = {key: text(raw[i]) if i < len(raw) else None for i, key in enumerate(COLS[:ncols])}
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


CNJ_RX = re.compile(r"^\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}$")
ABA_MATRIZ = ("Matriz de processos", "Monocráticas")
ABA_ATIVOS = ("Fila ativa", "Fila monocrática ativa")
# abas de apoio: nome na planilha → (chave na projeção, coluna do CNJ, {coluna: campo})
ABAS_APOIO = {
    "Auditoria documental": ("auditoria", "CNJ", {
        "Resultado da auditoria documental": "documental",
        "Resultado da admissibilidade": "admissibilidade",
        "Cabimento monocrático confirmado?": "cabimento",
        "Providência / fundamento": "providencia",
        "Status da auditoria": "status",
        "Relatório individual 27/11": "relatorio",
        "Página do relatório": "pagina",
        "Status na triagem 27/11": "status_27_11",
        "Hipótese art. 932": "hipotese",
        "Pendência concreta no relatório": "pendencia",
        "Conferência ficha × proposta": "ficha_x_proposta",
        "Próxima providência": "proxima",
        "Cobertura da triagem": "cobertura",
    }),
    "Pendências operacionais": ("pendencia_pje", "CNJ", {
        "Pendência no relatório": "pendencia",
        "Status atual da ficha": "status_ficha",
        "Providência": "providencia",
        "Providência principal": "principal",
        "Marcadores adicionais": "marcadores",
        "Prioridade": "prioridade",
        "Status da conferência PJe": "conferencia_pje",
        "Limitação verificada": "limitacao",
        "Próxima ação operacional": "proxima",
    }),
    "Exceções e decisões": ("excecao", "CNJ", {
        "Categoria operacional": "categoria",
        "Status consolidado": "status",
        "Natureza da divergência": "natureza",
        "Extrato da proposta": "extrato",
        "Evidência / origem (fechamento)": "evidencia",
        "Pendência / condição": "condicao",
        "Próxima providência": "proxima",
    }),
    "Lote PJe · 34": ("lote_pje", "Processo", {
        "Nº": "n",
        "Item": "item",
        "Decisão": "decisao",
        "Dispositivo da minuta": "dispositivo",
        "O que foi conferido": "conferido_texto",
        "Conferir antes de assinar": "conferir",
        "Versão": "versao",
        "Conferido": "conferido",
    }),
    "Extração documental": ("extracao", "CNJ", {
        "Arquivo localizado em acervo/autos": "arquivo",
        "Data do commit de extração": "data",
        "Na matriz Monocráticas (302)": "na_matriz",
        "Situação da conciliação": "situacao",
        "Próxima providência": "proxima",
    }),
}


def ler_exportacao(conteudo):
    """Texto exportado da planilha: blocos '## Sheet name: <aba>' com o CSV de cada aba."""
    partes = re.split(r"^## Sheet name: (.+)$", conteudo, flags=re.M)
    abas = {}
    for i in range(1, len(partes), 2):
        abas[partes[i].strip()] = list(csv.reader(io.StringIO(partes[i + 1].strip("\n"))))
    return abas


def linhas_com_cabecalho(linhas, primeira):
    """Acha a linha de cabeçalho (a que começa por `primeira`) e devolve [cabeçalho, *linhas]."""
    for i, r in enumerate(linhas):
        if r and r[0].strip() == primeira:
            return linhas[i:]
    return []


def tabela_apoio(linhas, col_cnj, campos):
    base = next((linhas[i:] for i, r in enumerate(linhas) if col_cnj in [c.strip() for c in r]), [])
    if not base:
        return {}
    cab = [c.strip() for c in base[0]]
    ic = cab.index(col_cnj)
    out = {}
    for r in base[1:]:
        if ic >= len(r) or not CNJ_RX.match(r[ic].strip()):
            continue
        reg = {"processo": r[ic].strip()}
        for col, campo in campos.items():
            if col in cab and cab.index(col) < len(r):
                v = text(r[cab.index(col)].strip())
                if v is not None:
                    reg[campo] = v
        out.setdefault(digits(r[ic]), reg)
    return out


def painel(linhas):
    base = linhas_com_cabecalho(linhas, "Indicador")
    out = []
    for r in base[1:]:
        if len(r) >= 2 and r[0].strip() and re.fullmatch(r"\d+", r[1].strip() or "x"):
            out.append({"indicador": r[0].strip(), "n": int(r[1]), "leitura": (r[2].strip() if len(r) > 2 else "")})
    return out


def de_exportacao(conteudo):
    abas = ler_exportacao(conteudo)
    nome = lambda opcoes: next((n for n in opcoes if n in abas), None)
    am, aa = nome(ABA_MATRIZ), nome(ABA_ATIVOS)
    if not am or not aa:
        raise ValueError("A exportação não traz as abas da matriz e da fila ativa.")
    data = {
        "matriz": {"values": linhas_com_cabecalho(abas[am], "Ordem")},
        "ativos": {"values": linhas_com_cabecalho(abas[aa], "Ordem")},
        "apoio": {},
        "painel": painel(abas.get("Painel", [])),
    }
    for aba, (chave, col, campos) in ABAS_APOIO.items():
        if aba in abas:
            data["apoio"][chave] = tabela_apoio(abas[aba], col, campos)
    return data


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
    apoio = data.get("apoio") or {}
    labels = sorted({x.get("bloco") or "Sem bloco" for x in mono})
    group_id = {label: f"b{i + 1:02d}" for i, label in enumerate(labels)}
    groups = [
        {"id": group_id[label], "rotulo": label, "cor": PALETTE[i % len(PALETTE)], "resultado": ""}
        for i, label in enumerate(labels)
    ]
    ficha = data.get("ficha") or {}

    def da_ficha(x):
        """Coluna 'Inteiro teor extraído?' vazia na planilha: completa pela ficha (arquivo de autos), com a fonte."""
        if x.get("inteiro_teor_extraido"):
            return x
        og = (ficha.get(digits(x.get("processo"))) or {}).get("origem") or {}
        nivel, em = og.get("Autos - Inteiro teor"), og.get("Autos - Extraído em")
        if nivel:
            x["inteiro_teor_extraido"] = f"Ficha · {nivel}"
            if em and not x.get("data_extracao"):
                x["data_extracao"] = "/".join(reversed(str(em)[:10].split("-")))
        else:
            x["inteiro_teor_extraido"] = "Sem arquivo de autos na ficha"
        return x

    def com_apoio(x):
        da_ficha(x)
        for chave, tab in apoio.items():
            reg = tab.get(digits(x.get("processo")))
            if reg:
                x[chave] = {k: v for k, v in reg.items() if k != "processo"}
        return x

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
        return com_apoio(x)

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
        "fora_fila": [com_apoio(dict(x, grupo="sessao")) for x in sessao],
    }
    if data.get("painel"):
        result["painel"] = data["painel"]
    if apoio:
        ids = {digits(x["processo"]) for x in matriz}
        result["resumo"]["etapa"] = count(mono, "etapa")
        result["apoio"] = {
            "auditoria": len(apoio.get("auditoria", {})),
            "pendencia_pje": len(apoio.get("pendencia_pje", {})),
            "excecao": len(apoio.get("excecao", {})),
            "lote_pje": len(apoio.get("lote_pje", {})),
            "extracao": len(apoio.get("extracao", {})),
        }
        result["lote_pje"] = sorted(apoio.get("lote_pje", {}).values(), key=lambda r: int(r.get("n") or 0))
        result["extracao_fora_matriz"] = [r for d, r in apoio.get("extracao", {}).items() if d not in ids]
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
    bruto = Path(sys.argv[1]).read_text(encoding="utf-8")
    source = de_exportacao(bruto) if bruto.lstrip().startswith("## Sheet name:") else json.loads(bruto)
    existing_path = Path(__file__).resolve().parents[2] / "acervo/lotes/monocraticas-planilha.json"
    if not source.get("consolidacao_28_11") and existing_path.exists():
        try:
            previous = json.loads(existing_path.read_text(encoding="utf-8"))
            source["consolidacao_28_11"] = previous.get("consolidacao_28_11")
        except (OSError, json.JSONDecodeError):
            pass
    oper = Path(__file__).resolve().parents[2] / "acervo/operacional.json"
    if oper.exists() and "ficha" not in source:
        try:
            regs = json.loads(oper.read_text(encoding="utf-8")).get("registros") or []
            source["ficha"] = {digits(r.get("processo")): r for r in regs}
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
