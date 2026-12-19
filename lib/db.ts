import mysql from "mysql2/promise";

// One small pool per function instance; the database is a laptop behind a tunnel.
let pool: mysql.Pool | undefined;

export function db() {
  pool ??= mysql.createPool({
    host: process.env.MYSQL_HOST,
    port: Number(process.env.MYSQL_PORT ?? 3306),
    user: process.env.MYSQL_USER,
    password: process.env.MYSQL_PASSWORD,
    database: process.env.MYSQL_DATABASE,
    connectionLimit: 3,
    connectTimeout: 5000,
    dateStrings: true,
    decimalNumbers: false,
  });
  return pool;
}
