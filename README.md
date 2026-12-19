# Pustakalaya DB

[![Live demo](https://img.shields.io/badge/live%20demo-pustakalaya--db.vercel.app-000000?logo=vercel)](https://pustakalaya-db.vercel.app) [![License: MIT](https://img.shields.io/github/license/Nischal-31/pustakalaya-db)](LICENSE)

Project: ![MySQL 8](https://img.shields.io/badge/MySQL-8-4479A1?logo=mysql&logoColor=white) ![Python 3.8+](https://img.shields.io/badge/Python-3.8%2B-3776AB?logo=python&logoColor=white) ![pandas](https://img.shields.io/badge/pandas-150458?logo=pandas&logoColor=white) ![Jupyter](https://img.shields.io/badge/Jupyter-F37626?logo=jupyter&logoColor=white)  
Website: ![Next.js 16](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white) ![Vercel](https://img.shields.io/badge/Vercel-000000?logo=vercel&logoColor=white) ![ngrok](https://img.shields.io/badge/ngrok-1F1E37?logo=ngrok&logoColor=white)

A library management database in MySQL 8, built for the Advanced Database course at Kathmandu College of Technology. It covers CRUD, a temporal history table, indexing, triggers, stored procedures and views. This repo is its website: a showcase page and a live demo that runs real SQL.

**Live site:** https://pustakalaya-db.vercel.app

![The Pustakalaya DB site: the borrow_before_insert trigger refusing a loan with ERROR 1644 when no copies are left](docs/screenshot.png)

## How the live demo is wired

```
Browser ──▶ Vercel (Next.js page + /api/demo) ──HTTPS──▶ ngrok ──▶ laptop: same app on :4100 ──▶ MySQL (pustakalaya_demo)
```

- `app/api/demo/route.ts` has a fixed list of actions (borrow, return, history, EXPLAIN, CALL …). Visitors can't send raw SQL.
- On Vercel, `DEMO_ORIGIN` is set, so the route forwards each request to the laptop with the `DEMO_KEY` header.
- On the laptop, `MYSQL_*` and `DEMO_KEY` are set. The route runs the SQL and rejects requests without the key.
- When the laptop is off, the site still loads, and the demo shows "offline" with a link to the report.

## Database

`db/schema.sql` builds the `pustakalaya_demo` database: tables, indexes, 5 triggers, 3 procedures, 2 views, a 5,000-row `index_demo` table, and `reset_demo()`, a `SQL SECURITY DEFINER` procedure behind the "Reset the demo data" button. The web user `pustakalaya` only has `SELECT, INSERT, UPDATE, DELETE, EXECUTE` on that database.

```bash
mysql -uroot -p < db/schema.sql
```

## Laptop services (start on boot)

| Service | What it runs |
| --- | --- |
| `mysql` | MySQL 8 |
| `pustakalaya-api` | `next start -p 4100 -H 127.0.0.1` in this folder, reading `.env.local` |
| `ngrok` | `https://patronage-roaming-imply.ngrok-free.dev` → `127.0.0.1:4100` |

Check them with `systemctl status mysql pustakalaya-api ngrok`. After changing the code, run `npm run build && sudo systemctl restart pustakalaya-api`.

## Environment variables

| Where | Variables |
| --- | --- |
| Laptop `.env.local` | `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE`, `DEMO_KEY` |
| Vercel | `DEMO_ORIGIN`, `DEMO_KEY` (the same key) |

## Original project files

`public/files/` holds the report PDF, `library_dbms.py` and the Jupyter notebook.

Nischal Moktan. December 2026.

## License

The code and the demo notebook are under the [MIT License](LICENSE). The report PDF (`public/files/pustakalaya-db-report.pdf`) is not covered: it is a co-written project document, all rights reserved.
