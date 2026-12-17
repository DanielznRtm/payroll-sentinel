import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { llmAvailable } from "./python";
import { NavLink } from "./nav-link";
import "./globals.css";

const REPO = "https://github.com/DanielznRtm/payroll-sentinel";

export const metadata: Metadata = {
  title: "Payroll Sentinel",
  description: "Confere a folha de pagamento antes de ela entrar num benchmark salarial.",
};

async function AskLink() {
  await connection(); // read the key when the page is requested, not when it is built
  return llmAvailable() && <NavLink href="/perguntar">Perguntar ao benchmark</NavLink>;
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR">
      <body>
        <header>
          <h1>🛡️ Payroll Sentinel</h1>
          <p>
            Valide a folha de pagamento antes de ela entrar no benchmark salarial: erros de digitação, de unidade e de
            cadastro, apontados linha a linha.
          </p>
          <nav>
            <NavLink href="/">Validar minha folha</NavLink>
            <NavLink href="/como-medimos">Como medimos</NavLink>
            <NavLink href="/resultados-llm">Resultados com LLM</NavLink>
            <Suspense>
              <AskLink />
            </Suspense>
          </nav>
        </header>
        <main>{children}</main>
        <footer>
          <a href={REPO}>Código no GitHub</a> ·{" "}
          <a href={`${REPO}/blob/main/docs/technical-report.md`}>Relatório técnico</a>
        </footer>
      </body>
    </html>
  );
}
