export type SqlDialect = "mysql" | "postgresql" | "mssql" | "sqlite";
export type SqlQueryType = "select" | "insert" | "update" | "delete";
export type SqlOrderDir = "ASC" | "DESC";
export type SqlPresetId = "databases" | "tables" | "describe" | "version" | "sample";

export type SqlQueryInput = {
  dialect: SqlDialect;
  queryType: SqlQueryType;
  table: string;
  columns: string;
  values: string;
  joinTable: string;
  joinOn: string;
  where: string;
  orderBy: string;
  orderDir: SqlOrderDir;
  limit: string;
  set: string;
};

export const SQL_DIALECTS: { id: SqlDialect; label: string }[] = [
  { id: "mysql", label: "MySQL" },
  { id: "postgresql", label: "PostgreSQL" },
  { id: "mssql", label: "MSSQL" },
  { id: "sqlite", label: "SQLite" },
];

export const SQL_QUERY_TYPES: { id: SqlQueryType; label: string }[] = [
  { id: "select", label: "SELECT" },
  { id: "insert", label: "INSERT" },
  { id: "update", label: "UPDATE" },
  { id: "delete", label: "DELETE" },
];

export const SQL_PRESETS: { id: SqlPresetId; label: string }[] = [
  { id: "databases", label: "List databases" },
  { id: "tables", label: "List tables" },
  { id: "describe", label: "Describe table" },
  { id: "version", label: "Version & user" },
  { id: "sample", label: "Sample 10 rows" },
];

export const DEFAULT_SQL_QUERY: SqlQueryInput = {
  dialect: "mysql",
  queryType: "select",
  table: "users",
  columns: "*",
  values: "",
  joinTable: "",
  joinOn: "",
  where: "",
  orderBy: "",
  orderDir: "ASC",
  limit: "",
  set: "",
};

const DIALECTS = new Set<string>(SQL_DIALECTS.map((item) => item.id));
const QUERY_TYPES = new Set<string>(SQL_QUERY_TYPES.map((item) => item.id));
const PRESETS = new Set<string>(SQL_PRESETS.map((item) => item.id));
const QUALIFIED = /^[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)?$/;
const MAX_FRAGMENT = 240;
const MAX_LIMIT = 100_000;

export function sqlQuery(input: SqlQueryInput): { sql: string } | { error: string } {
  if (!DIALECTS.has(input.dialect)) return { error: "Pick MySQL, PostgreSQL, MSSQL, or SQLite." };
  if (!QUERY_TYPES.has(input.queryType)) return { error: "Pick SELECT, INSERT, UPDATE, or DELETE." };
  const table = ident(input.table, "users");
  if (!table) return { error: "The table name is letters, numbers, and underscore, such as users." };
  if (input.queryType === "select") return selectSql(input, table);
  if (input.queryType === "insert") return insertSql(input, table);
  if (input.queryType === "update") return updateSql(input, table);
  return deleteSql(input, table);
}

/**
 * Query type a preset writes. Every preset lists or reads data, so each one is a
 * SELECT-style statement (or the dialect's SHOW / DESCRIBE / PRAGMA equivalent).
 * The builder uses this so the highlighted QUERY button matches the preview.
 */
export function sqlPresetQueryType(_preset: SqlPresetId): SqlQueryType {
  return "select";
}

/** Highlight state for the QUERY buttons and the preset buttons. */
export function sqlHighlight(queryType: SqlQueryType, preset: SqlPresetId | null): { queryType: SqlQueryType; preset: SqlPresetId | null } {
  return { queryType: preset ? sqlPresetQueryType(preset) : queryType, preset };
}

export function sqlPreset(dialect: SqlDialect, preset: SqlPresetId, tableName: string): { sql: string } | { error: string } {
  if (!DIALECTS.has(dialect)) return { error: "Pick MySQL, PostgreSQL, MSSQL, or SQLite." };
  if (!PRESETS.has(preset)) return { error: "That preset is not one this builder writes." };
  const table = ident(tableName, "users");
  if ((preset === "describe" || preset === "sample") && !table) {
    return { error: "The table name is letters, numbers, and underscore, such as users." };
  }
  const name = table || "users";
  if (preset === "databases") return { sql: listDatabases(dialect) };
  if (preset === "tables") return { sql: listTables(dialect) };
  if (preset === "describe") return { sql: describeTable(dialect, name) };
  if (preset === "version") return { sql: versionUser(dialect) };
  return { sql: sampleRows(dialect, name) };
}

