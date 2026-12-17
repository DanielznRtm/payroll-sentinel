import Form from "next/form";
import { Suspense } from "react";
import { llmAvailable, python } from "../python";
import Loading from "../loading";
import { Metrics, percent, type Row, Table } from "../ui";

type Evaluation = {
  rows: number;
  companies: number;
  planted: number;
  method: string;
  llm_coverage: number | null;
  precision: number;
  recall: number;
  f1: number;
  false_alarm_rate: number;
  stat_coverage: string;
  oracle_recall: number;
  per_type: Row[];
  detectors: Row[];
  titles: Row[];
  report: string;
};

export default async function Page({ searchParams }: PageProps<"/como-medimos">) {
  const { seed, companies, llm } = await searchParams;
  const input = { seed: Number(seed), companies: Number(companies), llm: llm === "on" && llmAvailable() };
  return (
    <>
      <p>
        Para saber se o validador funciona, geramos folhas sintéticas com <strong>erros plantados</strong> (o
        gabarito), validamos e contamos quantos erros foram encontrados. Os salários seguem a dispersão real da RAIS
        2025. Mesmos números de <code>python -m payroll_sentinel.cli run</code>.
      </p>
      <Form action="/como-medimos" className="grid">
        <label>
          Semente aleatória (o README usa 42)
          <input type="number" name="seed" min={0} defaultValue={seed ?? 42} required />
        </label>
        <label>
          Empresas (5 a 50)
          <input type="number" name="companies" min={5} max={50} defaultValue={companies ?? 25} required />
        </label>
        {llmAvailable() && (
          <label>
            Ler cargos com um LLM
            <input type="checkbox" name="llm" defaultChecked={input.llm} />
          </label>
        )}
        <button>Rodar avaliação</button>
      </Form>
      {seed && (
        <Suspense key={JSON.stringify(input)} fallback={<Loading />}>
          <Results input={input} />
        </Suspense>
      )}
    </>
  );
}

async function Results({ input }: { input: object }) {
  const ev = await python<Evaluation>("evaluate", input);
  if (ev.error) return <p className="box error">A execução falhou: {ev.error}</p>;
  return (
    <>
      <p className="box ok">
        {ev.rows.toLocaleString("pt-BR")} linhas de {ev.companies} empresas, {ev.planted} erros plantados. Cargos:{" "}
        <strong>{ev.method}</strong>
        {ev.llm_coverage !== null && ` (${percent(ev.llm_coverage)} respondidos pelo LLM, o resto pelas regras)`}.
      </p>
      <Metrics
        values={{
          Precisão: ev.precision,
          Recall: ev.recall,
          F1: ev.f1,
          "Falsos alarmes": percent(ev.false_alarm_rate),
          "Recall com cargos perfeitos": ev.oracle_recall,
        }}
      />
      <p className="note">
        Precisão: das linhas apontadas, quantas tinham erro. Recall: dos erros plantados, quantos foram achados. F1:
        média harmônica dos dois. Falsos alarmes: linhas limpas apontadas. Cargos perfeitos: o mesmo validador com os
        cargos certos, ou seja, o ganho que falta na leitura dos cargos.
      </p>
      <h3>Erros encontrados por tipo</h3>
      <Table rows={ev.per_type} />
      <h3>Detectores da comparação com pares</h3>
      <p className="note">Erros estatísticos visíveis: {ev.stat_coverage} (cargo não reconhecido fica sem pares).</p>
      <Table rows={ev.detectors} />
      <h3>Leitura dos cargos</h3>
      <Table rows={ev.titles} />
      <a href={`data:text/markdown;charset=utf-8,${encodeURIComponent(ev.report)}`} download="evaluation.md">
        Baixar evaluation.md
      </a>
    </>
  );
}
