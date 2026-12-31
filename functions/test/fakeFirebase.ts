/**
 * Just enough of Firestore, Storage and Auth, in memory, for the code that
 * erases an account and keeps or lifts bans. `install` swaps it in for
 * `getFirestore`, `getStorage` and `getAuth`; every write is logged in order.
 */
import { mock } from "node:test";
import { FieldValue } from "firebase-admin/firestore";

type Data = Record<string, unknown>;

type Swappable = Record<string, (...args: never[]) => unknown>;
const firestoreModule = require("firebase-admin/firestore") as Swappable;
const storageModule = require("firebase-admin/storage") as Swappable;
const authModule = require("firebase-admin/auth") as Swappable;

function fieldOf(data: Data, path: string): unknown {
  return path.split(".").reduce<unknown>((at, part) => (at as Data | undefined)?.[part], data);
}

function resolved(current: unknown, value: unknown): unknown {
  if (!(value instanceof FieldValue)) return value;
  if (value.isEqual(FieldValue.delete())) return undefined;
  if (value.isEqual(FieldValue.serverTimestamp())) return "serverTimestamp";
  const operand = (value as unknown as { operand?: unknown }).operand;
  if (typeof operand === "number") return (typeof current === "number" ? current : 0) + operand;
  return value;
}

function withField(data: Data, path: string, value: unknown): Data {
  const [head, ...rest] = path.split(".");
  const next = { ...data };
  if (rest.length === 0) {
    const resolvedValue = resolved(data[head], value);
    if (resolvedValue === undefined) delete next[head];
    else next[head] = resolvedValue;
    return next;
  }
  next[head] = withField((data[head] as Data | undefined) ?? {}, rest.join("."), value);
  return next;
}

export class FakeSnapshot {
  constructor(readonly ref: FakeDoc, private readonly stored: Data | undefined, readonly updateTime: number) {}
  get id(): string {
    return this.ref.id;
  }
  get exists(): boolean {
    return this.stored !== undefined;
  }
  data(): Data | undefined {
    return this.stored === undefined ? undefined : { ...this.stored };
  }
  get(field: string): unknown {
    return this.stored === undefined ? undefined : fieldOf(this.stored, field);
  }
}

export class FakeDoc {
  constructor(private readonly db: FakeDb, readonly path: string) {}
  get id(): string {
    return this.path.slice(this.path.lastIndexOf("/") + 1);
  }
  get parent(): FakeQuery {
    return new FakeQuery(this.db, this.path.slice(0, this.path.lastIndexOf("/")));
  }
  collection(name: string): FakeQuery {
    return new FakeQuery(this.db, `${this.path}/${name}`);
  }
  async get(): Promise<FakeSnapshot> {
    this.db.reads += 1;
    return this.db.snapshot(this);
  }
  /** With `merge`, each top-level field sent replaces only that field, as Firestore merges a map it is sent whole. */
  async set(data: Data, options?: { merge?: boolean }): Promise<void> {
    const start = options?.merge ? { ...(this.db.docs.get(this.path) ?? {}) } : {};
    this.db.write("set", this.path, Object.entries(data).reduce<Data>((at, [key, value]) => withField(at, key, value), start));
  }
  async update(data: Data): Promise<void> {
    const current = this.db.docs.get(this.path);
    if (current === undefined) throw new Error(`No document to update: ${this.path}`);
    this.db.write("update", this.path, Object.entries(data).reduce<Data>((at, [key, value]) => withField(at, key, value), current));
  }
  async delete(_precondition?: unknown): Promise<void> {
    this.db.write("delete", this.path, undefined);
  }
  /** Firestore's `create`: refused with ALREADY_EXISTS (code 6) when the document is there. */
  async create(data: Data): Promise<void> {
    if (this.db.docs.has(this.path)) throw Object.assign(new Error(`6 ALREADY_EXISTS: ${this.path}`), { code: 6 });
    this.db.write("create", this.path, Object.entries(data).reduce<Data>((at, [key, value]) => withField(at, key, value), {}));
  }
}

