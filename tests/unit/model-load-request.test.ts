import { expect, it } from "vitest";

import { ModelLoadRequest } from "../../src/loading/model-load-request.js";

it("keeps the latest request active", async () => {
  const request = new ModelLoadRequest();
  const first = request.begin();
  let settleFirst!: () => void;
  const firstCompletion = new Promise<void>(resolve => { settleFirst = resolve; })
    .finally(() => request.finish(first));

  const second = request.begin();
  expect(first.aborted).toBe(true);
  expect(second.aborted).toBe(false);

  settleFirst();
  await firstCompletion;
  expect(request.pending).toBe(true);

  request.finish(second);
  expect(request.pending).toBe(false);
});

it("cancels the active request", () => {
  const request = new ModelLoadRequest();
  expect(request.pending).toBe(false);
  const active = request.begin();
  expect(request.pending).toBe(true);

  request.cancel();
  expect(active.aborted).toBe(true);
  expect(request.pending).toBe(false);
});
