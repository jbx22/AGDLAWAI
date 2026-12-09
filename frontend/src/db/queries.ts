import { and, asc, count, desc, eq, getTableColumns, getTableName, inArray, isNotNull, isTable, sql, type SQL } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { db } from "./index";
import * as schema from "./schema";

// Preserve the row shape used by the existing document and chat services.
type Row = Record<string, any>;
type Result = { data: any[] | null; error: Error | null; count: number | null };
type Mutation = { kind: "insert"; rows: Row[] } | { kind: "update"; row: Row } | { kind: "delete" };
const tables = new Map(Object.values(schema).filter(isTable).map(table => [getTableName(table as PgTable), table as PgTable]));

class Query {
  private columns: Record<string, PgColumn>;
  private filters: SQL[] = [];
  private projection?: Record<string, PgColumn>;
  private sorting: SQL[] = [];
  private rowLimit?: number;
  private mutation?: Mutation;
  private countOnly = false;
  private returnRows = false;

  constructor(private table: PgTable) {
    this.columns = getTableColumns(table);
  }

  private column(key: string): PgColumn {
    if (!Object.hasOwn(this.columns, key)) throw new Error("Unknown database column");
    return this.columns[key];
  }

  select(fields = "*", options?: { count?: "exact"; head?: boolean }) {
    this.countOnly = options?.count === "exact" && options.head === true;
    this.returnRows = true;
    if (fields !== "*") {
      this.projection = Object.fromEntries(fields.split(",").map(field => {
        const key = field.trim();
        return [key, this.column(key)];
      }));
    }
    return this;
  }

  eq(key: string, value: unknown) {
    this.filters.push(eq(this.column(key), value));
    return this;
  }

  in(key: string, values: unknown[]) {
    this.filters.push(inArray(this.column(key), values));
    return this;
  }

  not(key: string, operator: "is", value: null) {
    if (operator !== "is" || value !== null) throw new Error("Unsupported database filter");
    this.filters.push(isNotNull(this.column(key)));
    return this;
  }

  order(key: string, options: { ascending: boolean; nullsFirst?: boolean }) {
    const column = this.column(key);
    const direction = options.ascending ? asc(column) : desc(column);
    const nulls = options.nullsFirst === undefined ? sql.empty() :
      options.nullsFirst ? sql` nulls first` : sql` nulls last`;
    this.sorting.push(sql`${direction}${nulls}`);
    return this;
  }

  limit(rows: number) {
    this.rowLimit = rows;
    return this;
  }

  insert(input: Row | Row[]) {
    this.mutation = { kind: "insert", rows: Array.isArray(input) ? input : [input] };
    return this;
  }

  update(row: Row) {
    this.mutation = { kind: "update", row };
    return this;
  }

  delete() {
    this.mutation = { kind: "delete" };
    return this;
  }

  private values(row: Row) {
    return Object.fromEntries(Object.entries(row).map(([key, value]) => [
      key, this.column(key).dataType === "date" && typeof value === "string" ? new Date(value) : value,
    ]));
  }

  private async execute(): Promise<Result> {
    try {
      const predicate = and(...this.filters);
      if (this.countOnly) {
        const [result] = await db.select({ rows: count() }).from(this.table).where(predicate);
        return { data: null, error: null, count: result.rows };
      }

      const returning = this.projection ?? this.columns;
      let rows: Row[] = [];
      if (this.mutation?.kind === "insert") {
        if (this.mutation.rows.length) {
          const query = db.insert(this.table).values(this.mutation.rows.map(row => this.values(row)));
          if (this.returnRows) rows = await query.returning(returning);
          else await query;
        }
      } else if (this.mutation?.kind === "update") {
        if (!predicate) throw new Error("An update requires a database filter");
        const query = db.update(this.table).set(this.values(this.mutation.row)).where(predicate);
        if (this.returnRows) rows = await query.returning(returning);
        else await query;
      } else if (this.mutation?.kind === "delete") {
        if (!predicate) throw new Error("A delete requires a database filter");
        const query = db.delete(this.table).where(predicate);
        if (this.returnRows) rows = await query.returning(returning);
        else await query;
      } else {
        const query = db.select(returning).from(this.table).where(predicate).$dynamic();
        if (this.sorting.length) query.orderBy(...this.sorting);
        if (this.rowLimit !== undefined) query.limit(this.rowLimit);
        rows = await query;
      }

      const data = rows.map(row => Object.fromEntries(Object.entries(row).map(([key, value]) => [
        key, value instanceof Date ? value.toISOString() : value,
      ])));
      return { data, error: null, count: null };
    } catch (error) {
      return { data: null, error: error instanceof Error ? error : new Error("Database operation failed"), count: null };
    }
  }

  async maybeSingle(): Promise<{ data: any; error: Error | null }> {
    this.rowLimit ??= 2;
    const result = await this.execute();
    if (result.error) return { data: null, error: result.error };
    if ((result.data?.length ?? 0) > 1) return { data: null, error: new Error("Expected one database row") };
    return { data: result.data?.[0] ?? null, error: null };
  }

  async single() {
    const result = await this.maybeSingle();
    return result.error || result.data ? result : { data: null, error: new Error("Database row missing") };
  }

  then<T>(resolve: (result: Result) => T, reject?: (error: unknown) => T) {
    return this.execute().then(resolve, reject);
  }
}

export const serverQueries = {
  from(name: string) {
    const table = tables.get(name);
    if (!table) throw new Error("Unknown database table");
    return new Query(table);
  },
};
