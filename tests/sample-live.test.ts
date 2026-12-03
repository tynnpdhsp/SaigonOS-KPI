// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { test } from "node:test";
import { CORE_RETRIED, eachInParallel, Failure, withRetry } from "../scripts/sample/live.ts";

function replies(...steps: (number | Error)[]): { send: (attempt: number) => Promise<Response>; sent: () => number } {
  let count = 0;
  return {
    send: async () => {
      const step = steps[Math.min(count++, steps.length - 1)]!;
      if (step instanceof Error) {
        throw step;
      }
      return new Response(null, { status: step });
    },
    sent: () => count,
  };
}

test("calls of the sample command are retried after 502, 504 and lost connections from the api gateway", async () => {
  const calls = replies(502, 504, new TypeError("fetch failed"), 503, 429, 200);
  const reply = await withRetry(calls.send, async () => undefined, 0);
  assert.deepEqual([reply.status, calls.sent()], [200, 6]);
});

test("a 401 renews the token before the call is sent again", async () => {
  let renewed = 0;
  const calls = replies(401, 201);
  const reply = await withRetry(calls.send, async () => renewed++, 0);
  assert.deepEqual([reply.status, renewed, calls.sent()], [201, 1, 2]);
});

test("other errors are returned or thrown at once, and retries stop after twenty attempts", async () => {
  const server = replies(500);
  assert.equal((await withRetry(server.send, async () => undefined, 0)).status, 500);
  assert.equal(server.sent(), 1);
  const stopped = replies(new Failure("Tài khoản không đăng nhập được"));
  await assert.rejects(withRetry(stopped.send, async () => undefined, 0), Failure);
  assert.equal(stopped.sent(), 1);
  const down = replies(502);
  assert.equal((await withRetry(down.send, async () => undefined, 0)).status, 502);
  assert.equal(down.sent(), 21);
});

test("file calls to the core are also retried after a 500, which the core returns when it cannot open a database connection in time", async () => {
  const calls = replies(500, 500, 201);
  const reply = await withRetry(calls.send, async () => undefined, 0, CORE_RETRIED);
  assert.deepEqual([reply.status, calls.sent()], [201, 3]);
});

test("parallel work runs at most four items at a time and reports each finished item", async () => {
  let running = 0;
  let peak = 0;
  const finished: number[] = [];
  const reported: [number, number][] = [];
  const items = Array.from({ length: 10 }, (_, index) => index + 1);
  await eachInParallel(
    items,
    async (item) => {
      running += 1;
      peak = Math.max(peak, running);
      await new Promise((resolve) => setTimeout(resolve, 5));
      finished.push(item);
      running -= 1;
    },
    (done, total) => reported.push([done, total]),
  );
  assert.equal(peak, 4);
  assert.deepEqual([...finished].sort((a, b) => a - b), items);
  assert.deepEqual(
    reported,
    items.map((done) => [done, 10]),
  );
});
