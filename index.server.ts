import type { PluginServerContext } from "@getpaseo/plugin/server";
import type { ServerPaseoApi } from "./server/permissions";
import { createYoloController } from "./server/yolo";
import {
  yoloClearHistoryRpc,
  yoloDisableRpc,
  yoloEnableRpc,
  yoloEventsSubscription,
  yoloExtendRpc,
  yoloStatusRpc,
} from "./shared/yolo";

// Paseo 0.22 lacks the daemon API, and the pinned SDK does not declare it.
type DaemonPluginContext = PluginServerContext & { readonly paseo?: ServerPaseoApi };

export default function contribute(server: DaemonPluginContext) {
  const controller = createYoloController({ backgroundPaseo: server.paseo });

  server.handle(yoloStatusRpc, async (_input, { paseo }) => {
    return controller.refresh(paseo);
  });

  server.handle(yoloEnableRpc, async ({ durationMinutes }, { paseo }) => {
    return controller.enable(paseo, { durationMinutes });
  });

  server.handle(yoloExtendRpc, async ({ addMinutes }) => {
    return controller.extend(addMinutes);
  });

  server.handle(yoloDisableRpc, async (_input, { paseo }) => {
    return controller.disable(paseo);
  });

  server.handle(yoloClearHistoryRpc, async () => {
    return controller.clearHistory();
  });

  server.handle(yoloEventsSubscription, async (_input, { paseo, push, signal }) => {
    let lastSerialized = "";
    const pushIfChanged = (state: ReturnType<typeof controller.getState>) => {
      if (signal.aborted) return;
      const serialized = JSON.stringify(state);
      if (serialized === lastSerialized) return;
      lastSerialized = serialized;
      void push(state);
    };

    const stopListening = controller.subscribe(pushIfChanged);
    pushIfChanged(controller.getState());
    const fresh = await controller.refresh(paseo);
    pushIfChanged(fresh);

    return () => {
      stopListening();
    };
  });

  // Paseo 0.23.0 asks this hook before it shows a request or notifies anyone, and needs the decision
  // returned. It came with registerAccessAuthenticator. Paseo 0.22 ignores what the hook returns.
  const byDecision = "registerAccessAuthenticator" in server;
  const stopBefore = server.addHook("agent.permission.before", async ({ agent, request }, { paseo }) => {
    const approved = await controller.handlePermissionBefore(agent, request, paseo, { byDecision });
    return byDecision && approved ? { type: "allow" } : undefined;
  });

  const stopAfter = server.addHook("agent.permission.after", async ({ agent, requestId }, { paseo }) => {
    await controller.handlePermissionAfter(agent.id, requestId, paseo);
  });

  return () => {
    stopAfter();
    stopBefore();
    controller.dispose();
  };
}
