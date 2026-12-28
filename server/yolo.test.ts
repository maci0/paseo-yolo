import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import type { PluginHandlerContext } from "@getpaseo/plugin/server";
import { formatEnableToast, formatPendingDetail, type YoloState } from "../shared/yolo";
import {
  autoApproveAnswer,
  createFileYoloStore,
  createYoloController,
  type PermissionRequestLike,
  type PermissionResponseLike,
  type YoloStore,
} from "./yolo";

type ServerPaseoApi = PluginHandlerContext["paseo"];

function makeRequest(
  overrides: Partial<PermissionRequestLike> & { id: string; kind: PermissionRequestLike["kind"] },
): PermissionRequestLike {
  return {
    provider: "claude",
    name: overrides.kind === "question" ? "AskUserQuestion" : "Bash",
    ...overrides,
  };
}

function createMemoryStore(initial = false): YoloStore & { value: boolean } {
  const state = {
    value: initial,
    read() {
      return state.value;
    },
    write(next: boolean) {
      state.value = next;
    },
  };
  return state;
}

interface FakeAgentRecord {
  id: string;
  pendingPermissions: PermissionRequestLike[];
}

function createFakePaseo(options: {
  pages: FakeAgentRecord[][];
  rejectIncludeBackground?: boolean;
  respondImpl?: (agentId: string, requestId: string, response: PermissionResponseLike) => Promise<void>;
}) {
  const responses: Array<{ agentId: string; requestId: string; response: PermissionResponseLike }> = [];

  const paseo = {
    agents: {
      async list(opts?: { includeBackground?: boolean; page?: { cursor?: string } }) {
        if (options.rejectIncludeBackground && opts?.includeBackground) {
          throw new Error("Update the host to use includeBackground");
        }
        const pageIndex = opts?.page?.cursor ? Number(opts.page.cursor) : 0;
        const page = options.pages[pageIndex] ?? [];
        const hasMore = pageIndex + 1 < options.pages.length;
        return {
          requestId: `req-${pageIndex}`,
          entries: page.map((agent) => ({ agent, project: null })),
          pageInfo: {
            nextCursor: hasMore ? String(pageIndex + 1) : null,
            prevCursor: null,
            hasMore,
          },
        };
      },
      ref(agentId: string) {
        return {
          async respondToPermission({
            requestId,
            response,
          }: {
            requestId: string;
            response: PermissionResponseLike;
          }) {
            if (options.respondImpl) {
              await options.respondImpl(agentId, requestId, response);
            }
            responses.push({ agentId, requestId, response });
            for (const page of options.pages) {
              const agent = page.find((item) => item.id === agentId);
              if (agent) {
                agent.pendingPermissions = agent.pendingPermissions.filter((req) => req.id !== requestId);
              }
            }
          },
        };
      },
    },
  } as unknown as ServerPaseoApi;

  return { paseo, responses };
}

describe("autoApproveAnswer", () => {
  it("approves permissions and skips questions and deny-only requests", () => {
    assert.deepEqual(
      autoApproveAnswer(makeRequest({ id: "p1", kind: "tool" })),
      { behavior: "allow" },
    );

    assert.deepEqual(
      autoApproveAnswer(
        makeRequest({
          id: "p2",
          kind: "tool",
          actions: [
            { id: "deny", label: "Deny", behavior: "deny", variant: "danger" },
            { id: "allow_always", label: "Allow always", behavior: "allow", variant: "secondary" },
            { id: "allow_once", label: "Allow once", behavior: "allow", variant: "primary" },
          ],
        }),
      ),
      { behavior: "allow", selectedActionId: "allow_once" },
    );

    assert.deepEqual(
      autoApproveAnswer(
        makeRequest({
          id: "p3",
          kind: "plan",
          actions: [
            { id: "dismiss", label: "Dismiss", behavior: "deny", variant: "danger" },
            { id: "implement", label: "Implement", behavior: "allow", variant: "primary" },
          ],
        }),
      ),
      { behavior: "allow", selectedActionId: "implement" },
    );

    assert.deepEqual(
      autoApproveAnswer(
        makeRequest({
          id: "p4",
          kind: "other",
          actions: [
            { id: "deny", label: "Deny", behavior: "deny" },
            { id: "ok", label: "Allow", behavior: "allow" },
          ],
        }),
      ),
      { behavior: "allow", selectedActionId: "ok" },
    );

    assert.equal(
      autoApproveAnswer(
        makeRequest({
          id: "p5",
          kind: "other",
          actions: [{ id: "reject", label: "Reject", behavior: "deny" }],
        }),
      ),
      null,
    );

    assert.equal(
      autoApproveAnswer(
        makeRequest({
          id: "q1",
          kind: "question",
          actions: [{ id: "allow", label: "Allow", behavior: "allow", variant: "primary" }],
        }),
      ),
      null,
    );
  });
});

