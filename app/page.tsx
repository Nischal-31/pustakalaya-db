import { Demo } from "./ui/Demo";
import { Field } from "./ui/Field";
import { LiveBorrow, LiveStatus } from "./ui/LiveBorrow";

const REPORT = "/files/pustakalaya-db-report.pdf";

const TABLES = [
  { name: "members", keys: "member_id PK, email UNIQUE", rule: "Every change is copied to history" },
  { name: "books", keys: "book_id PK, isbn UNIQUE", rule: "CHECK (copies_available >= 0)" },
  { name: "borrowings", keys: "borrow_id PK, member_id FK, book_id FK", rule: "ON DELETE CASCADE on both keys" },
  { name: "member_history", keys: "history_id PK, (member_id, valid_from, valid_to)", rule: "valid_to is NULL while current" },
];

const NEEDS = [
  ["Python", "3.8 or later"],
  ["MySQL Server", "8.0 or later"],
  ["mysql-connector-python", ""],
  ["pandas", ""],
  ["Jupyter Notebook", ""],
];

export default function Home() {
  return (
    <>
      <a className="skip" href="#demo">Skip to the live demo</a>
      <header className="nav-wrap">
        <nav className="nav cut" aria-label="Main">
          <a href="#top" className="wordmark">Pustakalaya DB</a>
          <ul>
            <li><a href="#demo">Live demo</a></li>
            <li><a href="#schema">Schema</a></li>
            <li><a href="#indexing">Indexing</a></li>
            <li><a href="#run">Run it</a></li>
          </ul>
          <a href={REPORT} className="key key--small">Report PDF</a>
        </nav>
      </header>

      <main id="top">
        <section className="hero" aria-labelledby="hero-title">
          <Field />
          <div className="container hero__grid">
            <div className="hero__text">
              <h1 id="hero-title">A library that enforces its own rules.</h1>
              <p className="lead">MySQL triggers, procedures and history tables, running live from a student laptop.</p>
              <div className="hero__actions">
                <a href="#demo" className="key key--primary">Try the live demo</a>
                <a href={REPORT} className="key">Read the report</a>
              </div>
              <LiveStatus />
            </div>
            <LiveBorrow />
          </div>
        </section>

        <section id="demo" className="section container" aria-labelledby="demo-title">
          <div className="head">
            <h2 id="demo-title">Six concepts, one schema</h2>
            <p>Each tab runs real SQL. Visitors share one database, so reset it any time.</p>
          </div>
          <Demo />
        </section>

        <section id="schema" className="section section--paper" aria-labelledby="schema-title">
          <div className="container">
            <div className="head">
              <h2 id="schema-title">Four tables, every rule in the database</h2>
              <p>Python only sends SQL. MySQL enforces stock, history and cascades.</p>
            </div>
            <div className="table-wrap">
              <table className="ledger">
                <thead>
                  <tr><th scope="col">Table</th><th scope="col">Keys</th><th scope="col">Rule</th></tr>
                </thead>
                <tbody>
                  {TABLES.map((t) => (
                    <tr key={t.name} className={t.name === "member_history" ? "is-marked" : undefined}>
                      <td><code>{t.name}</code></td>
                      <td><code>{t.keys}</code></td>
                      <td>{t.rule}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section id="indexing" className="section container" aria-labelledby="index-title">
          <div className="head">
            <h2 id="index-title">One index, 2.1 times faster</h2>
            <p>From the report: 5,000 members, average of 200 runs.</p>
          </div>
          <div className="compare">
            <figure className="graphite cut compare__pane">
              <figcaption>Without the index</figcaption>
              <pre className="code"><code>{`type          ALL
key           NULL
rows          4904
Extra         Using where`}</code></pre>
              <p className="figure">1.195 ms</p>
            </figure>
            <figure className="graphite cut compare__pane">
              <figcaption>With idx_member_fine</figcaption>
              <pre className="code"><code>{`type          range
key           idx_member_fine
rows          225
Extra         Using index condition`}</code></pre>
              <p className="figure figure--signal">0.578 ms</p>
            </figure>
          </div>
        </section>

        <section id="run" className="section section--paper" aria-labelledby="run-title">
          <div className="container run">
            <div>
              <h2 id="run-title">Run it on your own machine</h2>
              <ul className="needs">
                {NEEDS.map(([k, v]) => (
                  <li key={k}><span>{k}</span><span>{v}</span></li>
                ))}
              </ul>
            </div>
            <div className="run__files">
              <pre className="code graphite cut"><code>{`python3 -m venv venv
source venv/bin/activate
pip install mysql-connector-python pandas notebook
export MYSQL_PASSWORD=your_password
jupyter notebook library_dbms_demo.ipynb`}</code></pre>
              <div className="hero__actions">
                <a href={REPORT} className="key key--primary">Download the report</a>
                <a href="/files/library_dbms.py" className="key" download>library_dbms.py</a>
                <a href="/files/library_dbms_demo.ipynb" className="key" download>Notebook</a>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="footer container">
        <p className="footer__statement">
          Built by Nischal Moktan and Nitika Sah for Advanced Database, supervised by Aayush Chaudhary.
        </p>
        <p className="footer__meta">Kathmandu College of Technology, Tribhuvan University. December 2026.</p>
      </footer>
    </>
  );
}
