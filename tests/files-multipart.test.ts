import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { neonConfig } from "@neondatabase/serverless";
import { Miniflare } from "miniflare";
import { DELETE, PATCH, POST, PUT } from "../src/app/api/files/multipart/route";
import { POST as legacyUpload } from "../src/app/api/files/route";
import { GET as download } from "../src/app/api/files/download/route";
import { FILE_UPLOAD_LIMIT, FILE_UPLOAD_PART, fileUploadPartSize } from "../src/lib/file-upload-limits";
import type { UploadedPart } from "../src/lib/storage";
import { NextRequest } from "next/server";

test("multipart upload validates requests and streams the completed file from R2", { timeout: 120_000 }, async t => {
  const variables = ["DATABASE_URL", "UPLOAD_PASSWORD", "ADMIN_SESSION_SECRET"] as const;
  const previous = variables.map(key => process.env[key]);
  const previousFetch = neonConfig.fetchFunction;
  const contextKey = Symbol.for("__cloudflare-context__");
  const globals = globalThis as unknown as Record<symbol, unknown>;
  const previousContext = globals[contextKey];
  const miniflare = new Miniflare({
    workers: [{
      config: {
        name: "multipart-test",
        compatibilityDate: "2026-10-24",
        env: { UPLOADS: { type: "r2", name: "multipart-test-files" } },
        manifest: {
          mainModule: "worker.mjs",
          modulesRoot: process.cwd(),
          modules: { "worker.mjs": { type: "esm", contents: "export default { fetch() { return new Response('test'); } }" } },
        },
      },
    }],
  });
  t.after(async () => {
    variables.forEach((key, index) => {
      if (previous[index] === undefined) delete process.env[key];
      else process.env[key] = previous[index];
    });
    neonConfig.fetchFunction = previousFetch;
    if (previousContext === undefined) delete globals[contextKey];
    else globals[contextKey] = previousContext;
    await miniflare.dispose();
  });

  process.env.DATABASE_URL = "postgresql://fixture:fixture@example.neon.tech/neondb?sslmode=require";
  process.env.UPLOAD_PASSWORD = "test-file-upload-password";
  process.env.ADMIN_SESSION_SECRET = "test-only-multipart-signing-secret-32-chars";
  const bucket = await miniflare.getR2Bucket("UPLOADS");
  globals[contextKey] = { env: {
    UPLOADS: bucket,
    ADMIN_LOGIN_LIMITER: { async limit() { return { success: true }; } },
  } };

  const records = new Map<number, unknown[]>();
  let reserved = 0;
  let failedInsert = false;
  const columns = ["id", "name", "original_name", "mime_type", "size", "description", "created_at"];
  neonConfig.fetchFunction = async (_url: string, init: RequestInit) => {
    const { query, params } = JSON.parse(String(init.body)) as { query: string; params: unknown[] };
    if (query.startsWith("select nextval")) {
      return Response.json({ fields: [{ name: "id", dataTypeID: 23 }], rows: [[++reserved]], rowCount: 1 });
    }
    let id = Number(params[0]);
    let row: unknown[] | undefined;
    if (query.startsWith("insert")) {
      if (query.includes('on conflict ("id") do nothing')) {
        if (!failedInsert) {
          failedInsert = true;
          throw new Error("Simulate a database outage after the object was assembled.");
        }
        if (!records.has(id)) {
          row = [...params, "2026-11-29 10:00:00"];
          records.set(id, row);
        }
      } else {
        id = ++reserved;
        row = [id, ...params, "2026-11-29 10:00:00"];
        records.set(id, row);
      }
    } else {
      row = records.get(id);
    }
    return Response.json({
      fields: columns.map(name => ({ name, dataTypeID: name === "size" || name === "id" ? 23 : 25 })),
      rows: row ? [row] : [],
      rowCount: row ? 1 : 0,
    });
  };

  const endpoint = "https://example.com/api/files/multipart";
  const size = process.env.TEST_FULL_FILE_UPLOAD === "1" ? FILE_UPLOAD_LIMIT : FILE_UPLOAD_PART + 17;
  const start = (length: number, password = process.env.UPLOAD_PASSWORD, origin = "https://example.com") =>
    POST(new Request(endpoint, {
      method: "POST", headers: { origin, "Content-Type": "application/json" },
      body: JSON.stringify({ password, size: length, name: "Naloži – test.bin", type: "application/octet-stream", description: "local test" }),
    }));
  assert.equal((await start(size, "wrong password")).status, 401);
  assert.equal((await start(size, undefined, "https://another.example")).status, 403);
  assert.equal((await start(FILE_UPLOAD_LIMIT + 1)).status, 413);
  assert.equal(reserved, 0);
  const started = await start(size);
  assert.equal(started.status, 200);
  const { ticket, partSize } = await started.json();
  assert.equal(partSize, FILE_UPLOAD_PART);
  const headers = { Authorization: "Bearer " + ticket };
  const put = (part: number, body: Uint8Array<ArrayBuffer>, auth = headers) =>
    PUT(new Request(endpoint + "?part=" + part, { method: "PUT", headers: auth, body }));
  assert.equal((await put(1, new Uint8Array(0), { Authorization: "Bearer " + ticket + "z" })).status, 403);
  assert.equal((await put(0, new Uint8Array(0))).status, 400);
  assert.equal((await put(1, new Uint8Array(7))).status, 400);
  assert.equal(records.size, 0);

  const parts: UploadedPart[] = [];
  const chunk = new Uint8Array(FILE_UPLOAD_PART);
  const expectedHash = createHash("sha256");
  for (let part = 1; part <= Math.ceil(size / partSize); part++) {
    const bytes = chunk.subarray(0, fileUploadPartSize(size, part)).fill(part);
    expectedHash.update(bytes);
    const response = await put(part, bytes);
    assert.equal(response.status, 200, "part " + part);
    parts.push(await response.json() as UploadedPart);
  }
  function finish(list: UploadedPart[]) {
    return PATCH(new Request(endpoint, {
      method: "PATCH", headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ parts: list }),
    }));
  }
  assert.equal((await finish(parts.slice(0, -1))).status, 400);
  const firstFinish = await finish(parts);
  assert.equal(firstFinish.status, 500, JSON.stringify({
    parts: parts.map(part => ({ number: part.partNumber, etagLength: part.etag?.length })),
    response: await firstFinish.text(),
  }));
  assert.equal(records.size, 0);
  const [response, retry] = await Promise.all([finish(parts), finish(parts)]);
  assert.equal(response.status, 200);
  assert.equal(retry.status, 200);
  assert.deepEqual(await response.json(), await retry.json());
  assert.equal(records.size, 1);

  const fetched = await download(new NextRequest("https://example.com/api/files/download?id=1"));
  assert.equal(fetched.status, 200);
  assert.equal(fetched.headers.get("content-length"), String(size));
  assert.match(fetched.headers.get("content-disposition")!, /^attachment;/);
  const hash = createHash("sha256");
  const reader = fetched.body!.getReader();
  let received = 0;
  for (;;) {
    const part = await reader.read();
    if (part.done) break;
    received += part.value.byteLength;
    hash.update(part.value);
  }
  assert.equal(received, size);
  assert.equal(hash.digest("hex"), expectedHash.digest("hex"));

  const pending = await (await start(20)).json();
  assert.equal((await DELETE(new Request(endpoint, {
    method: "DELETE", headers: { Authorization: "Bearer " + pending.ticket },
  }))).status, 204);
  assert.equal(records.size, 1);

  const form = new FormData();
  form.append("password", process.env.UPLOAD_PASSWORD!);
  form.append("file", new File(["legacy bytes"], "legacy.txt", { type: "text/plain" }));
  const oldUpload = await legacyUpload(new NextRequest("https://example.com/api/files", { method: "POST", body: form }));
  assert.equal(oldUpload.status, 200);
  const legacyFile = (await oldUpload.json()).file;
  const oldDownload = await download(new NextRequest("https://example.com/api/files/download?id=" + legacyFile.id));
  assert.equal(oldDownload.status, 200);
  assert.equal(await oldDownload.text(), "legacy bytes");
  assert.equal(records.size, 2);
});
