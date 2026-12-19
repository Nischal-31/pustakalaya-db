"use client";

import { useState, type FormEvent } from "react";
import { call, type Result } from "./api";
import { Steps } from "./Steps";

type Action = { label: string; action: string; fields?: { name: string; label: string; value: string; type?: string }[]; fixed?: Record<string, unknown> };
type Concept = { id: string; title: string; line: string; code: string; actions: Action[] };

const CONCEPTS: Concept[] = [
  {
    id: "crud",
    title: "CRUD",
    line: "Parameterised queries for every change. Deleting a member cascades to their borrowings.",
    code: `FOREIGN KEY (member_id) REFERENCES members(member_id)
  ON DELETE CASCADE,
FOREIGN KEY (book_id) REFERENCES books(book_id)
  ON DELETE CASCADE`,
    actions: [
      { label: "List members", action: "members" },
      {
        label: "Add member",
        action: "insert_member",
        fields: [
          { name: "name", label: "Name", value: "Anil Tamang" },
          { name: "email", label: "Email", value: "anil@email.com", type: "email" },
        ],
      },
      { label: "Delete member", action: "delete_member", fields: [{ name: "member_id", label: "Member id", value: "5", type: "number" }] },
    ],
  },
  {
    id: "temporal",
    title: "Temporal",
    line: "Every version of a member is kept with the time it was valid, so you can ask what the record said before.",
    code: `CREATE TRIGGER member_after_update
AFTER UPDATE ON members
FOR EACH ROW
BEGIN
  UPDATE member_history
  SET valid_to = CURRENT_TIMESTAMP(6)
  WHERE member_id = OLD.member_id AND valid_to IS NULL;
  INSERT INTO member_history (member_id, name, email, phone,
                              membership_type, fine_due, operation)
  VALUES (NEW.member_id, NEW.name, NEW.email, NEW.phone,
          NEW.membership_type, NEW.fine_due, 'UPDATE');
END`,
    actions: [
      {
        label: "Change a fine",
        action: "update_member",
        fixed: { field: "fine_due" },
        fields: [
          { name: "member_id", label: "Member id", value: "4", type: "number" },
          { name: "value", label: "New fine", value: "40", type: "number" },
        ],
      },
      { label: "Show history", action: "history", fields: [{ name: "member_id", label: "Member id", value: "4", type: "number" }] },
      {
        label: "As of",
        action: "as_of",
        fields: [
          { name: "member_id", label: "Member id", value: "4", type: "number" },
          { name: "minutes_ago", label: "Minutes ago", value: "1", type: "number" },
        ],
      },
    ],
  },
  {
    id: "indexing",
    title: "Indexing",
    line: "The same query on 5,000 generated members, planned without and then with idx_member_fine.",
    code: `CREATE INDEX idx_member_fine ON index_demo(fine_due);

EXPLAIN SELECT member_id, name, fine_due
FROM index_demo IGNORE INDEX (idx_member_fine)
WHERE fine_due > 190;`,
    actions: [{ label: "Run EXPLAIN both ways", action: "explain" }],
  },
  {
    id: "triggers",
    title: "Triggers",
    line: "The database refuses a loan when no copy is left, and puts the copy back on return.",
    code: `CREATE TRIGGER borrow_after_return
AFTER UPDATE ON borrowings
FOR EACH ROW
BEGIN
  IF OLD.return_date IS NULL AND NEW.return_date IS NOT NULL THEN
    UPDATE books SET copies_available = copies_available + 1
    WHERE book_id = NEW.book_id;
  END IF;
END`,
    actions: [
      { label: "Show loans", action: "borrowings" },
      {
        label: "Borrow",
        action: "borrow",
        fields: [
          { name: "member_id", label: "Member id", value: "4", type: "number" },
          { name: "book_id", label: "Book id", value: "4", type: "number" },
        ],
      },
      { label: "Return", action: "return_book", fields: [{ name: "borrow_id", label: "Borrow id", value: "4", type: "number" }] },
    ],
  },
  {
    id: "procedures",
    title: "Procedures",
    line: "Fine rules live on the server. The client sends one CALL and reads the result.",
    code: `CREATE PROCEDURE apply_overdue_fines(IN as_of DATE,
                                     IN rate_per_day DECIMAL(5,2))
BEGIN
  UPDATE members m
  JOIN (SELECT member_id, SUM(DATEDIFF(as_of, due_date)) AS days_late
        FROM borrowings
        WHERE return_date IS NULL AND due_date < as_of
        GROUP BY member_id) late ON m.member_id = late.member_id
  SET m.fine_due = m.fine_due + late.days_late * rate_per_day;
  SELECT ROW_COUNT() AS members_fined;
END`,
    actions: [
      { label: "Member details", action: "proc_details", fields: [{ name: "member_id", label: "Member id", value: "1", type: "number" }] },
      { label: "Fine statistics", action: "proc_stats" },
      { label: "Apply fines, Rs. 5 a day", action: "proc_fines" },
    ],
  },
  {
    id: "views",
    title: "Views",
    line: "Two saved queries hide the joins and the GROUP BY. Overdue days are counted from today.",
    code: `CREATE VIEW overdue_books AS
SELECT br.borrow_id, m.name AS member_name, b.title,
       br.due_date, DATEDIFF(CURDATE(), br.due_date) AS days_overdue
FROM borrowings br
JOIN members m ON br.member_id = m.member_id
JOIN books b ON br.book_id = b.book_id
WHERE br.return_date IS NULL AND br.due_date < CURDATE();`,
    actions: [
      { label: "member_summary", action: "view_summary" },
      { label: "overdue_books", action: "view_overdue" },
    ],
  },
];

