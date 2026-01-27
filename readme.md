# Turso Worker Binding

Use [Turso](https://turso.tech) (libSQL) inside Cloudflare Workers with an API that is fully compatible (as much as possible) with [Cloudflare D1](https://developers.cloudflare.com/d1/).

This package allows you to use the standard `D1Database` types and methods (`prepare`, `bind`, `first`, `run`, `all`, `exec`, `batch`) backed by a Turso database. This makes it incredibly easy to switch between D1 and Turso, or to migrate existing D1 applications to Turso without rewriting your query logic.

## Installation

```bash
npm install turso-worker-binding @libsql/client
```

## Usage

Instead of using the `env.D1` binding provided by Cloudflare, you initialize the Turso binding using your connection details. The returned object implements the `D1Database` interface.

```typescript
import { createTursoBinding } from "turso-worker-binding";

export default {
  async fetch(request, env, ctx): Promise<Response> {
    // initialize the binding
    const db = createTursoBinding({
      url: env.TURSO_DATABASE_URL,
      authToken: env.TURSO_DATABASE_AUTH_TOKEN,
    });

    // Use it exactly like D1
    await db.exec("CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, name TEXT)");
    
    await db.prepare("INSERT INTO users (name) VALUES (?)")
      .bind("Alice")
      .run();

    const result = await db.prepare("SELECT * FROM users").all();

    return Response.json(result.results);
  },
} satisfies ExportedHandler<Env>;
```

## Type Compatibility

This library exports standard D1 types so you don't need to manually import them from `@cloudflare/workers-types` or rely on global ambient types if you prefer not to.

```typescript
import { D1Database, D1Result } from "turso-worker-binding";
```

## Configuration

You need to add your Turso credentials to your secrets (or `.dev.vars` for local development):

```bash
# .dev.vars
TURSO_DATABASE_URL="libsql://your-db-name-org.turso.io"
TURSO_DATABASE_AUTH_TOKEN="your-auth-token"
```

## License

MIT
