import type { PluginTheme } from "@getpaseo/plugin";
import type {
  PluginComposerPillItemProps,
  PluginPopoverProps,
  PluginScreenProps,
  PluginSidebarItemProps,
  PluginSurfaceProps,
} from "@getpaseo/plugin/client";
import {
  ComposerPill,
  Icon,
  Modal,
  ScrollView,
  SettingsAction,
  SettingsCard,
  SettingsRow,
  SettingsSection,
  SidebarFooterIcon,
  SidebarRow,
} from "@getpaseo/plugin/client/ui";
import { useCallback, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { YOLO_WARNING_TEXT, YOLO_WARNING_TITLE, formatPendingDetail } from "../shared/yolo";
import { useYolo } from "./use-yolo";

const ENABLED_BADGE = {
  text: "ON",
  tone: "warning",
  accessibilityLabel: "YOLO mode is on",
} as const;

function WarningCallout({ theme }: { theme: PluginTheme }) {
  const styles = useMemo(() => createStyles(theme, false), [theme]);
  return (
    <View style={styles.warningBox}>
      <View style={styles.warningHeader}>
        <Icon name="TriangleAlert" size={20} color={theme.colors.statusDanger} />
        <Text style={styles.warningTitle}>{YOLO_WARNING_TITLE}</Text>
      </View>
      <Text style={styles.warningText}>{YOLO_WARNING_TEXT}</Text>
    </View>
  );
}

function ActionButton({
  theme,
  compact,
  label,
  icon,
  variant,
  disabled,
  onPress,
}: {
  theme: PluginTheme;
  compact: boolean;
  label: string;
  icon?: string;
  variant: "danger" | "secondary" | "primary";
  disabled?: boolean;
  onPress(): void;
}) {
  const styles = useMemo(() => createStyles(theme, compact), [theme, compact]);
  const textColor =
    variant === "danger"
      ? theme.colors.surface0
      : variant === "primary"
        ? theme.colors.accentForeground
        : theme.colors.foreground;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        variant === "danger"
          ? styles.dangerButton
          : variant === "primary"
            ? styles.primaryButton
            : styles.secondaryButton,
        pressed && !disabled ? styles.buttonPressed : null,
        disabled ? styles.buttonDisabled : null,
      ]}
    >
      {icon ? <Icon name={icon} size={16} color={textColor} /> : null}
      <Text style={[styles.buttonText, { color: textColor }]}>{label}</Text>
    </Pressable>
  );
}

export function YoloConfirmPopover({ theme, layout, close }: PluginPopoverProps) {
  const yolo = useYolo();
  const styles = useMemo(() => createStyles(theme, layout.compact), [theme, layout.compact]);

  const handleEnable = useCallback(async () => {
    try {
      await yolo.enable();
      close();
    } catch {
      // Toast already shown by useYolo.
    }
  }, [close, yolo]);

  const handleDisable = useCallback(async () => {
    try {
      await yolo.disable();
      close();
    } catch {
      // Toast already shown by useYolo.
    }
  }, [close, yolo]);

  if (yolo.enabled) {
    return (
      <ScrollView contentContainerStyle={styles.popoverBody}>
        <View style={styles.titleRow}>
          <Icon name="Zap" size={18} color={theme.colors.statusWarning} />
          <Text style={styles.title}>YOLO mode is on</Text>
        </View>
        <Text style={styles.muted}>
          Commands, file edits, tool calls and plans are approved automatically across all agents.
          Questions still wait for your answer.
        </Text>
        <Text style={styles.statText}>Auto-approved this session: {yolo.approvedCount}</Text>
        <View style={styles.actionsRow}>
          <ActionButton
            theme={theme}
            compact={layout.compact}
            label="Close"
            variant="secondary"
            disabled={yolo.busy}
            onPress={close}
          />
          <ActionButton
            theme={theme}
            compact={layout.compact}
            label="Turn off YOLO mode"
            icon="ZapOff"
            variant="primary"
            disabled={yolo.busy}
            onPress={() => void handleDisable()}
          />
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.popoverBody}>
      <Text style={styles.title}>Enable YOLO mode?</Text>
      <WarningCallout theme={theme} />
      <Text style={styles.muted}>{formatPendingDetail(yolo.pendingCount)}</Text>
      <View style={styles.actionsRow}>
        <ActionButton
          theme={theme}
          compact={layout.compact}
          label="Cancel"
          variant="secondary"
          disabled={yolo.busy}
          onPress={close}
        />
        <ActionButton
          theme={theme}
          compact={layout.compact}
          label={yolo.busy ? "Enabling..." : "Enable YOLO mode"}
          icon="Zap"
          variant="danger"
          disabled={yolo.busy}
          onPress={() => void handleEnable()}
        />
      </View>
    </ScrollView>
  );
}

