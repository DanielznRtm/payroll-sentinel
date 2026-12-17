import Form from "next/form";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { llmAvailable, python } from "../python";
import Loading from "../loading";
import { type Row, Table } from "../ui";

type Answer = { text: string; rejected: string | null; query: object | null; groups: Row[] };

export default async function Page({ searchParams }: PageProps<"/perguntar">) {
  const { q } = await searchParams;
  if (!llmAvailable()) notFound();
  return (
    <>
      <p>
        Pergunte em português ou inglês sobre o benchmark sintético validado (semente 42, 25 empresas), por exemplo{" "}
        <em>qual a mediana de analista de dados sênior em Campinas?</em>
      </p>
      <p className="note">
        O LLM só transforma a pergunta numa consulta de formato fixo (filtros, agrupamento, métrica). O código confere
        cada campo e calcula cada número; nunca executa texto do LLM. Só entram linhas aprovadas, com salário
        equivalente a tempo integral, e são precisos pelo menos 5 registros.
      </p>
      <Form action="/perguntar">
        <label>
          Pergunta
          <input name="q" maxLength={500} defaultValue={q} required />
        </label>
        <button>Perguntar</button>
      </Form>
      {q && (
        <Suspense key={String(q)} fallback={<Loading />}>
          <Reply question={String(q)} />
        </Suspense>
      )}
    </>
  );
}

async function Reply({ question }: { question: string }) {
  const answer = await python<Answer>("ask_benchmark", { question });
  if (answer.error) return <p className="box error">A chamada ao LLM falhou: {answer.error}</p>;
  return (
    <>
      <p className="box ok">{answer.text}</p>
      <Table rows={answer.groups} />
      {answer.query && (
        <details>
          <summary>Consulta conferida e executada pelo código</summary>
          <pre>{JSON.stringify(answer.query, null, 2)}</pre>
        </details>
      )}
      {answer.rejected && <p className="note">Resposta do LLM rejeitada: {answer.rejected}</p>}
    </>
  );
}
