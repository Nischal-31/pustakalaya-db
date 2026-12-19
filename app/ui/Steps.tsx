import type { Result } from "./api";

const REPORT = "/files/pustakalaya-db-report.pdf";

function cell(v: unknown) {
  if (v === null) return <span className="null">NULL</span>;
  return String(v);
}

export function Offline() {
  return (
    <p className="status status--off" role="status">
      The live database runs on the authors&apos; laptop, and it is off right now. Every query and its recorded output
      is in Annex B of the <a href={REPORT}>report</a>.
    </p>
  );
}

export function Steps({ result }: { result: Result | null }) {
  if (!result) return null;
  if (result.offline) return <Offline />;
  if (result.error) return <p className="step-error" role="alert">{result.error}</p>;
  return (
    <div className="steps" aria-live="polite">
      {result.steps?.map((s, i) => (
        <div className="step" key={i}>
          <pre className="step-sql"><code>{s.sql.replace(/\s+/g, " ").trim()}</code></pre>
          {s.error && <p className="step-error">{s.error}</p>}
          {s.message && <p className="step-msg">{s.message}</p>}
          {s.columns && s.rows && (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>{s.columns.map((c) => <th key={c} scope="col">{c}</th>)}</tr>
                </thead>
                <tbody>
                  {s.rows.length === 0 && (
                    <tr><td colSpan={s.columns.length} className="null">Empty set</td></tr>
                  )}
                  {s.rows.map((r, j) => (
                    <tr key={j}>{r.map((v, k) => <td key={k}>{cell(v)}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
