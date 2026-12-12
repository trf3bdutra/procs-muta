"""Enxuga o arquivo da ficha (acervo/operacional-arquivo.json) dos processos que saíram do gabinete há mais de N dias.

Pedido do gestor (12/12/2026): parte das informações de quem saiu (baixado, arquivado, redistribuído) pode ser apagada
de vez, mas o histórico fica — sobretudo pautas, recursos e o caminho do processo no gabinete.

Fica (lista de campos a manter, MANTER/MANTER_PREFIXO): número; saída do gabinete; toda a seção `pauta` (sessões, itens,
inclusão, publicação); recursos e decisão recorrida (tipo, ID, data, resultado); destino, tipo de julgamento, tema, meta,
etiquetas e impedimento; quem minutou e corrigiu; datas de minuta, correção, liberação, assinatura e publicação;
resultado do julgamento, monocrática (tipo, fundamento, título) e acórdão; precedentes e temas citados; registro do DJEN.
Sai: textos livres (sínteses, alegações, observações, pendências, apontamentos da correção), dados de parte e de perícia,
controles internos da triagem e metadados da leitura dos autos; e os arquivos do inteiro teor (acervo/autos/<CNJ>.json.gz)
e do prontuário completo (acervo/prontuarios/<dígitos>.json).
Também apaga os relatórios diários do DataJud com mais de 30 dias (o resumo de cada processo fica nas colunas da fonte).

Uso: python3 scripts/painel/enxugar_arquivo.py [--dias 90] [--relatorios-dias 30] [--aplicar]
Sem --aplicar, só conta o que sairia. O processo que voltar ao gabinete volta com o que ficou."""
import argparse, datetime as dt, json, os, re, sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]

MANTER = {
    "origem": {"saiu_do_gabinete", "atualizado_em", "enxugado_em", "Recursos", "_recursos",
               "Origem - Processo de referência", "Origem - Juízo", "Decisão recorrida - Tipo",
               "Sentença - Data", "Sentença - ID", "Sentença - Resultado", "Sentença - Reexame", "Sentença - Publicação",
               "1G - Sentença recorrida", "1G - Decisão recorrida", "1G - Decisão Publicação", "1G - Decisão Resultado",
               "2G - Monocrática recorrida", "2G - Monocrática Publicação", "2G - Monocrática Resultado",
               "2G - Acórdão recorrido", "2G - Acórdão Data", "2G - Acórdão Relator", "2G - Acórdão Órgão", "2G - Acórdão Resultado"},
    "triagem": {"Tema", "META", "Tipo de Julgamento", "Status da triagem", "Destino - Confirmado em", "Destino - Confirmado por",
                "Impedimento / Suspeição", "Etiquetas", "Especificidades", "Detalhamento do caso", "Temas e súmulas citados",
                "Hipóteses Monocrática", "Urgência", "Tipo de Voto", "Sucumbência da decisão recorrida"},
    "producao": {"SERVIDOR", "CORRETOR", "MINUTADO", "CORRIGIDO", "LIBERADO", "Data da Revisão", "Data da Liberação",
                 "Assinado", "Data da Assinatura", "Publicado", "Mono - Data da publicação", "Destino", "Destino - Situação",
                 "Voto - Resultado", "Resultado por recurso", "Mono - Tipo de ato", "Mono - Fundamento", "Mono - Título",
                 "Decisão - ID", "DJEN - Registro", "Precedentes aplicáveis", "Lote - Tipo de caso", "Lote - Caso",
                 "Lote - Resultado", "Retratação - Precedente"},
}
MANTER_PREFIXO = {"producao": ("Acórdão - ",)}
SECOES_INTEIRAS = {"pauta"}


def dig(s):
    return re.sub(r"\D", "", str(s or ""))


def enxugar_registro(r, hoje):
    """Devolve (registro enxuto, nº de campos que saíram)."""
    novo, saiu = {"processo": r.get("processo")}, 0
    for sec, val in r.items():
        if sec == "processo":
            continue
        if sec in SECOES_INTEIRAS or not isinstance(val, dict):
            if sec in SECOES_INTEIRAS:
                novo[sec] = val
            else:
                saiu += 1
            continue
        fica = {k: v for k, v in val.items()
                if k in MANTER.get(sec, ()) or any(k.startswith(p) for p in MANTER_PREFIXO.get(sec, ()))}
        saiu += sum(1 for k, v in val.items() if k not in fica and v not in ("", None, [], {}))
        novo[sec] = fica
    novo.setdefault("origem", {})["enxugado_em"] = hoje
    return novo, saiu


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--raiz", type=Path, default=RAIZ)
    ap.add_argument("--dias", type=int, default=90)
    ap.add_argument("--relatorios-dias", type=int, default=30)
    ap.add_argument("--hoje", default=dt.date.today().isoformat())
    ap.add_argument("--aplicar", action="store_true")
    a = ap.parse_args(argv)
    raiz, hoje = a.raiz, dt.date.fromisoformat(a.hoje)
    corte = (hoje - dt.timedelta(days=a.dias)).isoformat()
    p_arq = raiz / "acervo/operacional-arquivo.json"
    doc = json.loads(p_arq.read_text(encoding="utf-8"))
    st = {"corte": corte, "registros": len(doc.get("registros", [])), "enxugados": 0, "campos_apagados": 0,
          "autos_apagados": 0, "prontuarios_apagados": 0, "relatorios_datajud_apagados": 0, "ja_enxugados": 0}
    ativos = set()
    p_op = raiz / "acervo/operacional.json"
    if p_op.exists():
        ativos = {dig(r.get("processo")) for r in json.loads(p_op.read_text(encoding="utf-8")).get("registros", [])}
    apagar = []
    for i, r in enumerate(doc.get("registros", [])):
        o = r.get("origem") or {}
        saiu = str(o.get("saiu_do_gabinete") or "")[:10]
        if not saiu or saiu > corte or dig(r.get("processo")) in ativos:
            continue
        if o.get("enxugado_em"):
            st["ja_enxugados"] += 1
        else:
            novo, n = enxugar_registro(r, hoje.isoformat())
            doc["registros"][i] = novo
            st["enxugados"] += 1
            st["campos_apagados"] += n
        cnj = str(r.get("processo") or "")
        for f in (raiz / "acervo/autos" / (cnj + ".json.gz"), raiz / "acervo/prontuarios" / (dig(cnj) + ".json")):
            if f.exists():
                apagar.append(f)
                st["autos_apagados" if "autos" in f.parts else "prontuarios_apagados"] += 1
    corte_rel = (hoje - dt.timedelta(days=a.relatorios_dias)).isoformat()
    for f in sorted((raiz / "acervo/datajud/relatorios").glob("*.json")):
        if f.stem < corte_rel:
            apagar.append(f)
            st["relatorios_datajud_apagados"] += 1
    if a.aplicar:
        if st["enxugados"]:
            doc["atualizado_em"] = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")
            p_arq.write_text(json.dumps(doc, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        for f in apagar:
            os.remove(f)
    print(json.dumps(st, ensure_ascii=False))
    return st


if __name__ == "__main__":
    sys.exit(0 if main() is not None else 1)
