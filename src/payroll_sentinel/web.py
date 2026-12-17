"""Bridge between the Next.js UI (`web/`) and the Python code.

    python -m payroll_sentinel.web validate_payroll < input.json > output.json

The UI starts this module once per request: JSON comes in through stdin and goes out
through stdout, so an uploaded payroll stays in memory and no file is written. Every
number shown in the UI is computed here, by the same functions the CLI uses; the UI
only draws it. Texts are in Portuguese, for Brazilian companies.
"""

from __future__ import annotations

import base64
import contextlib
import io
import json
import sys
from pathlib import Path

import pandas as pd

from .ask import ask, build_benchmark
from .normalize import rule_normalize
from .pipeline import REQUIRED_COLUMNS, reference_peers, run_evaluation, validate_against_reference
from .taxonomy import FAMILIES, REFERENCE_DATE, legal_min_wage
from .upload import OPTIONAL, FileProblem, apply_mapping, guess_mapping, read_table

LLM_CACHE = Path("data") / "llm_title_cache.json"
MAX_COMPANIES = 50

# Validator causes -> (problem, what to do), in the words a payroll analyst uses.
CAUSES = {
    "missing_salary": ("Salário vazio", "Preencha o salário mensal."),
    "missing_title": ("Cargo vazio", "Preencha o cargo."),
    "duplicate_id": ("Matrícula repetida", "Cada pessoa precisa de uma matrícula única."),
    "duplicate_record": ("Linha repetida com outra matrícula",
                         "Confira se a mesma pessoa foi enviada duas vezes."),
    "future_hire_date": ("Data de admissão impossível",
                         f"Use dd/mm/aaaa, até {REFERENCE_DATE:%d/%m/%Y} (data de corte)."),
    "decimal_shift": ("Vírgula no lugar errado", "Ex.: 8.500,00 virou 8,50. Corrija o valor."),
    "below_min_wage": ("Abaixo do salário mínimo",
                       "Confira o valor e a carga horária: o mínimo é proporcional às horas."),
    "bonus_outlier": ("Bônus muito alto", "O bônus anual passa de 1,5 salário anual: confirme."),
    "extreme_value": ("Valor fora de qualquer escala",
                      "Mais de 30 vezes longe do mercado: erro de digitação ou de unidade."),
    "annual_as_monthly": ("Salário anual no campo mensal", "Envie o valor mensal (anual ÷ 12)."),
    "divided_by_12": ("Salário mensal dividido por 12", "Envie o valor mensal cheio."),
    "level_salary_mismatch": ("Salário de outro nível", "Confira se o cargo e o nível estão certos."),
    "statistical_outlier": ("Fora do padrão do mercado", "Confirme o valor."),
    "unmapped_title": ("Cargo não reconhecido",
                       "Fica fora da comparação com o mercado; confira o nome do cargo."),
}
STATUS = {"block": "Bloquear", "warn": "Revisar", "ok": "Aceitar"}
DECISIONS = {"ACCEPT": "Aceitar o arquivo",
             "ACCEPT without blocked rows": "Aceitar sem as linhas bloqueadas",
             "REJECT - ask company to resubmit": "Rejeitar: pedir um arquivo corrigido"}
FIELDS = {"company_id": "Empresa (opcional)", "employee_id": "Matrícula", "job_title": "Cargo",
          "contract_type": "Tipo de contrato", "weekly_hours": "Horas por semana",
          "monthly_salary": "Salário mensal", "annual_bonus": "Bônus anual (opcional)",
          "hire_date": "Data de admissão"}
METHODS = {"keyword rules + CBO": "regras (palavras-chave + títulos da CBO)"}
DETECTORS = {"vote_z": "z-score robusto", "vote_iqr": "Cerca IQR", "vote_iforest": "Isolation Forest",
             "flag_ensemble": "Votação (2 de 3)"}
TITLE_SETS = {"all": "todos", "common titles": "cargos comuns", "long-tail titles": "cargos raros"}


def brl(value: float) -> str:
    """R$ 7.200,00"""
    if pd.isna(value):
        return "-"
    return "R$ " + f"{value:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")


def rows_json(df: pd.DataFrame) -> list[dict]:
    """Rows as plain JSON values (pandas turns NaN into null and numpy types into numbers)."""
    return json.loads(df.to_json(orient="records", date_format="iso"))