export function YoloFooterIcon({ openPopover }: PluginSidebarItemProps) {
  const yolo = useYolo();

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
      badge={yolo.enabled ? ENABLED_BADGE : undefined}
      onPress={handlePress}
    />
  );
}

export function YoloFallbackRow({ openPopover }: PluginSidebarItemProps) {
  const yolo = useYolo();

  const handlePress = useCallback(() => {
    if (yolo.busy) return;
    if (yolo.enabled) {
      void yolo.disable().catch(() => {});
    } else {
      openPopover(YoloConfirmPopover);
    }
  }, [openPopover, yolo]);

  return (
    <SidebarRow
      icon="Zap"
      label={yolo.enabled ? "YOLO mode (ON)" : "YOLO mode"}
      active={yolo.enabled}
      onPress={handlePress}
    />
  );
}

export function YoloComposerPill({ openPopover }: PluginComposerPillItemProps) {
  const yolo = useYolo();
  const openStatus = useCallback(() => openPopover(YoloConfirmPopover), [openPopover]);

  if (!yolo.enabled) {
    return null;
  }

  return (
    <ComposerPill
      icon="Zap"
      label="YOLO ON"
      title="YOLO mode is on. Tap to manage or turn off."
      onPress={openStatus}
    />
  );
}

export function YoloScreen({ theme, layout, host }: PluginScreenProps) {
  const yolo = useYolo();
  const styles = useMemo(() => createStyles(theme, layout.compact), [theme, layout.compact]);

  const handleEnable = useCallback(() => {
    void yolo.enable().catch(() => {});
  }, [yolo]);

  const handleDisable = useCallback(() => {
    void yolo.disable().catch(() => {});
  }, [yolo]);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.screenContent}>
      <View style={styles.card}>
        <View style={styles.headerRow}>
          <View style={styles.titleRow}>
            <Icon
              name="Zap"
              size={20}
              color={yolo.enabled ? theme.colors.statusWarning : theme.colors.foregroundMuted}
            />
            <Text style={styles.screenTitle}>
              {yolo.enabled ? "YOLO mode is on" : "Enable YOLO mode?"}
            </Text>
          </View>
          <View style={[styles.statusBadge, yolo.enabled ? styles.statusBadgeOn : styles.statusBadgeOff]}>
            <Text
              style={[
                styles.statusBadgeText,
                yolo.enabled ? styles.statusBadgeTextOn : styles.statusBadgeTextOff,
              ]}
            >
              {yolo.enabled ? "ON" : "OFF"}
            </Text>
          </View>
        </View>

        <Text style={styles.muted}>Host: {host.label}</Text>

        <WarningCallout theme={theme} />

        <Text style={styles.muted}>{formatPendingDetail(yolo.pendingCount)}</Text>

        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>Pending approvals</Text>
            <Text style={styles.statValue}>{yolo.pendingCount}</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>Auto-approved</Text>
            <Text style={styles.statValue}>{yolo.approvedCount}</Text>
          </View>
        </View>

        <View style={styles.actionsRow}>
          {yolo.enabled ? (
            <ActionButton
              theme={theme}
              compact={layout.compact}
              label={yolo.busy ? "Turning off..." : "Turn off YOLO mode"}
              icon="ZapOff"
              variant="primary"
              disabled={yolo.busy}
              onPress={handleDisable}
            />
          ) : (
            <ActionButton
              theme={theme}
              compact={layout.compact}
              label={yolo.busy ? "Enabling..." : "Enable YOLO mode"}
              icon="Zap"
              variant="danger"
              disabled={yolo.busy}
              onPress={handleEnable}
            />
          )}
        </View>
      </View>
    </ScrollView>
  );
}

