import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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

  it("answers the pending request on Paseo 0.22", async () => {
    const { result, answers } = await askHook({});
    assert.equal(result, undefined);
    assert.deepEqual(answers, [{ requestId: "r1", response: { behavior: "allow" } }]);
  });
});
