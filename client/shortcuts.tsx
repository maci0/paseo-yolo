import type { PluginComposerPillItemProps, PluginSidebarItemProps } from "@getpaseo/plugin/client";
import { ComposerPill, SidebarFooterIcon, SidebarRow } from "@getpaseo/plugin/client/ui";
import { useCallback, useMemo } from "react";
import { formatBadgeRemaining } from "../shared/yolo";
import { useNow, useYolo } from "./use-yolo";
import { YoloConfirmPopover } from "./confirm-popover";

export function YoloFooterIcon({ openPopover }: PluginSidebarItemProps) {
  const yolo = useYolo();
  const now = useNow(yolo.enabled && yolo.expiresAt !== null, 15_000);

  const badge = useMemo(() => {
    if (!yolo.enabled) return undefined;
    const text = formatBadgeRemaining(yolo.expiresAt, now);
    return {
      text,
      tone: "warning" as const,
      accessibilityLabel:
        yolo.expiresAt !== null
          ? `YOLO mode armed, ${text} remaining`
          : "YOLO mode is armed",
    };
  }, [now, yolo.enabled, yolo.expiresAt]);

  const handlePress = useCallback(() => {
    if (yolo.busy) return;
    if (yolo.enabled) {
      void yolo.disable().catch(() => {});
    } else {
      openPopover(YoloConfirmPopover);
    }
  }, [openPopover, yolo]);

  return (
    <SidebarFooterIcon
      icon="Zap"
      label={yolo.enabled ? "YOLO mode is on" : "YOLO mode"}
      active={yolo.enabled}
      badge={badge}
      onPress={handlePress}
    />
  );
}

export function YoloFallbackRow({ openPopover }: PluginSidebarItemProps) {
  const yolo = useYolo();
  const now = useNow(yolo.enabled && yolo.expiresAt !== null, 15_000);

  const handlePress = useCallback(() => {
    if (yolo.busy) return;
    if (yolo.enabled) {
      void yolo.disable().catch(() => {});
    } else {
      openPopover(YoloConfirmPopover);
    }
  }, [openPopover, yolo]);

  const label = yolo.enabled
    ? `YOLO mode (${formatBadgeRemaining(yolo.expiresAt, now)})`
    : "YOLO mode";

  return <SidebarRow icon="Zap" label={label} active={yolo.enabled} onPress={handlePress} />;
}

export function YoloComposerPill({ openPopover }: PluginComposerPillItemProps) {
  const yolo = useYolo();
  const now = useNow(yolo.enabled && yolo.expiresAt !== null, 15_000);
  const openStatus = useCallback(() => openPopover(YoloConfirmPopover), [openPopover]);

  if (!yolo.enabled) {
    return null;
  }

  let label = "YOLO ON";
  if (yolo.expiresAt !== null) {
    label = `YOLO · ${formatBadgeRemaining(yolo.expiresAt, now)}`;
  } else if (yolo.approvedCount > 0) {
    label = `YOLO · ${yolo.approvedCount}`;
  }

  return (
    <ComposerPill
      icon="Zap"
      label={label}
      title="YOLO mode is armed. Tap to inspect activity or turn off."
      onPress={openStatus}
    />
  );
}