# --- Validate a payroll ------------------------------------------------------
def problems_table(result, data: pd.DataFrame) -> pd.DataFrame:
    """One row per problem found, in Portuguese, with the numbers that explain it."""
    issues = result.issues.merge(result.records[["row_id", "peer_ratio"]], on="row_id", how="left")
    issues = issues.merge(data[["row_id", "job_title", "monthly_salary", "weekly_hours"]], on="row_id")

    def detail(r) -> str:
        if r["check"] == "peer_comparison" and pd.notna(r["peer_ratio"]):
            return f"{r['peer_ratio']:.1f}× a mediana do mercado para o cargo e nível"
        if r["cause"] == "below_min_wage":
            return f"mínimo para {r['weekly_hours']:g} h/semana: {brl(legal_min_wage(r['weekly_hours']))}"
        return ""

    return pd.DataFrame({
        "Linha": issues["row_id"] + 2,  # +1 for the header, +1 because spreadsheets count from 1
        "Matrícula": issues["employee_id"], "Cargo": issues["job_title"].fillna("—"),
        "Salário": issues["monthly_salary"].map(brl),
        "Situação": issues["severity"].map(STATUS),
        "Problema": issues["cause"].map(lambda c: CAUSES.get(c, (c, ""))[0]),
        "O que fazer": issues["cause"].map(lambda c: CAUSES.get(c, ("", ""))[1]),
        "Detalhe": [detail(r) for _, r in issues.iterrows()],
    }).sort_values(["Situação", "Linha"])  # "Bloquear" comes before "Revisar"


def annotated(raw: pd.DataFrame, result) -> pd.DataFrame:
    """The company's own columns plus the outcome of each row."""
    status = result.records.set_index("row_id")["status"]
    reasons = (result.issues.assign(p=result.issues["cause"].map(lambda c: CAUSES.get(c, (c,))[0]))
               .groupby("row_id")["p"].agg(lambda s: "; ".join(dict.fromkeys(s))))
    out = raw.copy()
    out["Situação"] = [STATUS[status.get(i, "ok")] for i in range(len(raw))]
    out["Problemas"] = [reasons.get(i, "") for i in range(len(raw))]
    return out


def report_files(summary: pd.DataFrame, problems: pd.DataFrame, rows: pd.DataFrame) -> dict:
    """The Excel report and the two CSV files, in base64."""
    blocked = rows["Situação"].eq("Bloquear")
    buf = io.BytesIO()
    with pd.ExcelWriter(buf, engine="openpyxl") as xl:
        summary.to_excel(xl, sheet_name="Resumo", index=False)
        problems.to_excel(xl, sheet_name="Problemas", index=False)
        rows[~blocked].to_excel(xl, sheet_name="Linhas aceitas", index=False)
        rows[blocked].to_excel(xl, sheet_name="Linhas para corrigir", index=False)
    files = {"relatorio_payroll_sentinel.xlsx": buf.getvalue(),
             "linhas_aceitas.csv": rows[~blocked].to_csv(index=False, sep=";").encode("utf-8-sig"),
             "linhas_para_corrigir.csv": rows[blocked].to_csv(index=False, sep=";").encode("utf-8-sig")}
    return {name: base64.b64encode(content).decode() for name, content in files.items()}


def unknown_titles(titles: pd.Series) -> list[dict]:
    """Titles the rules do not know, most frequent first."""
    titles = titles.dropna().astype(str)
    titles = titles[titles.str.strip().ne("")]
    counts = titles[rule_normalize(titles)["family"].isna()].value_counts()
    return [{"title": title, "rows": int(n)} for title, n in counts.items()]


