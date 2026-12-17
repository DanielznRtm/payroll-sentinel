import { validatePayroll } from "./actions";
import { Payroll } from "./payroll";

export default async function Page({ searchParams }: PageProps<"/">) {
  // ?exemplo opens the page with the sample payroll already validated.
  const sample = "exemplo" in (await searchParams);
  return <Payroll initial={sample ? await validatePayroll(new FormData()) : null} />;
}
