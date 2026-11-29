import assert from "node:assert/strict";
import { test } from "node:test";
import { finishLargeFile, sendLargeFile } from "../src/lib/file-upload-client";
import { FILE_UPLOAD_PART } from "../src/lib/file-upload-limits";

test("browser upload splits the file, retries the same part, and submits the accepted tags", async t => {
  const file = new File([new Uint8Array(FILE_UPLOAD_PART + 33)], "sequence.bin");
  const uploaded: { number: number; bytes: number }[] = [];
  const progress: number[] = [];
  const controller = new AbortController();
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, options?: RequestInit) => {
    const method = options?.method;
    if (method === "POST") {
      const body = JSON.parse(String(options?.body));
      assert.equal(body.size, file.size);
      return Response.json({ ticket: "fixture", partSize: FILE_UPLOAD_PART });
    }
    assert.equal(new Headers(options?.headers).get("authorization"), "Bearer fixture");
    if (method === "PUT") {
      const number = Number(new URL(String(input), "https://example.test").searchParams.get("part"));
      assert.ok(options?.body instanceof Blob);
      uploaded.push({ number, bytes: options.body.size });
      if (uploaded.length === 1) return Response.json({ error: "temporary" }, { status: 500 });
      return Response.json({ partNumber: number, etag: "tag-" + number });
    }
    assert.equal(method, "PATCH");
    assert.deepEqual(JSON.parse(String(options?.body)).parts, [
      { partNumber: 1, etag: "tag-1" }, { partNumber: 2, etag: "tag-2" },
    ]);
    return Response.json({ file: { id: 77 } });
  });
  const pending = await sendLargeFile(file, "fixture", "", controller.signal, value => progress.push(value));
  assert.deepEqual(uploaded, [
    { number: 1, bytes: FILE_UPLOAD_PART }, { number: 1, bytes: FILE_UPLOAD_PART }, { number: 2, bytes: 33 },
  ]);
  assert.deepEqual(progress, [FILE_UPLOAD_PART, file.size]);
  assert.equal((await finishLargeFile<{ id: number }>(pending)).file?.id, 77);
});

test("cancelling a part aborts the storage session without sending the completion request", async t => {
  const controller = new AbortController();
  const operations: (string | undefined)[] = [];
  t.mock.method(globalThis, "fetch", async (_input: RequestInfo | URL, options?: RequestInit) => {
    operations.push(options?.method);
    if (options?.method === "POST") return Response.json({ ticket: "fixture", partSize: FILE_UPLOAD_PART });
    if (options?.method === "PUT") {
      controller.abort();
      controller.signal.throwIfAborted();
    }
    assert.equal(options?.method, "DELETE");
    assert.equal(options?.signal?.aborted, false);
    return new Response(null, { status: 204 });
  });
  await assert.rejects(sendLargeFile(new File(["test"], "cancel.txt"), "fixture", "", controller.signal, () => {}), { name: "AbortError" });
  assert.deepEqual(operations, ["POST", "PUT", "DELETE"]);
});