function selectSql(input: SqlQueryInput, table: string): { sql: string } | { error: string } {
  const columns = selectColumns(input.columns);
  if (!columns) return { error: "Columns are * or a comma-separated list, such as id, username, email." };
  const joinTableRaw = input.joinTable.trim();
  const joinOnRaw = input.joinOn.trim();
  if ((joinTableRaw && !joinOnRaw) || (!joinTableRaw && joinOnRaw)) {
    return { error: "A JOIN needs both the table and the ON condition." };
  }
  let join = "";
  if (joinTableRaw) {
    const joinTable = ident(joinTableRaw, "");
    if (!joinTable) return { error: "The JOIN table is letters, numbers, and underscore, such as items." };
    const on = fragment(joinOnRaw);
    if (!on) return { error: "The JOIN ON condition is one line, such as users.id = items.user_id." };
    join = `JOIN ${joinTable} ON ${on}`;
  }
  const where = optionalFragment(input.where, "The WHERE condition is one line, such as role = 'admin'.");
  if (where && "error" in where) return where;
  const orderByRaw = input.orderBy.trim();
  let order = "";
  if (orderByRaw) {
    const orderBy = columnName(orderByRaw);
    if (!orderBy) return { error: "ORDER BY is a column name, such as id." };
    const dir = input.orderDir === "DESC" ? "DESC" : "ASC";
    order = `ORDER BY ${orderBy} ${dir}`;
  }
  const limit = rowLimit(input.limit);
  if (limit && "error" in limit) return limit;
  const top = input.dialect === "mssql" && limit ? `TOP ${limit.n} ` : "";
  const lines = [`SELECT ${top}${columns}`, `FROM ${table}`];
  if (join) lines.push(join);
  if (where?.text) lines.push(`WHERE ${where.text}`);
  if (order) lines.push(order);
  if (limit && input.dialect !== "mssql") lines.push(`LIMIT ${limit.n}`);
  return { sql: `${lines.join("\n")};` };
}

function insertSql(input: SqlQueryInput, table: string): { sql: string } | { error: string } {
  const columns = insertColumns(input.columns);
  if (!columns) return { error: "INSERT columns are a comma-separated list, such as username, email." };
  const values = fragment(input.values);
  if (!values) return { error: "INSERT values are one line, such as 'alice', 'alice@example.com'." };
  const wrapped = values.startsWith("(") && values.endsWith(")") ? values : `(${values})`;
  return { sql: `INSERT INTO ${table} (${columns})\nVALUES ${wrapped};` };
}

function updateSql(input: SqlQueryInput, table: string): { sql: string } | { error: string } {
  const set = fragment(input.set);
  if (!set) return { error: "SET is one line of assignments, such as role = 'admin'." };
  const where = optionalFragment(input.where, "The WHERE condition is one line, such as id = 1.");
  if (where && "error" in where) return where;
  const limit = rowLimit(input.limit);
  if (limit && "error" in limit) return limit;
  const top = input.dialect === "mssql" && limit ? `TOP (${limit.n}) ` : "";
  const lines = [`UPDATE ${top}${table}`, `SET ${set}`];
  if (where?.text) lines.push(`WHERE ${where.text}`);
  if (limit && input.dialect === "mysql") lines.push(`LIMIT ${limit.n}`);
  return { sql: `${lines.join("\n")};` };
}

function deleteSql(input: SqlQueryInput, table: string): { sql: string } | { error: string } {
  const where = optionalFragment(input.where, "The WHERE condition is one line, such as id = 1.");
  if (where && "error" in where) return where;
  const limit = rowLimit(input.limit);
  if (limit && "error" in limit) return limit;
  const top = input.dialect === "mssql" && limit ? `TOP (${limit.n}) ` : "";
  const lines = [`DELETE ${top}FROM ${table}`];
  if (where?.text) lines.push(`WHERE ${where.text}`);
  if (limit && input.dialect === "mysql") lines.push(`LIMIT ${limit.n}`);
  return { sql: `${lines.join("\n")};` };
}

