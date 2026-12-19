import mysql from "mysql2/promise";
import { db } from "@/lib/db";

export type Step = {
  sql: string;
  columns?: string[];
  rows?: unknown[][];
  message?: string;
  error?: string;
};

type Body = Record<string, unknown>;

const FIELDS = new Set(["name", "phone", "membership_type", "fine_due"]);
const TYPES = new Set(["Student", "Faculty", "Public"]);

class BadInput extends Error {}

function int(v: unknown, name: string) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1 || n > 1_000_000) throw new BadInput(`${name} must be a positive whole number`);
  return n;
}

function text(v: unknown, name: string, max = 100) {
  if (typeof v !== "string" || !v.trim() || v.length > max) throw new BadInput(`${name} must be 1 to ${max} characters`);
  return v.trim();
}

// Runs one statement and turns any result shape (rows, OK packet, CALL result sets) into a Step.
async function run(sql: string, params: unknown[] = []): Promise<Step> {
  const shown = mysql.format(sql, params as mysql.SqlValue[]);
  try {
    const [result, fields] = await db().query({ sql, values: params, rowsAsArray: true });
    if (Array.isArray(result)) {
      // CALL returns [rows, ..., OkPacket]; the first row set is what the procedure SELECTs
      const isCall = Array.isArray(fields) && Array.isArray(fields[0]);
      if (isCall) {
        const sets = result as unknown[];
        const f = (fields as unknown as mysql.FieldPacket[][])[0];
        const ok = sets[sets.length - 1] as mysql.ResultSetHeader;
        if (f && Array.isArray(sets[0])) return { sql: shown, columns: f.map((c) => c.name), rows: sets[0] as unknown[][] };
        return { sql: shown, message: `${ok.affectedRows} row(s) affected` };
      }
      return {
        sql: shown,
        columns: (fields as mysql.FieldPacket[]).map((c) => c.name),
        rows: result as unknown[][],
      };
    }
    const ok = result as mysql.ResultSetHeader;
    return { sql: shown, message: `${ok.affectedRows} row(s) affected` };
  } catch (e) {
    const err = e as { errno?: number; sqlState?: string; message: string };
    if (err.sqlState) return { sql: shown, error: `ERROR ${err.errno} (${err.sqlState}): ${err.message}` };
    throw e; // connection-level failure: handled as "offline" below
  }
}

const books = () => run("SELECT book_id, title, copies_available FROM books");
const history = (id: number) =>
  run(
    `SELECT history_id, member_id, name, membership_type, fine_due, valid_from, valid_to, operation
     FROM member_history WHERE member_id = ? ORDER BY history_id`,
    [id],
  );