type Filter = { field: string; op: string; value: unknown };

export class FakeQuery {
  constructor(
    private readonly db: FakeDb,
    private readonly path: string,
    private readonly filters: Filter[] = [],
    private readonly max: number = Infinity,
    private readonly order: Order[] = [],
    private readonly after: unknown[] | null = null,
  ) {}
  doc(id?: string): FakeDoc {
    return new FakeDoc(this.db, `${this.path}/${id ?? `auto${++this.db.autoIds}`}`);
  }
  /** The document a subcollection is under; null for a top-level collection. */
  get parent(): FakeDoc | null {
    const at = this.path.lastIndexOf("/");
    return at < 0 ? null : new FakeDoc(this.db, this.path.slice(0, at));
  }
  async add(data: Data): Promise<FakeDoc> {
    const ref = this.doc();
    await ref.set(data);
    return ref;
  }
  where(field: string, op: string, value: unknown): FakeQuery {
    return new FakeQuery(this.db, this.path, [...this.filters, { field, op, value }], this.max, this.order, this.after);
  }
  limit(max: number): FakeQuery {
    return new FakeQuery(this.db, this.path, this.filters, max, this.order, this.after);
  }
  /**
   * Ordered by numbers, anything with `toMillis` (a Timestamp to its nanosecond), strings, or the document id
   * (`FieldPath.documentId()`); ties by path as before. As Firestore, a document without an ordered field is
   * left out once there are two or more fields to order by.
   */
  orderBy(field: string | { toString(): string }, direction: "asc" | "desc" = "asc"): FakeQuery {
    return new FakeQuery(this.db, this.path, this.filters, this.max, [...this.order, { field: String(field), direction }], this.after);
  }
  /** Carries on after these values of the ordered fields, in their order; or after a document, by those fields and then its id. */
  startAfter(...values: unknown[]): FakeQuery {
    const [from] = values;
    if (from instanceof FakeSnapshot) {
      const order: Order[] = [...this.order, { field: DOCUMENT_ID, direction: this.order[this.order.length - 1]?.direction ?? "asc" }];
      return new FakeQuery(this.db, this.path, this.filters, this.max, order, valuesOf(order, from));
    }
    return new FakeQuery(this.db, this.path, this.filters, this.max, this.order, values);
  }
  select(): FakeQuery {
    return this;
  }
  /** An aggregation, read alone or in a transaction. */
  count() {
    return { get: async () => { const size = (await this.get()).size; return { data: () => ({ count: size }) }; } };
  }
  /** Every document directly here, also one that only has documents under it, as Firestore lists them. */
  async listDocuments(): Promise<FakeDoc[]> {
    const ids = new Set<string>();
    for (const path of this.db.docs.keys()) {
      if (path.startsWith(`${this.path}/`)) ids.add(path.slice(this.path.length + 1).split("/")[0]);
    }
    return [...ids].sort().map((id) => new FakeDoc(this.db, `${this.path}/${id}`));
  }
  async get() {
    const docs = [...this.db.docs.keys()]
      .filter((path) => path.startsWith(`${this.path}/`) && !path.slice(this.path.length + 1).includes("/"))
      .sort()
      .map((path) => this.db.snapshot(new FakeDoc(this.db, path)))
      .filter((doc) => this.filters.every((filter) => matches(doc.get(filter.field), filter)))
      .filter((doc) => this.order.length < 2 || this.order.every((order) => order.field === DOCUMENT_ID || doc.get(order.field) !== undefined))
      .sort((a, b) => compareBy(this.order, valuesOf(this.order, a), valuesOf(this.order, b)))
      .filter((doc) => this.after === null || compareBy(this.order, valuesOf(this.order, doc), this.after) > 0)
      .slice(0, this.max);
    this.db.reads += docs.length;
    return { docs, empty: docs.length === 0, size: docs.length };
  }
}

type Order = { field: string; direction: "asc" | "desc" };
const DOCUMENT_ID = "__name__";

