import { cacheLife } from "next/cache";
import { connection } from "next/server";
import { type Validation, validatePayroll } from "./actions";
import { Payroll } from "./payroll";

// The sample file never changes, so Python runs on the first visit only. This function takes no
// arguments on purpose: an uploaded payroll can never reach the cache.
async function validateSample(): Promise<Validation> {
  "use cache";
  const result = await validatePayroll(new FormData());
  if (result.error)
    cacheLife("seconds"); // a failure is retried, not kept
  else cacheLife("max");
  return result;
}

export default function Page({ searchParams }: PageProps<"/">) {
  // ?exemplo opens the page with the sample payroll already validated. The promise is not awaited
  // here, so the form is static HTML and only the result waits for the URL.
  const sample = searchParams.then(async (params) => {
    if (!("exemplo" in params)) return null;
    await connection(); // keeps a second copy of the result (for link prefetching) out of the HTML
    return validateSample();
  });
  return <Payroll sample={sample} />;
}
