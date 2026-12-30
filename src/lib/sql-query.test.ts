import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_SQL_QUERY,
  SQL_PRESETS,
  sqlHighlight,
  sqlPreset,
  sqlPresetQueryType,
  sqlQuery,
  type SqlDialect,
  type SqlQueryInput,
  type SqlQueryType,
} from "./sql-query.ts";

const DIALECTS: SqlDialect[] = ["mysql", "postgresql", "mssql", "sqlite"];
const TYPES: SqlQueryType[] = ["select", "insert", "update", "delete"];

function input(partial: Partial<SqlQueryInput> = {}): SqlQueryInput {
  return { ...DEFAULT_SQL_QUERY, ...partial };
}

function sqlOf(partial: Partial<SqlQueryInput> = {}): string {
  const built = sqlQuery(input(partial));
  assert.ok("sql" in built);
  if (!("sql" in built)) return "";
  return built.sql;
}

test("the default query is a MySQL SELECT of every column from users", () => {
  assert.equal(sqlOf(), "SELECT *\nFROM users;");
});

test("SELECT lists named columns, a WHERE, ORDER BY, and a dialect-aware row cap", () => {
  for (const dialect of DIALECTS) {
    const sql = sqlOf({
      dialect,
      columns: "id, username, email",
      where: "role = 'admin'",
      orderBy: "id",
      orderDir: "DESC",
      limit: "10",
    });
    if (dialect === "mssql") {
      assert.equal(sql, "SELECT TOP 10 id, username, email\nFROM users\nWHERE role = 'admin'\nORDER BY id DESC;");
    } else {
      assert.equal(sql, "SELECT id, username, email\nFROM users\nWHERE role = 'admin'\nORDER BY id DESC\nLIMIT 10;");
    }
  }
});

test("SELECT can JOIN one table on a condition", () => {
  const sql = sqlOf({
    columns: "users.id, items.name",
    joinTable: "items",
    joinOn: "users.id = items.user_id",
    where: "users.id = 1",
  });
  assert.equal(sql, "SELECT users.id, items.name\nFROM users\nJOIN items ON users.id = items.user_id\nWHERE users.id = 1;");
});

test("INSERT writes columns and values for every dialect", () => {
  for (const dialect of DIALECTS) {
    const sql = sqlOf({
      dialect,
      queryType: "insert",
      table: "items",
      columns: "name, qty",
      values: "'widget', 3",
    });
    assert.equal(sql, "INSERT INTO items (name, qty)\nVALUES ('widget', 3);");
  }
});

test("UPDATE writes SET and WHERE for every dialect", () => {
  for (const dialect of DIALECTS) {
    const sql = sqlOf({
      dialect,
      queryType: "update",
      set: "role = 'admin'",
      where: "id = 1",
    });
    assert.equal(sql, "UPDATE users\nSET role = 'admin'\nWHERE id = 1;");
  }
});

test("DELETE writes FROM and WHERE for every dialect", () => {
  for (const dialect of DIALECTS) {
    const sql = sqlOf({
      dialect,
      queryType: "delete",
      where: "id = 1",
    });
    assert.equal(sql, "DELETE FROM users\nWHERE id = 1;");
  }
});

test("UPDATE and DELETE take a MySQL LIMIT and an MSSQL TOP", () => {
  assert.equal(
    sqlOf({ dialect: "mysql", queryType: "update", set: "role = 'admin'", where: "id = 1", limit: "1" }),
    "UPDATE users\nSET role = 'admin'\nWHERE id = 1\nLIMIT 1;",
  );
  assert.equal(
    sqlOf({ dialect: "mssql", queryType: "update", set: "role = 'admin'", where: "id = 1", limit: "1" }),
    "UPDATE TOP (1) users\nSET role = 'admin'\nWHERE id = 1;",
  );
  assert.equal(sqlOf({ dialect: "mysql", queryType: "delete", where: "id = 1", limit: "5" }), "DELETE FROM users\nWHERE id = 1\nLIMIT 5;");
  assert.equal(sqlOf({ dialect: "mssql", queryType: "delete", where: "id = 1", limit: "5" }), "DELETE TOP (5) FROM users\nWHERE id = 1;");
  assert.equal(sqlOf({ dialect: "postgresql", queryType: "delete", where: "id = 1", limit: "5" }), "DELETE FROM users\nWHERE id = 1;");
  assert.equal(sqlOf({ dialect: "sqlite", queryType: "update", set: "qty = 2", where: "id = 1", limit: "5" }), "UPDATE users\nSET qty = 2\nWHERE id = 1;");
});

