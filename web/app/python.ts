import { execFile } from "node:child_process";

// Runs one command of src/payroll_sentinel/web.py: JSON in through stdin, JSON out through stdout.
export function python<T>(command: string, input: object): Promise<T & { error?: string }> {
  return new Promise((resolve) => {
    const child = execFile(
      /* turbopackIgnore: true */
      process.env.PYTHON ?? "python",
      ["-m", "payroll_sentinel.web", command],
      { cwd: "..", maxBuffer: 64 * 1024 * 1024 },
      (error, stdout) => {
        if (error) console.error(error);
        resolve(error ? { error: "O cálculo em Python falhou. Veja o log do servidor." } : JSON.parse(stdout));
      },
    );
    child.stdin!.on("error", () => {}); // Python did not start: the callback above reports it
    child.stdin!.end(JSON.stringify(input));
  });
}

// Without a key the LLM option and the question page disappear: that is the public demo.
export const llmAvailable = () => process.env.LLM_PROVIDER === "ollama" || !!process.env.LLM_API_KEY;
