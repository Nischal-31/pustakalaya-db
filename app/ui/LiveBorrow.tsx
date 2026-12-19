"use client";

import { useEffect, useState } from "react";
import { call, type Result } from "./api";
import { Steps } from "./Steps";

// The core of borrow_before_insert; the full trigger is in db/schema.sql and the report
const TRIGGER = `SELECT copies_available INTO available
FROM books WHERE book_id = NEW.book_id;

IF available IS NULL OR available <= 0 THEN
  SIGNAL SQLSTATE '45000'
  SET MESSAGE_TEXT = 'No copies of this book are available';
END IF;`;

export function LiveStatus() {
  const [state, setState] = useState<"checking" | "on" | "off">("checking");
  useEffect(() => {
    call("ping").then((r) => setState(r.steps ? "on" : "off"));
  }, []);
  return (
    <p className={`live live--${state}`} role="status">
      {state === "checking" && "Checking the live database"}
      {state === "on" && "Live database online"}
      {state === "off" && "Live database offline, see the report for recorded output"}
    </p>
  );
}

export function LiveBorrow() {
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);

  async function borrow() {
    setBusy(true);
    setResult(await call("borrow", { member_id: 4, book_id: 4 }));
    setBusy(false);
  }

  return (
    <div className="hero-panel graphite cut">
      <div className="hero-panel__bar">
        <span>borrow_before_insert</span>
        <span>Priya asks for Clean Code</span>
      </div>
      <pre className="code"><code>{TRIGGER}</code></pre>
      <div className="hero-panel__run">
        <button type="button" className="key key--primary" onClick={borrow} disabled={busy} aria-busy={busy}>
          {busy ? "Running" : "Run the INSERT"}
        </button>
        <span className="hint">member 4, book 4, due in 14 days</span>
      </div>
      <Steps result={result} />
    </div>
  );
}