function valuesOf(order: Order[], doc: FakeSnapshot): unknown[] {
  return order.map(({ field }) => (field === DOCUMENT_ID ? doc.id : doc.get(field)));
}

function compareBy(order: Order[], left: unknown[], right: unknown[]): number {
  for (let at = 0; at < order.length; at += 1) {
    const sign = order[at].direction === "desc" ? -1 : 1;
    const [a, b] = [left[at], right[at]];
    if (typeof a === "string" && typeof b === "string") {
      if (a !== b) return sign * (a < b ? -1 : 1);
      continue;
    }
    const difference = (exactOf(a) ?? -Infinity) - (exactOf(b) ?? -Infinity);
    if (difference !== 0 && !Number.isNaN(difference)) return sign * difference;
  }
  return 0;
}

/** A Timestamp to its nanosecond (as milliseconds with a fraction), a number as it is. */
function exactOf(value: unknown): number | undefined {
  const stamp = value as { seconds?: unknown; nanoseconds?: unknown } | undefined;
  if (stamp !== null && typeof stamp === "object" && typeof stamp.seconds === "number" && typeof stamp.nanoseconds === "number") {
    return stamp.seconds * 1000 + stamp.nanoseconds / 1e6;
  }
  return millisOf(value);
}

function millisOf(value: unknown): number | undefined {
  return typeof value === "number" ? value : (value as { toMillis?: () => number } | undefined)?.toMillis?.();
}

function matches(actual: unknown, filter: Filter): boolean {
  if (filter.op === "==") return actual === filter.value;
  if (filter.op === ">") return typeof actual === "number" && actual > (filter.value as number);
  if (filter.op === "<=") return typeof actual === "number" && actual <= (filter.value as number);
  if (filter.op === "<") {
    const millis = (value: unknown) => (typeof value === "number" ? value : (value as { toMillis?: () => number } | undefined)?.toMillis?.());
    const left = millis(actual);
    const right = millis(filter.value);
    return left !== undefined && right !== undefined && left < right;
  }
  if (filter.op === "array-contains") return Array.isArray(actual) && actual.includes(filter.value);
  if (filter.op === "in") return (filter.value as unknown[]).includes(actual);
  throw new Error(`The fake does not know ${filter.op}`);
}

class FakeBatch {
  private readonly writes: (() => Promise<void>)[] = [];
  set(ref: FakeDoc, data: Data, options?: { merge?: boolean }) {
    this.writes.push(() => ref.set(data, options));
    return this;
  }
  update(ref: FakeDoc, data: Data) {
    this.writes.push(() => ref.update(data));
    return this;
  }
  delete(ref: FakeDoc) {
    this.writes.push(() => ref.delete());
    return this;
  }
  async commit(): Promise<void> {
    for (const write of this.writes) await write();
  }
}

export class FakeDb {
  readonly docs = new Map<string, Data>();
  readonly log: string[] = [];
  /** Documents read, as Firestore bills them: each one a query, `get` or `getAll` returned. */
  reads = 0;
  autoIds = 0;
  private clock = 0;
  private readonly times = new Map<string, number>();

