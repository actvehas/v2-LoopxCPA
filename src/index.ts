import { openDb, ensureLocalUser } from "./db/index.ts";
import { startServer } from "./server/index.ts";

/** Entrypoint CLI: abre o banco local e sobe o servidor em localhost. */
const db = openDb();
ensureLocalUser(db);
const port = process.env.PORT ? Number(process.env.PORT) : 4445;
const server = startServer({ db, port });

console.log(`LoopX CPA rodando em http://localhost:${server.port}`);
