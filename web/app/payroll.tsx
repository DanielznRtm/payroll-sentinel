"use client";

import { startTransition, Suspense, use, useActionState, useState } from "react";
import { type Validation, validatePayroll } from "./actions";
import { Metrics, percent, type Row, Table } from "./ui";

const MAX_MB = 5;
const MAX_SHOWN = 500;

export function Payroll({ sample }: { sample: Promise<Validation | null> }) {
  const [file, setFile] = useState<File | null>(null); // null: the sample
  const [submitted, submit, pending] = useActionState(
    (_: Validation | null, form: FormData) => validatePayroll(form),
    null,
  );
  const [tooBig, setTooBig] = useState(false);

  function upload(chosen: File | undefined) {
    if (!chosen) return;
    setTooBig(chosen.size > MAX_MB * 1024 * 1024);
    if (chosen.size > MAX_MB * 1024 * 1024) return;
    setFile(chosen);
    const form = new FormData();
    form.set("file", chosen);
    startTransition(() => submit(form));
  }

  function review(form: FormData) {
    if (file) form.set("file", file);
    submit(form);
  }

  return (
    <>
      <h2>1. Envie a folha de pagamento</h2>
      <label>
        Arquivo CSV ou Excel (.xlsx), até {MAX_MB} MB e 20.000 linhas, uma linha por pessoa
        <input type="file" accept=".csv,.xlsx" disabled={pending} onChange={(e) => upload(e.target.files?.[0])} />
      </label>
      <p className="note">
        Colunas: matrícula, cargo, tipo de contrato, horas por semana, salário mensal e data de admissão; bônus anual e
        empresa são opcionais. Valores como R$ 8.500,00 e datas como 25/03/2020 funcionam.
      </p>
      <p className="note">
        O arquivo é processado só em memória e não é gravado. Nenhum dado vai para um LLM: os cargos são lidos por
        regras. As verificações não precisam de nome nem CPF; tire essas colunas antes de enviar.
      </p>
      <p>
        Sem um arquivo agora?{" "}
        {/* a full page load: <Link> would keep the state, and an uploaded file hides the sample */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/?exemplo">Usar uma folha de exemplo</a> (empresa sintética com erros plantados) ·{" "}
        <a href="/folha_exemplo.csv" download>
          Baixar o exemplo
        </a>{" "}
        ·{" "}
        <a href="/modelo_folha.csv" download>
          Baixar modelo vazio
        </a>
      </p>
      {tooBig && <p className="box error">O arquivo passa de {MAX_MB} MB.</p>}
      {pending && <p role="status">Comparando com o mercado de referência…</p>}
      {!pending && !tooBig && (
        <Suspense
          fallback={
            <p role="status" className="late">
              Calculando…
            </p>
          }
        >
          <Outcome submitted={submitted} sample={sample} action={review} />
        </Suspense>
      )}
    </>
  );
}

type OutcomeProps = {
  submitted: Validation | null;
  sample: Promise<Validation | null>;
  action: (form: FormData) => void;
};

/** The last submitted file or, before any, the sample asked for in the URL. */
function Outcome({ submitted, sample, action }: OutcomeProps) {
  const result = submitted ?? use(sample);
  if (!result) return null;
  return (
    <>
      {result.columns && <Review key={JSON.stringify(result.mapping)} result={result} action={action} />}
      {result.error ? <p className="box error">{result.error}</p> : <Result result={result} />}
    </>
  );
}

function Review({ result, action }: { result: Validation; action: (form: FormData) => void }) {
  return (
    <form action={action}>
      <details open={!!result.error}>
        <summary>2. Confira as colunas</summary>
        <div className="grid">
          {Object.entries(result.fields).map(([field, label]) => (
            <label key={field}>
              {label}
              <select name={`mapping:${field}`} defaultValue={result.mapping[field]}>
                <option value="">(não tenho)</option>
                {result.columns!.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <Table rows={result.preview} />
      </details>
      {result.notes?.map((note) => (
        <p key={note} className="note">
          {note}
        </p>
      ))}
      {!!result.unknown?.length && (
        <details>
          <summary>Cargos que não reconhecemos: {result.unknown.length} (opcional)</summary>
          <p className="note">
            Sem família, a linha fica fora da comparação com o mercado e vai para revisão. O nível continua vindo do
            nome do cargo (Jr, Pleno, Sr...).
          </p>
          <div className="grid">
            {result.unknown.map(({ title, rows }) => (
              <label key={title}>
                {title} ({rows})
                <select name={`families:${title}`} defaultValue={result.chosen[title]}>
                  <option value="">(nenhuma)</option>
                  {Object.entries(result.families).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        </details>
      )}
      <button>Validar de novo com estas escolhas</button>
    </form>
  );
}

function Result({ result }: { result: Validation }) {
  const [status, setStatus] = useState("");
  const problems = result.problems.filter((p) => !status || p["Situação"] === status);
  const rejected = (company: Row) => String(company["Decisão"]).startsWith("Rejeitar");
  return (
    <>
      <h2>3. Resultado</h2>
      {result.summary.map((c) => (
        <p key={c.Empresa} className={`box ${rejected(c) ? "error" : c.Bloqueadas ? "warn" : "ok"}`}>
          {result.summary.length > 1 && `Empresa ${c.Empresa}: `}
          <strong>{c["Decisão"]}</strong>: {c.Linhas} linhas, {c.Bloqueadas} bloqueadas (
          {percent(Number(c.Bloqueadas) / Number(c.Linhas))}), {c["Para revisar"]} para revisar.
        </p>
      ))}
      {result.summary.some(rejected) && (
        <p className="note">Um arquivo com mais de 5 % de linhas bloqueadas volta inteiro para correção.</p>
      )}
      <Metrics values={result.totals} />
      {result.problems.length === 0 ? (
        <p className="box ok">Nenhum problema encontrado.</p>
      ) : (
        <>
          <h3>Problemas por tipo</h3>
          <Table rows={result.counts} />
          <h3>Linhas com problema</h3>
          <label>
            Mostrar
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Todas</option>
              <option>Bloquear</option>
              <option>Revisar</option>
            </select>
          </label>
          <Table rows={problems.slice(0, MAX_SHOWN)} />
          {problems.length > MAX_SHOWN && (
            <p className="note">
              Mostrando {MAX_SHOWN} de {problems.length}; o Excel traz todas.
            </p>
          )}
          <p className="note">
            <strong>Bloquear</strong>: não entra no benchmark até ser corrigida. <strong>Revisar</strong>: entra depois
            de uma pessoa conferir. A comparação com o mercado usa salários de referência sintéticos, calibrados com a
            RAIS 2025 (registros oficiais de emprego), do mesmo cargo e nível.
          </p>
        </>
      )}
      <h3>Baixe o resultado</h3>
      <ul>
        {Object.entries(result.files).map(([name, content]) => (
          <li key={name}>
            <a href={`data:application/octet-stream;base64,${content}`} download={name}>
              {name}
            </a>
          </li>
        ))}
      </ul>
    </>
  );
}