  collection(path: string): FakeQuery {
    return new FakeQuery(this, path);
  }
  doc(path: string): FakeDoc {
    return new FakeDoc(this, path);
  }
  /** Every document directly in a collection of that name, wherever it is. */
  collectionGroup(name: string) {
    return {
      get: async () => {
        const docs = [...this.docs.keys()]
          .filter((path) => path.split("/").slice(-2, -1)[0] === name)
          .sort()
          .map((path) => this.snapshot(new FakeDoc(this, path)));
        return { docs, empty: docs.length === 0, size: docs.length };
      },
    };
  }
  batch(): FakeBatch {
    return new FakeBatch();
  }
  /** The document and everything under it. */
  async recursiveDelete(ref: FakeDoc): Promise<void> {
    for (const path of [...this.docs.keys()]) {
      if (path === ref.path || path.startsWith(`${ref.path}/`)) this.write("delete", path, undefined);
    }
  }
  async getAll(...refs: FakeDoc[]): Promise<FakeSnapshot[]> {
    this.reads += refs.length;
    return refs.map((ref) => this.snapshot(ref));
  }
  /** Transactions run one at a time, as Firestore's retries make them look to each other. */
  private transactions: Promise<unknown> = Promise.resolve();
  async runTransaction<T>(work: (transaction: FakeBatch & { get: (ref: FakeDoc) => Promise<FakeSnapshot> }) => Promise<T>): Promise<T> {
    const run = this.transactions.then(async () => {
      const batch = new FakeBatch() as FakeBatch & { get: (ref: FakeDoc) => Promise<FakeSnapshot> };
      batch.get = ((ref: { get: () => Promise<unknown> }) => ref.get()) as typeof batch.get;
      const result = await work(batch);
      await batch.commit();
      return result;
    });
    this.transactions = run.catch(() => undefined);
    return run;
  }
  snapshot(ref: FakeDoc): FakeSnapshot {
    return new FakeSnapshot(ref, this.docs.get(ref.path), this.times.get(ref.path) ?? 0);
  }
  write(kind: string, path: string, data: Data | undefined): void {
    this.log.push(`${kind} ${path}`);
    this.times.set(path, ++this.clock);
    if (data === undefined) this.docs.delete(path);
    else this.docs.set(path, data);
  }
  /** Seeds a document without logging it. */
  seed(path: string, data: Data): void {
    this.docs.set(path, data);
  }
  get(path: string): Data | undefined {
    return this.docs.get(path);
  }
}

export interface FakeUser {
  uid: string;
  email?: string;
  emailVerified?: boolean;
  providerData: { providerId: string; uid: string }[];
  photoURL?: string | null;
}

export interface Fakes {
  db: FakeDb;
  users: Map<string, FakeUser>;
  /** Every write, file removal and Auth deletion, in order. */
  log: string[];
  /** The names of the files a bucket listing finds; none unless a test adds them. */
  files: string[];
  restore: () => void;
}

export function install(): Fakes {
  const db = new FakeDb();
  const users = new Map<string, FakeUser>();
  const log = db.log;
  const files: string[] = [];
  const bucket = {
    name: "fake-bucket",
    async deleteFiles({ prefix }: { prefix: string }) {
      log.push(`deleteFiles ${prefix}`);
    },
    /** Files a test put in [files]; each one's removal is logged. */
    async getFiles({ prefix }: { prefix: string }) {
      return [files.filter((name) => name.startsWith(prefix)).map((name) => ({ name, async delete() { log.push(`deleteFile ${name}`); } }))];
    },
    file: (name: string) => ({
      async delete() {
        log.push(`deleteFile ${name}`);
        const at = files.indexOf(name);
        if (at >= 0) files.splice(at, 1);
      },
      async exists() {
        return [files.includes(name)];
      },
    }),
  };
  const auth = {
    async getUser(uid: string) {
      const user = users.get(uid);
      if (!user) throw Object.assign(new Error("no user"), { code: "auth/user-not-found" });
      return user;
    },
    async getUserByEmail(email: string) {
      const user = [...users.values()].find((one) => one.email === email);
      if (!user) throw Object.assign(new Error("no user"), { code: "auth/user-not-found" });
      return user;
    },
    async updateUser(uid: string, properties: Record<string, unknown>) {
      const user = users.get(uid);
      if (!user) throw Object.assign(new Error("no user"), { code: "auth/user-not-found" });
      Object.assign(user, properties);
      log.push(`updateUser ${uid}`);
      return user;
    },
    async deleteUser(uid: string) {
      if (!users.delete(uid)) throw Object.assign(new Error("no user"), { code: "auth/user-not-found" });
      log.push(`deleteUser ${uid}`);
    },
  };
  const mocks = [
    mock.method(firestoreModule, "getFirestore", () => db),
    mock.method(storageModule, "getStorage", () => ({ bucket: () => bucket })),
    mock.method(authModule, "getAuth", () => auth),
  ];
  return { db, users, log, files, restore: () => mocks.forEach((one) => one.mock.restore()) };
}
