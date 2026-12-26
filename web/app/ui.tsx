export type Row = Record<string, string | number | null>;

const show = (value: Row[string]) =>
  typeof value === "number" ? value.toLocaleString("pt-BR", { maximumFractionDigits: 3 }) : value;

export function Table({ rows }: { rows: Row[] }) {
  if (!rows.length) return null;
  const columns = Object.keys(rows[0]);
  return (
    <div className="table">
      <table>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {columns.map((c) => (
                <td key={c}>{show(row[c])}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Metrics({ values }: { values: Row }) {
  return (
    <dl className="metrics">
      {Object.entries(values).map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{show(value)}</dd>
        </div>
      ))}
    </dl>
  );
}

export const percent = (value: number) => value.toLocaleString("pt-BR", { style: "percent", maximumFractionDigits: 2 });