describe("createYoloController", () => {
  it("enables across paginated agents, approves only non-questions, deduplicates, and disables cleanly", async () => {
    const store = createMemoryStore(false);
    const pages: FakeAgentRecord[][] = [
      [
        {
          id: "a1",
          pendingPermissions: [
            makeRequest({ id: "pending-tool", kind: "tool" }),
            makeRequest({ id: "pending-q", kind: "question" }),
          ],
        },
      ],
      [
        {
          id: "a2",
          pendingPermissions: [
            makeRequest({
              id: "pending-plan",
              kind: "plan",
              actions: [{ id: "implement", label: "Implement", behavior: "allow", variant: "primary" }],
            }),
          ],
        },
      ],
    ];
    const { paseo, responses } = createFakePaseo({ pages, rejectIncludeBackground: true });
    const controller = createYoloController({ store });
    const seen: YoloState[] = [];
    const unsubscribe = controller.subscribe((state) => seen.push(state));

    const initial = await controller.refresh(paseo);
    assert.deepEqual(initial, { enabled: false, pendingCount: 2, approvedCount: 0 });
    assert.equal(responses.length, 0);

    const enabledResult = await controller.enable(paseo);
    assert.equal(store.value, true);
    assert.equal(enabledResult.enabled, true);
    assert.equal(enabledResult.approvedNow, 2);
    assert.equal(enabledResult.approvedCount, 2);
    assert.equal(enabledResult.pendingCount, 0);
    assert.deepEqual(responses, [
      { agentId: "a1", requestId: "pending-tool", response: { behavior: "allow" } },
      {
        agentId: "a2",
        requestId: "pending-plan",
        response: { behavior: "allow", selectedActionId: "implement" },
      },
    ]);
    assert.deepEqual(
      pages[0]?.[0]?.pendingPermissions.map((req) => req.id),
      ["pending-q"],
    );

    // Live requests while enabled: tool approved once, duplicate ignored, question skipped.
    const liveTool = makeRequest({ id: "live-tool", kind: "tool" });
    const [first, second] = await Promise.all([
      controller.handlePermissionBefore("a1", liveTool, paseo),
      controller.handlePermissionBefore("a1", liveTool, paseo),
    ]);
    assert.equal(first, true);
    assert.equal(second, false);
    assert.equal(
      await controller.handlePermissionBefore("a1", makeRequest({ id: "live-q", kind: "question" }), paseo),
      false,
    );
    assert.equal(responses.length, 3);
    assert.equal(controller.getState().approvedCount, 3);

    await controller.handlePermissionAfter("a1", "live-tool", paseo);

    // Disabling persists false and stops auto-approval.
    const disabledResult = await controller.disable(paseo);
    assert.equal(store.value, false);
    assert.equal(disabledResult.enabled, false);

    const afterOff = makeRequest({ id: "after-off", kind: "tool" });
    pages[0]?.[0]?.pendingPermissions.push(afterOff);
    assert.equal(await controller.handlePermissionBefore("a1", afterOff, paseo), false);
    assert.equal(responses.length, 3);
    assert.equal(controller.getState().pendingCount, 1);
    assert.ok(seen.length >= 3);

    unsubscribe();
  });

  it("sweeps pending permissions on startup when persisted enabled is true", async () => {
    const store = createMemoryStore(true);
    const pages: FakeAgentRecord[][] = [
      [{ id: "a1", pendingPermissions: [makeRequest({ id: "boot-tool", kind: "tool" })] }],
    ];
    const { paseo, responses } = createFakePaseo({ pages });
    const controller = createYoloController({ store });

    const state = await controller.refresh(paseo);
    assert.equal(state.enabled, true);
    assert.equal(state.approvedCount, 1);
    assert.equal(state.pendingCount, 0);
    assert.equal(responses.length, 1);
  });

  it("handles respondToPermission rejection without inflating approvedCount", async () => {
    const store = createMemoryStore(true);
    const { paseo } = createFakePaseo({
      pages: [],
      async respondImpl() {
        throw new Error("Already resolved");
      },
    });
    const controller = createYoloController({ store });
    const req = makeRequest({ id: "r1", kind: "tool" });
    const approved = await controller.handlePermissionBefore("a1", req, paseo);
    assert.equal(approved, false);
    assert.equal(controller.getState().approvedCount, 0);
  });
});

describe("createFileYoloStore", () => {
  it("persists enabled flag and defaults to false on missing or corrupt files", () => {
    const dir = mkdtempSync(join(tmpdir(), "paseo-yolo-test-"));
    try {
      const filePath = join(dir, "state.json");
      const store = createFileYoloStore(filePath);
      assert.equal(store.read(), false);

      store.write(true);
      assert.equal(store.read(), true);

      store.write(false);
      assert.equal(store.read(), false);

      writeFileSync(filePath, "{bad json");
      assert.equal(store.read(), false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("shared formatting helpers", () => {
  it("formats enable toast and pending details", () => {
    assert.equal(formatEnableToast(0), "YOLO mode on");
    assert.equal(formatEnableToast(1), "YOLO mode on. Approved 1 pending request.");
    assert.equal(formatEnableToast(3), "YOLO mode on. Approved 3 pending requests.");
    assert.equal(formatPendingDetail(0), "Questions still wait for your answer.");
    assert.equal(
      formatPendingDetail(1),
      "Questions still wait for your answer. 1 request that waits now is approved at once.",
    );
    assert.equal(
      formatPendingDetail(4),
      "Questions still wait for your answer. 4 requests that wait now are approved at once.",
    );
  });
});