test("every query type builds on every dialect", () => {
  for (const dialect of DIALECTS) {
    for (const queryType of TYPES) {
      const built = sqlQuery(
        input({
          dialect,
          queryType,
          columns: queryType === "insert" ? "username" : "*",
          values: "'alice'",
          set: "username = 'alice'",
          where: "id = 1",
        }),
      );
      assert.ok("sql" in built, `${dialect} ${queryType}`);
      if ("sql" in built) assert.match(built.sql, /;$/);
    }
  }
});

test("list databases, list tables, describe, version, and sample rows follow the dialect", () => {
  assert.equal(presetSql("mysql", "databases"), "SHOW DATABASES;");
  assert.equal(presetSql("postgresql", "databases"), "SELECT datname FROM pg_database;");
  assert.equal(presetSql("mssql", "databases"), "SELECT name FROM sys.databases;");
  assert.equal(presetSql("sqlite", "databases"), ".databases");

  assert.equal(presetSql("mysql", "tables"), "SHOW TABLES;");
  assert.equal(presetSql("postgresql", "tables"), "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public';");
  assert.equal(presetSql("mssql", "tables"), "SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES;");
  assert.equal(presetSql("sqlite", "tables"), "SELECT name FROM sqlite_master WHERE type='table';");

  assert.equal(presetSql("mysql", "describe", "items"), "DESCRIBE items;");
  assert.equal(
    presetSql("postgresql", "describe", "items"),
    "SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'items';",
  );
  assert.equal(presetSql("mssql", "describe", "items"), "EXEC sp_columns 'items';");
  assert.equal(presetSql("sqlite", "describe", "items"), "PRAGMA table_info(items);");

  assert.equal(presetSql("mysql", "version"), "SELECT VERSION(), CURRENT_USER();");
  assert.equal(presetSql("postgresql", "version"), "SELECT version(), current_user;");
  assert.equal(presetSql("mssql", "version"), "SELECT @@VERSION, SYSTEM_USER;");
  assert.equal(presetSql("sqlite", "version"), "SELECT sqlite_version();");

  assert.equal(presetSql("mysql", "sample", "items"), "SELECT * FROM items LIMIT 10;");
  assert.equal(presetSql("postgresql", "sample", "items"), "SELECT * FROM items LIMIT 10;");
  assert.equal(presetSql("sqlite", "sample", "items"), "SELECT * FROM items LIMIT 10;");
  assert.equal(presetSql("mssql", "sample", "items"), "SELECT TOP 10 * FROM items;");
});

test("an empty table name falls back to users for describe and sample", () => {
  assert.equal(presetSql("mysql", "describe", ""), "DESCRIBE users;");
  assert.equal(presetSql("mssql", "sample", "  "), "SELECT TOP 10 * FROM users;");
});

test("a bad table, a half JOIN, and a stacked WHERE are refused", () => {
  const badTable = sqlQuery(input({ table: "users;drop" }));
  assert.ok("error" in badTable);
  const halfJoin = sqlQuery(input({ joinTable: "items" }));
  assert.ok("error" in halfJoin);
  const stacked = sqlQuery(input({ where: "id = 1; DROP TABLE users" }));
  assert.ok("error" in stacked);
  const badLimit = sqlQuery(input({ limit: "ten" }));
  assert.ok("error" in badLimit);
});

function presetSql(dialect: SqlDialect, preset: "databases" | "tables" | "describe" | "version" | "sample", table = "users"): string {
  const built = sqlPreset(dialect, preset, table);
  assert.ok("sql" in built);
  if (!("sql" in built)) return "";
  return built.sql;
}

test("preset highlight matches the generated statement", () => {
  // Clicking DELETE, then the Sample 10 rows preset: the preview is a SELECT,
  // so SELECT (not DELETE) is the highlighted query type and the preset stays lit.
  const afterPreset = sqlHighlight("delete", "sample");
  assert.deepEqual(afterPreset, { queryType: "select", preset: "sample" });
  for (const dialect of DIALECTS) {
    for (const item of SQL_PRESETS) {
      const sql = presetSql(dialect, item.id);
      assert.equal(sqlPresetQueryType(item.id), "select");
      assert.doesNotMatch(sql, /^(INSERT|UPDATE|DELETE)\b/);
      assert.deepEqual(sqlHighlight("delete", item.id), { queryType: "select", preset: item.id });
    }
  }
  // Clicking a query-type button clears the preset, so only that button stays lit.
  for (const type of TYPES) {
    assert.deepEqual(sqlHighlight(type, null), { queryType: type, preset: null });
  }
});
