import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js';

/**
 * Mimics the subset of the expo-sqlite async API that this app's db layer
 * uses (execAsync, runAsync, getAllAsync, getFirstAsync, withTransactionAsync),
 * backed by sql.js (WASM SQLite) with the file persisted to disk through the
 * Electron main process. This lets src/db/*.ts (ported from the mobile app)
 * run unchanged against this shim.
 */
export interface SQLiteRunResult {
  lastInsertRowId: number;
  changes: number;
}

export interface SQLiteDatabase {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, ...params: unknown[]): Promise<SQLiteRunResult>;
  getAllAsync<T>(sql: string, ...params: unknown[]): Promise<T[]>;
  getFirstAsync<T>(sql: string, ...params: unknown[]): Promise<T | null>;
  withTransactionAsync(fn: () => Promise<void>): Promise<void>;
}

function normalizeParams(args: unknown[]): unknown[] {
  if (args.length === 1 && Array.isArray(args[0])) return args[0] as unknown[];
  return args;
}

let sqlJsPromise: Promise<SqlJsStatic> | undefined;
function loadSqlJs(): Promise<SqlJsStatic> {
  const existing = sqlJsPromise;
  if (existing) return existing;
  const created = initSqlJs({
    locateFile: (file: string) => new URL(file, document.baseURI).toString(),
  });
  sqlJsPromise = created;
  return created;
}

class SqlJsDatabaseWrapper implements SQLiteDatabase {
  private inTransaction = false;

  constructor(private raw: Database) {}

  private async persist(): Promise<void> {
    if (this.inTransaction) return;
    const data = this.raw.export();
    await window.desktopApi.db.save(data);
  }

  async execAsync(sql: string): Promise<void> {
    this.raw.run(sql);
    await this.persist();
  }

  async runAsync(sql: string, ...params: unknown[]): Promise<SQLiteRunResult> {
    const bind = normalizeParams(params);
    this.raw.run(sql, bind as never);
    const changes = this.raw.getRowsModified();
    let lastInsertRowId = 0;
    const idRows = this.raw.exec('SELECT last_insert_rowid() AS id');
    if (idRows.length > 0 && idRows[0].values.length > 0) {
      lastInsertRowId = Number(idRows[0].values[0][0]);
    }
    await this.persist();
    return { lastInsertRowId, changes };
  }

  async getAllAsync<T>(sql: string, ...params: unknown[]): Promise<T[]> {
    const bind = normalizeParams(params);
    const stmt = this.raw.prepare(sql);
    try {
      if (bind.length > 0) stmt.bind(bind as never);
      const rows: T[] = [];
      while (stmt.step()) {
        rows.push(stmt.getAsObject() as T);
      }
      return rows;
    } finally {
      stmt.free();
    }
  }

  async getFirstAsync<T>(sql: string, ...params: unknown[]): Promise<T | null> {
    const rows = await this.getAllAsync<T>(sql, ...params);
    return rows.length > 0 ? rows[0] : null;
  }

  async withTransactionAsync(fn: () => Promise<void>): Promise<void> {
    this.raw.run('BEGIN TRANSACTION');
    this.inTransaction = true;
    try {
      await fn();
      this.raw.run('COMMIT');
    } catch (error) {
      try {
        this.raw.run('ROLLBACK');
      } catch {
        // ignore rollback failure, original error is what matters
      }
      throw error;
    } finally {
      this.inTransaction = false;
    }
    await this.persist();
  }
}

let databasePromise: Promise<SQLiteDatabase> | undefined;

export async function openDatabaseAsync(): Promise<SQLiteDatabase> {
  if (!databasePromise) {
    databasePromise = (async () => {
      const SQL = await loadSqlJs();
      const existing = await window.desktopApi.db.load();
      const raw = existing ? new SQL.Database(existing) : new SQL.Database();
      return new SqlJsDatabaseWrapper(raw);
    })();
  }
  return databasePromise;
}
