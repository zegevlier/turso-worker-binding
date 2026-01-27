import { createClient, type Client, type Config, type ResultSet } from "@libsql/client/web";
import { D1Database, D1PreparedStatement, D1Result, D1ExecResult, D1DatabaseSession } from "./d1-interfaces";

export * from "./d1-interfaces";

export function createTursoBinding(config: Config): D1Database {
    const client = createClient(config);
    return new TursoD1Database(client);
}

class TursoD1Database implements D1Database {
    constructor(private client: Client) { }

    prepare(query: string): D1PreparedStatement {
        return new TursoPreparedStatement(this.client, query);
    }

    async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
        const tursoStatements = statements.map((stmt) => {
            const tStmt = stmt as TursoPreparedStatement;
            return { sql: tStmt.query, args: tStmt.params };
        });
        // D1 batch is a transaction, "write" ensures we can do writes.
        const results = await this.client.batch(tursoStatements, "write");
        return results.map((rs) => resultSetToD1Result(rs));
    }

    async exec(query: string): Promise<D1ExecResult> {
        const start = performance.now();
        try {
            await this.client.execute(query);
        } catch (e: any) {
            throw new Error(`Turso exec error for query "${query}": ${e.message}`);
        }
        const end = performance.now();
        return {
            count: 1,
            duration: end - start,
        };
    }

    async dump(): Promise<ArrayBuffer> {
        throw new Error("dump() is not implemented for Turso D1 adapter");
    }

    withSession(constraintOrBookmark?: unknown): D1DatabaseSession {
        return new TursoD1DatabaseSession(this.client);
    }
}

class TursoD1DatabaseSession implements D1DatabaseSession {
    constructor(private client: Client) { }

    prepare(query: string): D1PreparedStatement {
        return new TursoPreparedStatement(this.client, query);
    }

    async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
        const tursoStatements = statements.map((stmt) => {
            const tStmt = stmt as TursoPreparedStatement;
            return { sql: tStmt.query, args: tStmt.params };
        });
        const results = await this.client.batch(tursoStatements, "write");
        return results.map((rs) => resultSetToD1Result(rs));
    }

    getBookmark(): string | null {
        return null;
    }
}

class TursoPreparedStatement implements D1PreparedStatement {
    constructor(private client: Client, public query: string, public params: any[] = []) { }

    bind(...values: unknown[]): D1PreparedStatement {
        return new TursoPreparedStatement(this.client, this.query, values);
    }

    first<T = unknown>(colName: string): Promise<T | null>;
    first<T = Record<string, unknown>>(): Promise<T | null>;
    async first<T = unknown>(colName?: string): Promise<T | null> {
        const rs = await this.client.execute({ sql: this.query, args: this.params });
        if (rs.rows.length === 0) return null;
        const row = rs.rows[0];
        if (colName) {
            if (typeof row === 'object' && row !== null && colName in row) {
                return (row as any)[colName] as T;
            }
            return null;
        }
        return row as unknown as T;
    }

    async run<T = Record<string, unknown>>(): Promise<D1Result<T>> {
        const start = performance.now();
        const rs = await this.client.execute({ sql: this.query, args: this.params });
        const end = performance.now();
        return resultSetToD1Result(rs, end - start);
    }

    async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
        const start = performance.now();
        const rs = await this.client.execute({ sql: this.query, args: this.params });
        const end = performance.now();
        return resultSetToD1Result(rs, end - start);
    }

    raw<T = unknown[]>(options: { columnNames: true }): Promise<[string[], ...T[]]>;
    raw<T = unknown[]>(options?: { columnNames?: false }): Promise<T[]>;
    async raw<T = unknown[]>(options?: { columnNames?: boolean }): Promise<T[] | [string[], ...T[]]> {
        const rs = await this.client.execute({ sql: this.query, args: this.params });
        const rows = rs.rows.map((row: any) => {
            return rs.columns.map((col) => row[col]);
        }) as T[];

        if (options && options.columnNames) {
            return [rs.columns, ...rows] as any;
        }
        return rows;
    }
}

function resultSetToD1Result<T>(rs: ResultSet, duration: number = 0): D1Result<T> {
    return {
        success: true,
        meta: {
            duration,
            size_after: 0,
            rows_read: 0,
            rows_written: rs.rowsAffected,
            last_row_id: Number(rs.lastInsertRowid ?? 0),
            changed_db: rs.rowsAffected > 0,
            changes: rs.rowsAffected,
        },
        results: rs.rows as unknown as T[],
    };
}

