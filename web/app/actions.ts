"use server";

import { readFile } from "node:fs/promises";
import { python } from "./python";
import type { Row } from "./ui";

export type Validation = {
  error?: string;
  // Missing when the file could not be read.
  columns?: string[];
  fields: Record<string, string>;
  mapping: Record<string, string>;
  preview: Row[];
  // Missing when there is an error.
  notes?: string[];
  unknown: { title: string; rows: number }[];
  chosen: Record<string, string>;
  families: Record<string, string>;
  summary: Row[];
  totals: Record<string, number>;
  counts: Row[];
  problems: Row[];
  files: Record<string, string>;
};

/** Validates the uploaded file, or the sample when there is none. Nothing is written to disk. */
export async function validatePayroll(form: FormData): Promise<Validation> {
  const file = form.get("file") as File | null;
  const content = file ? Buffer.from(await file.arrayBuffer()) : await readFile("public/folha_exemplo.csv");
  // Field names are "mapping:<field>" and "families:<job title>".
  const group = (prefix: string) =>
    Object.fromEntries(
      [...form].filter(([k, v]) => k.startsWith(prefix) && v).map(([k, v]) => [k.slice(prefix.length), v]),
    );
  return python<Validation>("validate_payroll", {
    file: content.toString("base64"),
    name: file?.name ?? "folha_exemplo.csv",
    mapping: form.has("mapping:job_title") ? group("mapping:") : null,
    families: group("families:"),
  });
}
