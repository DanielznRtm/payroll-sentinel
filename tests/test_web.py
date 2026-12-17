"""The JSON bridge the Next.js UI calls (`payroll_sentinel.web`). No browser, no network."""

import base64
import json
import subprocess
import sys
from pathlib import Path

import pytest

from payroll_sentinel.web import MAX_COMPANIES, ask_benchmark, evaluate, validate_payroll

pytest.importorskip("openpyxl")  # the Excel report needs the [ui] extra

SAMPLE = (Path(__file__).resolve().parents[1] / "web" / "public" / "folha_exemplo.csv").read_bytes()


def payroll(content: bytes = SAMPLE, **kwargs) -> dict:
    return validate_payroll(base64.b64encode(content).decode(), "folha.csv", **kwargs)


def test_sample_payroll_is_mapped_validated_and_reported():
    out = payroll()
    assert out["mapping"]["employee_id"] == "Matrícula" and out["mapping"]["monthly_salary"] == "Salário"
    totals = out["totals"]
    assert totals["Linhas"] == totals["Aceitas"] + totals["Para revisar"] + totals["Bloqueadas"]
    assert totals["Bloqueadas"] > 0                    # the sample has planted errors
    assert out["summary"][0]["Decisão"].startswith(("Aceitar", "Rejeitar"))
    assert base64.b64decode(out["files"]["relatorio_payroll_sentinel.xlsx"]).startswith(b"PK")
    json.dumps(out, allow_nan=False)                   # valid JSON: JavaScript cannot read NaN


def test_missing_column_is_asked_for_and_then_mapped_by_hand():
    content = SAMPLE.decode("utf-8-sig").replace("Matrícula", "Codigo interno", 1).encode()
    out = payroll(content)
    assert out["error"] == "Escolha a coluna do arquivo para: Matrícula."
    fixed = payroll(content, mapping=out["mapping"] | {"employee_id": "Codigo interno"})
    assert "error" not in fixed and fixed["totals"] == payroll()["totals"]


def test_a_family_given_by_the_company_removes_the_unmapped_title_warning():
    before = payroll()
    title = before["unknown"][0]["title"]
    after = payroll(families={title: "software_engineer"})
    warned = [p["Cargo"] for p in after["problems"] if p["Problema"] == "Cargo não reconhecido"]
    assert title not in warned and after["chosen"] == {title: "software_engineer"}


def test_evaluation_caps_the_number_of_companies():
    out = evaluate(seed=42, companies=8)
    assert out["companies"] == 8 and out["precision"] > 0.80
    assert MAX_COMPANIES == 50 and evaluate(seed=42, companies=1)["companies"] == 5


def test_question_is_answered_by_the_code(monkeypatch):
    from payroll_sentinel.llm import LLMClient

    class ScriptedClient:
        def chat(self, system, user, json_mode=False):
            return json.dumps({"in_scope": True, "metric": "count", "column": "monthly_salary",
                               "filters": [{"column": "contract_type", "op": "eq", "value": "CLT"}]})

    monkeypatch.setattr(LLMClient, "from_env", classmethod(lambda cls: ScriptedClient()))
    out = ask_benchmark("q1")
    assert out["text"].startswith("Number of records for contract_type = CLT:")
    assert out["rejected"] is None


def test_command_line_answers_an_unreadable_file_with_a_json_error():
    request = json.dumps({"file": "", "name": "folha.csv"}).encode()
    run = subprocess.run([sys.executable, "-m", "payroll_sentinel.web", "validate_payroll"],
                         input=request, capture_output=True, check=True)
    assert json.loads(run.stdout)["error"].startswith("Não foi possível ler o arquivo")
