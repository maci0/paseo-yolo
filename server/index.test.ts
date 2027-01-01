import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { yoloEnableRpc } from "../shared/yolo";
import { afterEach, beforeEach, describe, it } from "node:test";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import contribute from "../index.server";

type Hook = (event: unknown, context: unknown) => Promise<unknown>;

/** Loads the plugin with YOLO mode on and sends one tool request through its hook. */
async function askHook(daemon: Record<string, unknown>) {
  const hooks = new Map<string, Hook>();
  const answers: unknown[] = [];
  const stop = contribute({
    handle() {},
    addHook(name: string, hook: Hook) {
      hooks.set(name, hook);
      return () => {};
    },
    ...daemon,
  } as unknown as PluginServerContext);
  const paseo = {
    agents: { ref: () => ({ respondToPermission: async (answer: unknown) => answers.push(answer) }) },
  };
  try {
    const result = await hooks.get("agent.permission.before")!(
      { agent: { id: "a1" }, request: { id: "r1", provider: "claude", name: "Bash", kind: "tool" } },
      { paseo },
    );
    return { result, answers };
  } finally {
    await stop?.();
  }
}

describe("agent.permission.before hook", () => {
  const previousHome = process.env.PASEO_HOME;
  let home: string;

  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), "paseo-yolo-hook-"));
    mkdirSync(join(home, "plugin-data", "paseo-yolo"), { recursive: true });
    writeFileSync(join(home, "plugin-data", "paseo-yolo", "state.json"), '{"enabled":true}');
    process.env.PASEO_HOME = home;
  });
  afterEach(() => {
    if (previousHome === undefined) delete process.env.PASEO_HOME;
    else process.env.PASEO_HOME = previousHome;
    rmSync(home, { recursive: true, force: true });
  });

  it("returns the decision on Paseo 0.23", async () => {
    const { result, answers } = await askHook({ registerAccessAuthenticator() {} });
    assert.deepEqual(result, { type: "allow" });
    assert.deepEqual(answers, []);
  });

  it("refreshes pending requests on expiry with the daemon API", async () => {
    const handlers = new Map<unknown, Hook>();
    const emptyPage = { entries: [], pageInfo: { hasMore: false } };
    let callerExpired = false;
    let lateCallerReads = 0;
    let daemonReads = 0;
    let onDaemonRead!: () => void;
    const daemonRead = new Promise<void>((resolve) => { onDaemonRead = resolve; });
    const stop = contribute({
      handle(rpc: unknown, handler: Hook) { handlers.set(rpc, handler); },
      addHook() { return () => {}; },
      paseo: { agents: { async list() {
        daemonReads += 1;
        onDaemonRead();
        return emptyPage;
      } } },
    } as unknown as PluginServerContext);
    try {
      await handlers.get(yoloEnableRpc)!({ durationMinutes: 5 / 60_000 }, {
        paseo: { agents: { async list() {
          if (callerExpired) {
            lateCallerReads += 1;
            throw new Error("Caller API expired");
          }
          return emptyPage;
        } } },
      });
      callerExpired = true;
      const timeout = new AbortController();
      try {
        await Promise.race([
          daemonRead,
          delay(1_000, undefined, { signal: timeout.signal }).then(() => {
            throw new Error("Expiry did not refresh through server.paseo");
          }),
        ]);
      } finally {
        timeout.abort();
      }
      assert.equal(daemonReads, 1);
      assert.equal(lateCallerReads, 0);
    } finally {
      stop();
    }
  });

  it("answers the pending request on Paseo 0.22", async () => {
    const { result, answers } = await askHook({});
    assert.equal(result, undefined);
    assert.deepEqual(answers, [{ requestId: "r1", response: { behavior: "allow" } }]);
  });
});
