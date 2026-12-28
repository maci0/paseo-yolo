import type { PluginClientContext } from "@getpaseo/plugin/client";
import {
  YoloComposerPill,
  YoloFallbackRow,
  YoloFooterIcon,
  YoloScreen,
  YoloSettingsScreen,
} from "./client/yolo-ui";
import { yoloDisableRpc, yoloStatusRpc } from "./shared/yolo";

export default function contribute(client: PluginClientContext) {
  const cleanups: Array<() => void> = [];

  cleanups.push(
    client.addScreen({
      id: "yolo",
      title: "YOLO mode",
      Component: YoloScreen,
    }),
  );

  cleanups.push(
    client.addSettingsScreen({
      id: "yolo",
      title: "YOLO mode",
      icon: "Zap",
      Component: YoloSettingsScreen,
    }),
  );

  if (client.addSidebarFooterIcon) {
    cleanups.push(
      client.addSidebarFooterIcon({
        id: "yolo",
        title: "YOLO mode",
        Component: YoloFooterIcon,
      }),
    );
  } else {
    cleanups.push(
      client.addSidebarFooterItem({
        id: "yolo",
        title: "YOLO mode",
        Component: YoloFallbackRow,
      }),
    );
  }

  if (client.addComposerPillItem) {
    cleanups.push(
      client.addComposerPillItem({
        id: "yolo-active",
        title: "YOLO mode",
        Component: YoloComposerPill,
      }),
    );
  }

  async function toggleOrOpenConfirm(
    rpc: PluginClientContext["rpc"],
    openScreen: PluginClientContext["openScreen"],
    forceOff = false,
  ) {
    if (forceOff) {
      await rpc(yoloDisableRpc, {});
      return;
    }
    const status = await rpc(yoloStatusRpc, {});
    if (status.enabled) {
      await rpc(yoloDisableRpc, {});
    } else {
      openScreen({ screenId: "yolo" });
    }
  }

  if (client.addAction) {
    cleanups.push(
      client.addAction({
        id: "toggle",
        title: "Toggle YOLO mode",
        icon: "Zap",
        context: "global",
        async run({ rpc, openScreen }) {
          await toggleOrOpenConfirm(rpc, openScreen);
        },
      }),
    );
    cleanups.push(
      client.addCommandCenterItem({
        id: "toggle-yolo",
        action: "toggle",
        keywords: ["yolo", "auto", "approve", "permissions", "allow", "all"],
      }),
    );
  } else {
    cleanups.push(
      client.addCommandCenterItem({
        id: "toggle-yolo",
        title: "Toggle YOLO mode",
        icon: "Zap",
        context: "global",
        keywords: ["yolo", "auto", "approve", "permissions", "allow", "all"],
        async onSelect({ rpc, openScreen }) {
          await toggleOrOpenConfirm(rpc, openScreen);
        },
      }),
    );
  }

  cleanups.push(
    client.addSlashCommand({
      name: "yolo",
      description: "Toggle YOLO mode (auto-approve agent permissions)",
      argumentHint: "[off]",
      context: "workspace",
      async onSubmit({ args, rpc, openScreen }) {
        const arg = args.trim().toLowerCase();
        await toggleOrOpenConfirm(rpc, openScreen, arg === "off" || arg === "disable");
      },
    }),
  );

  return () => {
    for (let i = cleanups.length - 1; i >= 0; i -= 1) {
      cleanups[i]?.();
    }
  };
}