export function YoloSettingsScreen({ theme, layout }: PluginSurfaceProps) {
  const yolo = useYolo();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const styles = useMemo(() => createStyles(theme, layout.compact), [theme, layout.compact]);

  const handleConfirmEnable = useCallback(async () => {
    try {
      await yolo.enable();
      setConfirmOpen(false);
    } catch {
      // Toast already shown by useYolo.
    }
  }, [yolo]);

  const handleDisable = useCallback(() => {
    void yolo.disable().catch(() => {});
  }, [yolo]);

  return (
    <>
      <SettingsSection title="YOLO mode">
        <SettingsCard>
          <SettingsRow
            label="Status"
            hint="Applies to all agents on this daemon, including turns controlled from your phone."
          >
            <Text
              style={[
                styles.settingsStatus,
                { color: yolo.enabled ? theme.colors.statusWarning : theme.colors.foregroundMuted },
              ]}
            >
              {yolo.enabled ? "On" : "Off"}
            </Text>
          </SettingsRow>
          <SettingsRow label="Auto-approved this session">
            <Text style={styles.settingsValue}>{yolo.approvedCount}</Text>
          </SettingsRow>
          <SettingsRow label="Waiting approvals now">
            <Text style={styles.settingsValue}>{yolo.pendingCount}</Text>
          </SettingsRow>
          {yolo.enabled ? (
            <SettingsAction
              label="Auto-approve permissions"
              hint="Stops approving new permission requests immediately."
              actionLabel={yolo.busy ? "Turning off..." : "Turn off"}
              disabled={yolo.busy}
              onPress={handleDisable}
            />
          ) : (
            <SettingsAction
              label="Auto-approve permissions"
              hint="Approve commands, file edits, tool calls and plans without asking. Questions still wait."
              actionLabel="Enable YOLO mode"
              disabled={yolo.busy}
              onPress={() => setConfirmOpen(true)}
            />
          )}
        </SettingsCard>
      </SettingsSection>

      <Modal title="Enable YOLO mode?" open={confirmOpen} onOpenChange={setConfirmOpen}>
        <Modal.Content>
          <WarningCallout theme={theme} />
          <Text style={styles.muted}>{formatPendingDetail(yolo.pendingCount)}</Text>
          <View style={styles.actionsRow}>
            <ActionButton
              theme={theme}
              compact={layout.compact}
              label="Cancel"
              variant="secondary"
              disabled={yolo.busy}
              onPress={() => setConfirmOpen(false)}
            />
            <ActionButton
              theme={theme}
              compact={layout.compact}
              label={yolo.busy ? "Enabling..." : "Enable YOLO mode"}
              icon="Zap"
              variant="danger"
              disabled={yolo.busy}
              onPress={() => void handleConfirmEnable()}
            />
          </View>
        </Modal.Content>
      </Modal>
    </>
  );
}