const actions: Record<string, (b: Body) => Promise<Step[]>> = {
  ping: async () => [await run("SELECT 1 AS ok")],
  members: async () => [await run("SELECT member_id, name, email, membership_type, fine_due FROM members")],

  insert_member: async (b) => {
    const name = text(b.name, "name");
    const email = text(b.email, "email");
    const type = TYPES.has(b.membership_type as string) ? b.membership_type : "Student";
    const ins = await run(
      "INSERT INTO members (name, email, phone, membership_type, fine_due) VALUES (?, ?, ?, ?, ?)",
      [name, email, "9841000000", type, 0],
    );
    if (ins.error) return [ins];
    return [ins, await run("SELECT member_id, name, email, membership_type, fine_due FROM members")];
  },

  update_member: async (b) => {
    const id = int(b.member_id, "member_id");
    const field = String(b.field);
    if (!FIELDS.has(field)) return [{ sql: `UPDATE members SET ${field.slice(0, 30)} = …`, error: `Field '${field.slice(0, 30)}' cannot be updated` }];
    const value = field === "fine_due" ? Number(b.value) : text(b.value, "value");
    if (field === "fine_due" && !(Number.isFinite(value) && (value as number) >= 0 && (value as number) < 10000))
      throw new BadInput("fine_due must be between 0 and 9999.99");
    const upd = await run(`UPDATE members SET ${field} = ? WHERE member_id = ?`, [value, id]);
    return [upd, await history(id)];
  },

  delete_member: async (b) => {
    const id = int(b.member_id, "member_id");
    return [
      await run("SELECT COUNT(*) AS borrowings FROM borrowings"),
      await run("DELETE FROM members WHERE member_id = ?", [id]),
      await run("SELECT COUNT(*) AS borrowings FROM borrowings"),
      await history(id),
    ];
  },

  history: async (b) => [await history(int(b.member_id, "member_id"))],

  as_of: async (b) => {
    const id = int(b.member_id, "member_id");
    // Minutes ago, measured on the server's clock, so the visitor's timezone never matters
    const mins = Number(b.minutes_ago);
    if (!(Number.isFinite(mins) && mins >= 0 && mins <= 100000)) throw new BadInput("minutes ago must be 0 to 100000");
    const at = (await run("SELECT NOW(6) - INTERVAL ? SECOND AS t", [Math.round(mins * 60)])).rows?.[0]?.[0];
    return [
      await run(
        `SELECT member_id, name, membership_type, fine_due, valid_from, valid_to
         FROM member_history
         WHERE member_id = ? AND operation <> 'DELETE'
           AND valid_from <= ? AND (valid_to IS NULL OR valid_to > ?)`,
        [id, at, at],
      ),
    ];
  },

  explain: async () => {
    const q = "SELECT member_id, name, fine_due FROM index_demo";
    return [
      await run(`EXPLAIN ${q} IGNORE INDEX (idx_member_fine) WHERE fine_due > ?`, [190]),
      await run(`EXPLAIN ANALYZE ${q} IGNORE INDEX (idx_member_fine) WHERE fine_due > ?`, [190]),
      await run(`EXPLAIN ${q} WHERE fine_due > ?`, [190]),
      await run(`EXPLAIN ANALYZE ${q} WHERE fine_due > ?`, [190]),
    ];
  },

  borrow: async (b) => {
    const ins = await run(
      "INSERT INTO borrowings (member_id, book_id, borrow_date, due_date) VALUES (?, ?, CURDATE(), CURDATE() + INTERVAL 14 DAY)",
      [int(b.member_id, "member_id"), int(b.book_id, "book_id")],
    );
    return [ins, await books()];
  },

  return_book: async (b) => {
    const upd = await run("UPDATE borrowings SET return_date = CURDATE() WHERE borrow_id = ? AND return_date IS NULL", [
      int(b.borrow_id, "borrow_id"),
    ]);
    return [upd, await books()];
  },

  borrowings: async () => [
    await run(
      `SELECT br.borrow_id, m.name AS member, b.title, br.due_date, br.return_date
       FROM borrowings br JOIN members m USING (member_id) JOIN books b USING (book_id) ORDER BY br.borrow_id`,
    ),
    await books(),
  ],

  proc_details: async (b) => [await run("CALL get_member_details(?)", [int(b.member_id, "member_id")])],
  proc_stats: async () => [await run("CALL calculate_fine_statistics()")],
  proc_fines: async () => [
    await run("CALL apply_overdue_fines(CURDATE(), ?)", [5]),
    await run("CALL calculate_fine_statistics()"),
  ],

  view_summary: async () => [await run("SELECT * FROM member_summary")],
  view_overdue: async () => [await run("SELECT * FROM overdue_books")],

  reset: async () => [await run("CALL reset_demo()"), await run("SELECT * FROM member_summary")],
};

// Two deployments share this file:
// - Vercel sets DEMO_ORIGIN (the laptop's ngrok URL) and forwards every request there.
// - The laptop sets MYSQL_* and DEMO_KEY, and only answers requests that carry the key.
async function forward(request: Request) {
  try {
    const res = await fetch(`${process.env.DEMO_ORIGIN}/api/demo`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-demo-key": process.env.DEMO_KEY ?? "",
        "ngrok-skip-browser-warning": "1",
      },
      body: await request.text(),
      signal: AbortSignal.timeout(10_000),
    });
    // ngrok answers with its own HTML error page when the laptop is off
    if (!res.headers.get("content-type")?.includes("application/json")) return Response.json({ offline: true }, { status: 503 });
    return new Response(res.body, { status: res.status, headers: { "content-type": "application/json" } });
  } catch {
    return Response.json({ offline: true }, { status: 503 });
  }
}

export async function POST(request: Request) {
  if (process.env.DEMO_ORIGIN) return forward(request);
  const key = process.env.DEMO_KEY;
  if (key && request.headers.get("x-demo-key") !== key) return Response.json({ error: "Forbidden" }, { status: 403 });

  let body: Body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Body must be JSON" }, { status: 400 });
  }
  const action = actions[String(body.action)];
  if (!action) return Response.json({ error: "Unknown action" }, { status: 400 });
  try {
    return Response.json({ steps: await action(body) });
  } catch (e) {
    if (e instanceof BadInput) return Response.json({ error: e.message }, { status: 400 });
    console.error("demo db offline:", (e as Error).message);
    return Response.json({ offline: true }, { status: 503 });
  }
}