def validate_payroll(file: str, name: str, mapping: dict | None = None, families: dict | None = None) -> dict:
    """Validate one company file (base64). Without `mapping`, columns are recognized by name.

    `families` gives a job family to titles the rules do not know. When a column is
    missing, the answer still carries `columns` and `mapping`, so the UI can ask for it.
    """
    raw = read_table(base64.b64decode(file), name)
    columns = {str(c): c for c in raw.columns}
    if mapping is None:
        mapping = guess_mapping(raw.columns)
    else:
        mapping = {c: columns.get(mapping.get(c)) for c in REQUIRED_COLUMNS}
    out = {"columns": list(columns), "fields": FIELDS, "preview": rows_json(raw.head(5)),
           "mapping": {c: "" if v is None else str(v) for c, v in mapping.items()}}
    missing = [FIELDS[c] for c in REQUIRED_COLUMNS if mapping[c] is None and c not in OPTIONAL]
    if missing:
        return out | {"error": "Escolha a coluna do arquivo para: " + ", ".join(missing) + "."}
    try:
        data, notes = apply_mapping(raw, mapping)
        data.insert(0, "row_id", range(len(data)))
        result = validate_against_reference(data, reference_peers(), families)
    except FileProblem as exc:
        return out | {"error": str(exc)}
    except Exception as exc:  # e.g. text where a number was expected
        return out | {"error": f"Não foi possível validar o arquivo: {exc}"}

    problems = problems_table(result, data)
    companies = result.companies.assign(decision=result.companies["decision"].map(DECISIONS))
    summary = companies[["company_id", "rows", "blocked", "warnings", "decision"]].set_axis(
        ["Empresa", "Linhas", "Bloqueadas", "Para revisar", "Decisão"], axis=1)
    counts = (problems.groupby(["Problema", "Situação", "O que fazer"]).size().reset_index(name="Linhas")
              .sort_values(["Situação", "Linhas"], ascending=[True, False]))
    status = result.records["status"]
    return out | {
        "notes": notes, "unknown": unknown_titles(data["job_title"]), "chosen": families or {},
        "families": {key: f["label"] for key, f in FAMILIES.items()},
        "summary": rows_json(summary),
        "totals": {"Linhas": len(status), "Aceitas": int(status.eq("ok").sum()),
                   "Para revisar": int(status.eq("warn").sum()), "Bloqueadas": int(status.eq("block").sum())},
        "counts": rows_json(counts[["Problema", "Situação", "Linhas", "O que fazer"]]),
        "problems": rows_json(problems),
        "files": report_files(summary, problems, annotated(raw, result)),
    }


# --- How the validator is measured ---------------------------------------------
def evaluate(seed: int, companies: int, llm: bool = False) -> dict:
    """The evaluation on synthetic data, as in `cli run`."""
    companies = min(max(int(companies), 5), MAX_COMPANIES)
    ev = run_evaluation(int(seed), companies, llm, LLM_CACHE if llm else None)
    s, per_type = ev.score, ev.score["per_type"]
    return {
        "rows": len(ev.submitted), "companies": companies,
        "planted": int(ev.truth["error_type"].ne("none").sum()),
        "method": METHODS.get(ev.method, ev.method), "llm_coverage": ev.llm_coverage,
        "precision": s["overall"]["precision"], "recall": s["overall"]["recall"], "f1": s["overall"]["f1"],
        "false_alarm_rate": s["false_alarm_rate"], "stat_coverage": s["stat_coverage"],
        "oracle_recall": ev.oracle_score["overall"]["recall"],
        "per_type": rows_json(per_type.assign(
            error_type=per_type["error_type"].map(lambda c: CAUSES.get(c, (c,))[0])).rename(columns={
                "error_type": "Erro plantado", "planted": "Plantados", "detected": "Encontrados",
                "recall": "Recall", "correct_cause": "Causa certa", "cause_accuracy": "% causa certa"})),
        "detectors": rows_json(s["detectors"].rename(index=DETECTORS).rename_axis("Detector").reset_index()
                               .rename(columns={"precision": "Precisão", "recall": "Recall", "f1": "F1",
                                                "tp": "Acertos", "fp": "Alarmes falsos", "fn": "Perdidos",
                                                "flagged": "Apontados"})),
        "titles": rows_json(ev.titles.replace({"subset": TITLE_SETS}).rename(columns={
            "subset": "Cargos", "rows": "Linhas", "family_acc": "Família certa", "level_acc": "Nível certo",
            "both_acc": "Os dois", "unmapped": "Sem família"})),
        "report": ev.report(),
    }


# --- Questions over the benchmark ------------------------------------------------
def ask_benchmark(question: str) -> dict:
    """The LLM fills a fixed query; the code checks it and computes the answer."""
    from .llm import LLMClient
    result = ask(question, build_benchmark(), LLMClient.from_env())
    groups = None if result.answer is None else result.answer.groups
    return {"text": result.text, "rejected": result.error,
            "query": None if result.query is None else result.query.to_dict(),
            "groups": [] if groups is None else rows_json(groups)}


COMMANDS = {f.__name__: f for f in (validate_payroll, evaluate, ask_benchmark)}


def main() -> None:
    command = COMMANDS[sys.argv[1]]
    try:
        with contextlib.redirect_stdout(sys.stderr):  # stdout carries only the JSON answer
            out = command(**json.load(sys.stdin.buffer))
    except Exception as exc:  # unreadable file, LLM key, network or rate-limit problems
        out = {"error": str(exc)}
    json.dump(out, sys.stdout)


if __name__ == "__main__":
    main()