function listDatabases(dialect: SqlDialect): string {
  if (dialect === "mysql") return "SHOW DATABASES;";
  if (dialect === "postgresql") return "SELECT datname FROM pg_database;";
  if (dialect === "mssql") return "SELECT name FROM sys.databases;";
  return ".databases";
}

function listTables(dialect: SqlDialect): string {
  if (dialect === "mysql") return "SHOW TABLES;";
  if (dialect === "postgresql") return "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public';";
  if (dialect === "mssql") return "SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES;";
  return "SELECT name FROM sqlite_master WHERE type='table';";
}

function describeTable(dialect: SqlDialect, table: string): string {
  if (dialect === "mysql") return `DESCRIBE ${table};`;
  if (dialect === "postgresql") {
    return `SELECT column_name, data_type FROM information_schema.columns WHERE table_name = '${sqlString(table)}';`;
  }
  if (dialect === "mssql") return `EXEC sp_columns '${sqlString(table)}';`;
  return `PRAGMA table_info(${table});`;
}

function versionUser(dialect: SqlDialect): string {
  if (dialect === "mysql") return "SELECT VERSION(), CURRENT_USER();";
  if (dialect === "postgresql") return "SELECT version(), current_user;";
  if (dialect === "mssql") return "SELECT @@VERSION, SYSTEM_USER;";
  return "SELECT sqlite_version();";
}

function sampleRows(dialect: SqlDialect, table: string): string {
  if (dialect === "mssql") return `SELECT TOP 10 * FROM ${table};`;
  return `SELECT * FROM ${table} LIMIT 10;`;
}

function ident(value: string, fallback: string): string | null {
  const text = value.trim() || fallback;
  if (!text) return null;
  return QUALIFIED.test(text) ? text : null;
}

function columnName(value: string): string | null {
  const text = value.trim();
  if (text === "*") return "*";
  return QUALIFIED.test(text) ? text : null;
}

function selectColumns(value: string): string | null {
  const text = value.trim() || "*";
  if (text === "*") return "*";
  const parts = splitList(text);
  if (!parts || parts.length === 0) return null;
  const cols: string[] = [];
  for (const part of parts) {
    const col = columnName(part);
    if (!col || col === "*") return null;
    cols.push(col);
  }
  return cols.join(", ");
}

function insertColumns(value: string): string | null {
  const parts = splitList(value);
  if (!parts || parts.length === 0) return null;
  const cols: string[] = [];
  for (const part of parts) {
    const col = columnName(part);
    if (!col || col === "*") return null;
    cols.push(col);
  }
  return cols.join(", ");
}

function splitList(value: string): string[] | null {
  const text = value.trim();
  if (!text || text.length > MAX_FRAGMENT) return null;
  const parts = text.split(",").map((part) => part.trim());
  if (parts.some((part) => !part)) return null;
  return parts;
}

function fragment(value: string): string | null {
  const text = value.replace(/[\n\r]/g, " ").trim();
  if (!text || text.length > MAX_FRAGMENT) return null;
  if (text.includes(";") || text.includes("--") || text.includes("/*")) return null;
  return text;
}

function optionalFragment(value: string, error: string): { text: string } | { error: string } | null {
  if (!value.trim()) return null;
  const text = fragment(value);
  if (!text) return { error };
  return { text };
}

function rowLimit(value: string): { n: string } | { error: string } | null {
  const text = value.trim();
  if (!text) return null;
  if (!/^\d+$/.test(text)) return { error: "The row count is a whole number, such as 10." };
  const n = Number(text);
  if (n < 1 || n > MAX_LIMIT) return { error: "The row count is 1 to 100000." };
  return { n: String(n) };
}

function sqlString(value: string): string {
  return value.replace(/'/g, "''");
}
