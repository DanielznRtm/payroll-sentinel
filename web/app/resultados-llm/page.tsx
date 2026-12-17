import { readFile } from "node:fs/promises";

export default async function Page() {
  "use cache"; // a repository file: read once, at build time
  const report = await readFile("../reports/evaluation_llm_gemini-3.5-flash-lite.md", "utf-8");
  return (
    <>
      <p className="note">
        Relatório salvo de uma execução real (semente 42, 25 empresas) com os cargos lidos por{" "}
        <code>gemini-3.5-flash-lite</code>. É um arquivo do repositório (em inglês), não uma chamada ao LLM agora.
      </p>
      <pre>{report}</pre>
    </>
  );
}
