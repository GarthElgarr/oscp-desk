import { useState, type ReactNode } from "react";
import { Copy } from "lucide-react";
import {
  DEFAULT_SQL_QUERY,
  SQL_DIALECTS,
  SQL_PRESETS,
  SQL_QUERY_TYPES,
  sqlHighlight,
  sqlPreset,
  sqlPresetQueryType,
  sqlQuery,
  type SqlDialect,
  type SqlOrderDir,
  type SqlPresetId,
  type SqlQueryType,
} from "@/lib/sql-query";

const control = "min-h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg outline-none";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-sm">
      <span className="font-mono text-xs tracking-wide text-muted">{label}</span>
      {children}
    </label>
  );
}

function ChoiceRow<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { id: T; label: string }[];
  onChange: (id: T) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <span className="font-mono text-xs tracking-wide text-muted">{label}</span>
      <div className="flex gap-2 overflow-x-auto">
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={value === option.id}
            onClick={() => onChange(option.id)}
            className={
              "inline-flex min-h-11 shrink-0 items-center rounded-lg border px-3 text-sm " +
              (value === option.id ? "border-primary bg-raised text-fg" : "border-border bg-bg text-muted")
            }
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function SqlQueryBuilder() {
  const [dialect, setDialect] = useState<SqlDialect>(DEFAULT_SQL_QUERY.dialect);
  const [queryType, setQueryType] = useState<SqlQueryType>(DEFAULT_SQL_QUERY.queryType);
  const [table, setTable] = useState(DEFAULT_SQL_QUERY.table);
  const [columns, setColumns] = useState(DEFAULT_SQL_QUERY.columns);
  const [values, setValues] = useState(DEFAULT_SQL_QUERY.values);
  const [joinTable, setJoinTable] = useState(DEFAULT_SQL_QUERY.joinTable);
  const [joinOn, setJoinOn] = useState(DEFAULT_SQL_QUERY.joinOn);
  const [where, setWhere] = useState(DEFAULT_SQL_QUERY.where);
  const [orderBy, setOrderBy] = useState(DEFAULT_SQL_QUERY.orderBy);
  const [orderDir, setOrderDir] = useState<SqlOrderDir>(DEFAULT_SQL_QUERY.orderDir);
  const [limit, setLimit] = useState(DEFAULT_SQL_QUERY.limit);
  const [setClause, setSetClause] = useState(DEFAULT_SQL_QUERY.set);
  const [preset, setPreset] = useState<SqlPresetId | null>(null);
  const [copied, setCopied] = useState(false);

  const built = preset
    ? sqlPreset(dialect, preset, table)
    : sqlQuery({
        dialect,
        queryType,
        table,
        columns,
        values,
        joinTable,
        joinOn,
        where,
        orderBy,
        orderDir,
        limit,
        set: setClause,
      });
  const sql = "sql" in built ? built.sql : "";
  const error = "error" in built ? built.error : "";
  const highlight = sqlHighlight(queryType, preset);

  function touch() {
    setPreset(null);
  }

  function clear() {
    setDialect(DEFAULT_SQL_QUERY.dialect);
    setQueryType(DEFAULT_SQL_QUERY.queryType);
    setTable(DEFAULT_SQL_QUERY.table);
    setColumns(DEFAULT_SQL_QUERY.columns);
    setValues(DEFAULT_SQL_QUERY.values);
    setJoinTable(DEFAULT_SQL_QUERY.joinTable);
    setJoinOn(DEFAULT_SQL_QUERY.joinOn);
    setWhere(DEFAULT_SQL_QUERY.where);
    setOrderBy(DEFAULT_SQL_QUERY.orderBy);
    setOrderDir(DEFAULT_SQL_QUERY.orderDir);
    setLimit(DEFAULT_SQL_QUERY.limit);
    setSetClause(DEFAULT_SQL_QUERY.set);
    setPreset(null);
    setCopied(false);
  }

  async function copy() {
    if (!sql) return;
    try {
      await navigator.clipboard.writeText(sql);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1200);
    } catch {
      setCopied(false);
    }
  }

  const showSelect = queryType === "select";
  const showInsert = queryType === "insert";
  const showUpdate = queryType === "update";
  const showLimit = queryType === "select" || queryType === "update" || queryType === "delete";
  const showWhere = queryType !== "insert";

  return (
    <article id="builder-sql" className="min-w-0 overflow-hidden rounded-lg border border-primary bg-surface">
      <div className="border-b border-border px-4 py-3">
        <p className="font-mono text-xs text-primary">Builder</p>
        <h2 className="text-lg font-semibold">SQL Query</h2>
        <p className="mt-1 text-sm text-muted">
          Basic SELECT, INSERT, UPDATE, and DELETE for MySQL, PostgreSQL, MSSQL, and SQLite. The desk writes the statement. You paste it into the client you already opened.
        </p>
      </div>
      <div className="flex flex-col gap-3 px-4 py-4">
        <ChoiceRow
          label="DIALECT"
          value={dialect}
          options={SQL_DIALECTS}
          onChange={(id) => {
            setDialect(id);
          }}
        />
        <ChoiceRow
          label="QUERY"
          value={highlight.queryType}
          options={SQL_QUERY_TYPES}
          onChange={(id) => {
            setQueryType(id);
            if (id === "insert") {
              if (!columns.trim() || columns.trim() === "*") setColumns("username, email");
              if (!values.trim()) setValues("'alice', 'alice@example.com'");
            }
            if (id === "update" && !setClause.trim()) setSetClause("role = 'admin'");
            if (id === "select" && !columns.trim()) setColumns("*");
            touch();
          }}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="TABLE">
            <input
              className={control}
              value={table}
              onChange={(event) => {
                setTable(event.target.value);
              }}
              placeholder="users"
              spellCheck={false}
            />
          </Field>
          {showSelect || showInsert ? (
            <Field label="COLUMNS">
              <input
                className={control}
                value={columns}
                onChange={(event) => {
                  setColumns(event.target.value);
                  touch();
                }}
                placeholder={showInsert ? "username, email" : "id, username, email"}
                spellCheck={false}
              />
            </Field>
          ) : null}
          {showInsert ? (
            <Field label="VALUES">
              <input
                className={control}
                value={values}
                onChange={(event) => {
                  setValues(event.target.value);
                  touch();
                }}
                placeholder="'alice', 'alice@example.com'"
                spellCheck={false}
              />
            </Field>
          ) : null}
          {showUpdate ? (
            <Field label="SET">
              <input
                className={control}
                value={setClause}
                onChange={(event) => {
                  setSetClause(event.target.value);
                  touch();
                }}
                placeholder="role = 'admin'"
                spellCheck={false}
              />
            </Field>
          ) : null}
          {showSelect ? (
            <Field label="JOIN TABLE">
              <input
                className={control}
                value={joinTable}
                onChange={(event) => {
                  setJoinTable(event.target.value);
                  touch();
                }}
                placeholder="items"
                spellCheck={false}
              />
            </Field>
          ) : null}
          {showSelect ? (
            <Field label="JOIN ON">
              <input
                className={control}
                value={joinOn}
                onChange={(event) => {
                  setJoinOn(event.target.value);
                  touch();
                }}
                placeholder="users.id = items.user_id"
                spellCheck={false}
              />
            </Field>
          ) : null}
          {showWhere ? (
            <Field label="WHERE">
              <input
                className={control}
                value={where}
                onChange={(event) => {
                  setWhere(event.target.value);
                  touch();
                }}
                placeholder={showSelect ? "role = 'admin'" : "id = 1"}
                spellCheck={false}
              />
            </Field>
          ) : null}
          {showSelect ? (
            <Field label="ORDER BY">
              <input
                className={control}
                value={orderBy}
                onChange={(event) => {
                  setOrderBy(event.target.value);
                  touch();
                }}
                placeholder="id"
                spellCheck={false}
              />
            </Field>
          ) : null}
          {showSelect ? (
            <Field label="ORDER">
              <select
                className={control}
                value={orderDir}
                onChange={(event) => {
                  setOrderDir(event.target.value as SqlOrderDir);
                  touch();
                }}
              >
                <option value="ASC">ASC</option>
                <option value="DESC">DESC</option>
              </select>
            </Field>
          ) : null}
          {showLimit ? (
            <Field label={dialect === "mssql" ? "TOP" : "LIMIT"}>
              <input
                className={control}
                value={limit}
                onChange={(event) => {
                  setLimit(event.target.value);
                  touch();
                }}
                placeholder="10"
                spellCheck={false}
              />
            </Field>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          {SQL_PRESETS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={highlight.preset === item.id}
              onClick={() => {
                setPreset(item.id);
                setQueryType(sqlPresetQueryType(item.id));
              }}
              className={
                "inline-flex min-h-11 items-center rounded-lg border px-3 text-sm " +
                (highlight.preset === item.id ? "border-primary bg-raised text-fg" : "border-border bg-bg text-muted")
              }
            >
              {item.label}
            </button>
          ))}
          <button type="button" onClick={clear} className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted">
            Clear
          </button>
        </div>
      </div>
      <div className="flex flex-col gap-3 px-4 pb-4">
        <div className="flex items-center justify-between gap-2">
          <p className="font-mono text-xs tracking-wide text-muted">SQL</p>
          <button
            type="button"
            onClick={() => void copy()}
            disabled={!sql}
            className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs text-muted hover:text-fg disabled:opacity-40"
          >
            <Copy className="size-3.5" aria-hidden="true" />
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
        <pre className="max-w-full overflow-x-auto whitespace-pre-wrap break-words rounded-lg bg-bg p-3 font-mono text-xs leading-relaxed text-fg">
          {sql || error}
        </pre>
      </div>
    </article>
  );
}