function createStyles(theme: PluginTheme, compact: boolean) {
  const fontSm = theme.fontSize?.sm ?? 12;
  const fontBase = theme.fontSize?.base ?? 14;
  const fontLg = theme.fontSize?.lg ?? 16;
  const fontXl = theme.fontSize?.xl ?? 18;

  return StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: theme.colors.surface0,
    },
    screenContent: {
      padding: compact ? 16 : 24,
      alignItems: "center",
    },
    card: {
      width: "100%",
      maxWidth: 520,
      backgroundColor: theme.colors.surface1,
      borderColor: theme.colors.border,
      borderWidth: 1,
      borderRadius: 12,
      padding: compact ? 16 : 20,
      gap: 14,
    },
    popoverBody: {
      padding: compact ? 20 : 16,
      gap: 12,
    },
    headerRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
    },
    titleRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      flexShrink: 1,
    },
    title: {
      color: theme.colors.foreground,
      fontSize: fontLg,
      fontWeight: "600",
    },
    screenTitle: {
      color: theme.colors.foreground,
      fontSize: fontXl,
      fontWeight: "600",
    },
    warningBox: {
      gap: 8,
      padding: 14,
      borderRadius: 10,
      backgroundColor: theme.colors.surface2,
      borderWidth: 2,
      borderColor: theme.colors.statusDanger,
    },
    warningHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    warningTitle: {
      flex: 1,
      color: theme.colors.statusDanger,
      fontSize: fontBase,
      fontWeight: "700",
      letterSpacing: 0.4,
    },
    warningText: {
      color: theme.colors.foreground,
      fontSize: fontBase,
      lineHeight: Math.round(fontBase * 1.45),
    },
    muted: {
      color: theme.colors.foregroundMuted,
      fontSize: fontBase,
      lineHeight: Math.round(fontBase * 1.4),
    },
    statText: {
      color: theme.colors.foreground,
      fontSize: fontSm,
      fontWeight: "500",
    },
    statsRow: {
      flexDirection: "row",
      gap: 10,
    },
    statBox: {
      flex: 1,
      backgroundColor: theme.colors.surface2,
      borderColor: theme.colors.border,
      borderWidth: 1,
      borderRadius: 8,
      padding: 12,
      gap: 4,
    },
    statLabel: {
      color: theme.colors.foregroundMuted,
      fontSize: fontSm,
    },
    statValue: {
      color: theme.colors.foreground,
      fontSize: fontLg,
      fontWeight: "600",
    },
    statusBadge: {
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
      borderWidth: 1,
    },
    statusBadgeOn: {
      backgroundColor: theme.colors.statusWarning,
      borderColor: theme.colors.statusWarning,
    },
    statusBadgeOff: {
      backgroundColor: theme.colors.surface2,
      borderColor: theme.colors.border,
    },
    statusBadgeText: {
      fontSize: fontSm,
      fontWeight: "700",
    },
    statusBadgeTextOn: {
      color: theme.colors.surface0,
    },
    statusBadgeTextOff: {
      color: theme.colors.foregroundMuted,
    },
    actionsRow: {
      flexDirection: compact ? "column-reverse" : "row",
      justifyContent: "flex-end",
      gap: 8,
      paddingTop: 4,
    },
    button: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      paddingHorizontal: 14,
      paddingVertical: compact ? 12 : 9,
      minHeight: compact ? 44 : 36,
      borderRadius: 8,
      borderWidth: 1,
    },
    dangerButton: {
      backgroundColor: theme.colors.statusDanger,
      borderColor: theme.colors.statusDanger,
    },
    primaryButton: {
      backgroundColor: theme.colors.accent,
      borderColor: theme.colors.accent,
    },
    secondaryButton: {
      backgroundColor: theme.colors.surface2,
      borderColor: theme.colors.border,
    },
    buttonPressed: {
      opacity: 0.82,
    },
    buttonDisabled: {
      opacity: 0.5,
    },
    buttonText: {
      fontSize: fontBase,
      fontWeight: "600",
    },
    settingsStatus: {
      fontSize: fontBase,
      fontWeight: "600",
    },
    settingsValue: {
      color: theme.colors.foreground,
      fontSize: fontBase,
    },
  });
}