function ActionForm({ a, onRun, busy }: { a: Action; onRun: (a: Action, args: Record<string, unknown>) => void; busy: boolean }) {
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const args: Record<string, unknown> = { ...a.fixed };
    new FormData(e.currentTarget).forEach((v, k) => (args[k] = v));
    onRun(a, args);
  }
  return (
    <form className="action" onSubmit={submit}>
      {a.fields?.map((f) => (
        <label key={f.name} className="field-input">
          <span>{f.label}</span>
          <input
            name={f.name}
            type={f.type ?? "text"}
            defaultValue={f.value}
            required
            min={f.type === "number" ? 0 : undefined}
            step={f.name === "value" || f.name === "minutes_ago" ? "any" : undefined}
            className="cut-input"
          />
        </label>
      ))}
      <button type="submit" className="key" disabled={busy}>{a.label}</button>
    </form>
  );
}

export function Demo() {
  const [tab, setTab] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const c = CONCEPTS[tab];

  async function run(a: Action, args: Record<string, unknown>) {
    setBusy(true);
    setResult(await call(a.action, args));
    setBusy(false);
  }

  return (
    <div className="demo">
      <div className="tray" role="tablist" aria-label="Database concepts">
        {CONCEPTS.map((x, i) => (
          <button
            key={x.id}
            type="button"
            role="tab"
            id={`tab-${x.id}`}
            aria-selected={i === tab}
            aria-controls="concept-panel"
            className="key key--tab"
            onClick={() => { setTab(i); setResult(null); }}
          >
            <span className="key__n">{i + 1}</span> {x.title}
          </button>
        ))}
      </div>

      <div id="concept-panel" role="tabpanel" aria-labelledby={`tab-${c.id}`} className="concept">
        <p className="concept__line">{c.line}</p>
        <div className="concept__grid">
          <pre className="code graphite cut"><code>{c.code}</code></pre>
          <div className="concept__actions">
            {c.actions.map((a) => <ActionForm key={a.action} a={a} onRun={run} busy={busy} />)}
            <button type="button" className="link-button" disabled={busy} onClick={() => run({ label: "Reset", action: "reset" }, {})}>
              Reset the demo data
            </button>
          </div>
        </div>
        <Steps result={result} />
      </div>
    </div>
  );
}
