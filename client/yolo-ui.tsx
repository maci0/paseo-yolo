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
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  YOLO_DURATION_PRESETS,
  YOLO_WARNING_TEXT,
  YOLO_WARNING_TITLE,
  formatBadgeRemaining,
  formatClock,
  formatPendingDetail,
  formatRelativeAge,
  formatShortMinutes,
  type YoloActivityItem,
  type YoloDurationMinutes,
  type YoloPendingItem,
} from "../shared/yolo";
import { useNow, useYolo } from "./use-yolo";

const DEFAULT_DURATION: YoloDurationMinutes = 30;
const USE_NATIVE_DRIVER = Platform.OS !== "web";

function useReduceMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (active) setReduced(value);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", (value) => {
      setReduced(value);
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, []);
  return reduced;
}

function ArmedBeacon({
  armed,
  theme,
  size = 10,
}: {
  armed: boolean;
  theme: PluginTheme;
  size?: number;
}) {
  const reduceMotion = useReduceMotion();
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!armed || reduceMotion) {
      pulse.stopAnimation();
      pulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1400,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 150,
          easing: Easing.linear,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [armed, pulse, reduceMotion]);

  const haloScale = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 2.35],
  });
  const haloOpacity = pulse.interpolate({
    inputRange: [0, 0.7, 1],
    outputRange: [0.55, 0.14, 0],
  });

  const dotColor = armed ? theme.colors.statusWarning : theme.colors.foregroundMuted;
  const containerSize = Math.round(size * 2.4);

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: containerSize,
        height: containerSize,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {armed && !reduceMotion ? (
        <Animated.View
          style={{
            position: "absolute",
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: dotColor,
            opacity: haloOpacity,
            transform: [{ scale: haloScale }],
          }}
        />
      ) : null}
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: dotColor,
        }}
      />
    </View>
  );
}

function WarningBanner({
  theme,
  compact,
  dense = false,
}: {
  theme: PluginTheme;
  compact: boolean;
  dense?: boolean;
}) {
  const styles = useMemo(() => createStyles(theme, compact), [theme, compact]);
  return (
    <View style={[styles.warningBanner, dense ? styles.warningBannerDense : null]}>
      <View style={styles.warningHeader}>
        <Icon name="TriangleAlert" size={dense ? 16 : 18} color={theme.colors.statusDanger} />
        <Text style={styles.warningTitle}>{YOLO_WARNING_TITLE}</Text>
      </View>
      <Text style={dense ? styles.warningBodyDense : styles.warningBody}>{YOLO_WARNING_TEXT}</Text>
    </View>
  );
}

function ScopeChecklist({ theme, compact }: { theme: PluginTheme; compact: boolean }) {
  const styles = useMemo(() => createStyles(theme, compact), [theme, compact]);
  return (
    <View style={styles.scopeList}>
      <View style={styles.scopeRow}>
        <Icon name="Zap" size={15} color={theme.colors.statusWarning} />
        <Text style={styles.scopeText}>
          <Text style={styles.scopeStrong}>Auto-approves </Text>
          shell commands, file edits, tool calls, modes, and plans.
        </Text>
      </View>
      <View style={styles.scopeRow}>
        <Icon name="ShieldCheck" size={15} color={theme.colors.statusSuccess} />
        <Text style={styles.scopeText}>
          <Text style={styles.scopeStrong}>Still asks you </Text>
          for interactive questions and deny-only prompts.
        </Text>
      </View>
    </View>
  );
}

function DurationPicker({
  theme,
  compact,
  value,
  disabled,
  onChange,
}: {
  theme: PluginTheme;
  compact: boolean;
  value: YoloDurationMinutes;
  disabled?: boolean;
  onChange(next: YoloDurationMinutes): void;
}) {
  const styles = useMemo(() => createStyles(theme, compact), [theme, compact]);
  return (
    <View style={styles.durationBlock}>
      <View style={styles.durationHeader}>
        <Icon name="Timer" size={14} color={theme.colors.foregroundMuted} />
        <Text style={styles.durationLabel}>Auto-disarm after</Text>
      </View>
      <View style={styles.durationRow} accessibilityRole="radiogroup">
        {YOLO_DURATION_PRESETS.map((preset) => {
          const selected = preset.minutes === value;
          return (
            <Pressable
              key={preset.label}
              accessibilityRole="radio"
              accessibilityState={{ selected, disabled: Boolean(disabled) }}
              accessibilityLabel={
                preset.minutes === null
                  ? "Stay on until manually turned off"
                  : `Auto-disarm after ${preset.label}`
              }
              disabled={disabled}
              onPress={() => onChange(preset.minutes)}
              style={({ pressed }) => [
                styles.durationChip,
                selected ? styles.durationChipSelected : null,
                pressed && !disabled ? styles.pressed : null,
              ]}
            >
              <Text
                style={[
                  styles.durationChipText,
                  selected ? styles.durationChipTextSelected : null,
                ]}
              >
                {preset.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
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
  variant: "danger" | "secondary" | "primary" | "ghost";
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
            : variant === "ghost"
              ? styles.ghostButton
              : styles.secondaryButton,
        pressed && !disabled ? styles.pressed : null,
        disabled ? styles.disabled : null,
      ]}
    >
      {icon ? <Icon name={icon} size={16} color={textColor} /> : null}
      <Text style={[styles.buttonText, { color: textColor }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

function kindLabel(kind: string): string {
  switch (kind) {
    case "tool":
      return "TOOL";
    case "plan":
      return "PLAN";
    case "mode":
      return "MODE";
    case "question":
      return "QUESTION";
    default:
      return "REQUEST";
  }
}

function formatArmLabel(
  durationMinutes: YoloDurationMinutes,
  pendingCount: number,
  busy: boolean,
): string {
  if (busy) return "Arming...";
  const durationSuffix =
    durationMinutes === null ? "" : ` · ${formatShortMinutes(durationMinutes)}`;
  if (pendingCount > 0) {
    return `Arm & approve ${pendingCount}${durationSuffix}`;
  }
  return `Arm YOLO mode${durationSuffix}`;
}

function ActivityRow({
  item,
  now,
  theme,
  compact,
  onOpenAgent,
}: {
  item: YoloActivityItem;
  now: number;
  theme: PluginTheme;
  compact: boolean;
  onOpenAgent?: (agentId: string) => void;
}) {
  const styles = useMemo(() => createStyles(theme, compact), [theme, compact]);
  const content = (
    <View style={styles.feedRow}>
      <View style={styles.feedRowTop}>
        <View style={styles.feedTitleGroup}>
          <View style={styles.kindTag}>
            <Text style={styles.kindTagText}>{kindLabel(item.kind)}</Text>
          </View>
          <Text style={styles.feedToolName} numberOfLines={1}>
            {item.name}
          </Text>
          <Text style={styles.feedAgent} numberOfLines={1}>
            {item.agentLabel}
          </Text>
        </View>
        <Text style={styles.feedTime}>{formatRelativeAge(item.approvedAt, now)}</Text>
      </View>
      {item.summary !== item.name ? (
        <Text style={styles.feedSummary} numberOfLines={2}>
          {item.summary}
        </Text>
      ) : null}
    </View>
  );

  if (!onOpenAgent) return content;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open agent ${item.agentLabel}`}
      onPress={() => onOpenAgent(item.agentId)}
      style={({ pressed }) => [pressed ? styles.pressedRow : null]}
    >
      {content}
    </Pressable>
  );
}

function PendingRow({
  item,
  theme,
  compact,
  onOpenAgent,
}: {
  item: YoloPendingItem;
  theme: PluginTheme;
  compact: boolean;
  onOpenAgent?: (agentId: string) => void;
}) {
  const styles = useMemo(() => createStyles(theme, compact), [theme, compact]);
  const content = (
    <View style={styles.feedRow}>
      <View style={styles.feedRowTop}>
        <View style={styles.feedTitleGroup}>
          <View
            style={[
              styles.kindTag,
              item.approvable ? styles.kindTagWarn : styles.kindTagSafe,
            ]}
          >
            <Text
              style={[
                styles.kindTagText,
                item.approvable ? styles.kindTagTextWarn : styles.kindTagTextSafe,
              ]}
            >
              {kindLabel(item.kind)}
            </Text>
          </View>
          <Text style={styles.feedToolName} numberOfLines={1}>
            {item.name}
          </Text>
          <Text style={styles.feedAgent} numberOfLines={1}>
            {item.agentLabel}
          </Text>
        </View>
        <Text
          style={[
            styles.queueTag,
            { color: item.approvable ? theme.colors.statusWarning : theme.colors.statusSuccess },
          ]}
        >
          {item.approvable ? "Approves on arm" : "Waits for you"}
        </Text>
      </View>
      {item.summary !== item.name ? (
        <Text style={styles.feedSummary} numberOfLines={2}>
          {item.summary}
        </Text>
      ) : null}
    </View>
  );

  if (!onOpenAgent) return content;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open agent ${item.agentLabel}`}
      onPress={() => onOpenAgent(item.agentId)}
      style={({ pressed }) => [pressed ? styles.pressedRow : null]}
    >
      {content}
    </Pressable>
  );
}

export function YoloConfirmPopover({ theme, layout, close, openScreen }: PluginPopoverProps) {
  const yolo = useYolo();
  const [duration, setDuration] = useState<YoloDurationMinutes>(DEFAULT_DURATION);
  const now = useNow(yolo.enabled || yolo.recent.length > 0);
  const styles = useMemo(() => createStyles(theme, layout.compact), [theme, layout.compact]);

  const handleEnable = useCallback(async () => {
    try {
      await yolo.enable(duration);
      close();
    } catch {
      // Toast already shown by useYolo.
    }
  }, [close, duration, yolo]);

  const handleDisable = useCallback(async () => {
    try {
      await yolo.disable();
      close();
    } catch {
      // Toast already shown by useYolo.
    }
  }, [close, yolo]);

  const handleExtend = useCallback(() => {
    void yolo.extend(15).catch(() => {});
  }, [yolo]);

  const handleOpenConsole = useCallback(() => {
    close();
    openScreen({ screenId: "yolo" });
  }, [close, openScreen]);

  if (yolo.enabled) {
    const remainingMs = yolo.expiresAt !== null ? Math.max(0, yolo.expiresAt - now) : null;
    const elapsedMs = yolo.armedAt !== null ? Math.max(0, now - yolo.armedAt) : 0;
    const previewRecent = yolo.recent.slice(0, 3);

    return (
      <View style={styles.popoverRoot}>
        <ScrollView style={styles.popoverScroll} contentContainerStyle={styles.popoverScrollContent}>
          <View style={styles.popoverHeader}>
            <View style={styles.titleRow}>
              <ArmedBeacon armed theme={theme} size={9} />
              <Text style={styles.title}>YOLO mode armed</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open YOLO console"
              onPress={handleOpenConsole}
              style={({ pressed }) => [styles.linkButton, pressed ? styles.pressed : null]}
            >
              <Text style={styles.linkText}>Console</Text>
              <Icon name="ArrowUpRight" size={14} color={theme.colors.accent} />
            </Pressable>
          </View>

          <View style={styles.armedMetaStrip}>
            <View style={styles.armedMetaLeft}>
              <Icon
                name={remainingMs !== null ? "Timer" : "Zap"}
                size={15}
                color={theme.colors.statusWarning}
              />
              <Text style={styles.armedMetaTimer}>
                {remainingMs !== null
                  ? `Disarms in ${formatClock(remainingMs)}`
                  : `Armed ${formatClock(elapsedMs)}`}
              </Text>
            </View>
            {remainingMs !== null ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Extend timer by 15 minutes"
                disabled={yolo.busy}
                onPress={handleExtend}
                style={({ pressed }) => [styles.miniChip, pressed ? styles.pressed : null]}
              >
                <Text style={styles.miniChipText}>+15m</Text>
              </Pressable>
            ) : null}
          </View>

          {previewRecent.length > 0 ? (
            <View style={styles.popoverFeed}>
              <Text style={styles.sectionCaption}>
                Approved this session ({yolo.approvedCount})
              </Text>
              {previewRecent.map((item) => (
                <ActivityRow
                  key={item.id}
                  item={item}
                  now={now}
                  theme={theme}
                  compact={layout.compact}
                />
              ))}
            </View>
          ) : (
            <Text style={styles.muted}>
              Watching active agents. Commands, edits, tools, and plans are approved automatically;
              questions still wait for you.
            </Text>
          )}
        </ScrollView>

        <View style={styles.popoverFooter}>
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
            label={yolo.busy ? "Disarming..." : "Disarm YOLO mode"}
            icon="ZapOff"
            variant="primary"
            disabled={yolo.busy}
            onPress={() => void handleDisable()}
          />
        </View>
      </View>
    );
  }

  const approvablePreview = yolo.pending.filter((item) => item.approvable).slice(0, 3);

  return (
    <View style={styles.popoverRoot}>
      <ScrollView style={styles.popoverScroll} contentContainerStyle={styles.popoverScrollContent}>
        <View style={styles.popoverHeader}>
          <Text style={styles.title}>Arm YOLO mode?</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open YOLO console"
            onPress={handleOpenConsole}
            style={({ pressed }) => [styles.linkButton, pressed ? styles.pressed : null]}
          >
            <Text style={styles.linkText}>Full view</Text>
            <Icon name="ArrowUpRight" size={14} color={theme.colors.accent} />
          </Pressable>
        </View>

        <WarningBanner theme={theme} compact={layout.compact} dense />
        <ScopeChecklist theme={theme} compact={layout.compact} />

        <DurationPicker
          theme={theme}
          compact={layout.compact}
          value={duration}
          disabled={yolo.busy}
          onChange={setDuration}
        />

        {approvablePreview.length > 0 ? (
          <View style={styles.popoverQueue}>
            <Text style={styles.sectionCaption}>
              Waiting now ({yolo.pendingCount})
            </Text>
            {approvablePreview.map((item) => (
              <View key={`${item.agentId}:${item.id}`} style={styles.compactQueueRow}>
                <Text style={styles.compactQueueTool} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={styles.compactQueueSummary} numberOfLines={1}>
                  {item.summary}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>

      <View style={styles.popoverFooter}>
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
          label={formatArmLabel(duration, yolo.pendingCount, yolo.busy)}
          icon="Zap"
          variant="danger"
          disabled={yolo.busy}
          onPress={() => void handleEnable()}
        />
      </View>
    </View>
  );
}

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

export function YoloScreen({ theme, layout, host, navigation }: PluginScreenProps) {
  const yolo = useYolo();
  const [duration, setDuration] = useState<YoloDurationMinutes>(DEFAULT_DURATION);
  const now = useNow(yolo.enabled || yolo.recent.length > 0);
  const styles = useMemo(() => createStyles(theme, layout.compact), [theme, layout.compact]);

  const handleEnable = useCallback(() => {
    void yolo.enable(duration).catch(() => {});
  }, [duration, yolo]);

  const handleDisable = useCallback(() => {
    void yolo.disable().catch(() => {});
  }, [yolo]);

  const handleExtend = useCallback(() => {
    void yolo.extend(15).catch(() => {});
  }, [yolo]);

  const handleClear = useCallback(() => {
    void yolo.clearHistory().catch(() => {});
  }, [yolo]);

  const handleOpenAgent = useMemo(() => {
    if (!navigation?.openAgent) return undefined;
    return (agentId: string) => navigation.openAgent({ agentId, serverId: host.id });
  }, [host.id, navigation]);

  const remainingMs =
    yolo.enabled && yolo.expiresAt !== null ? Math.max(0, yolo.expiresAt - now) : null;
  const elapsedMs =
    yolo.enabled && yolo.armedAt !== null ? Math.max(0, now - yolo.armedAt) : null;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.screenContent}>
      <View style={styles.consoleColumn}>
        <View style={styles.heroPanel}>
          <View style={styles.heroTopRow}>
            <View style={styles.heroTitleBlock}>
              <View style={styles.titleRow}>
                <ArmedBeacon armed={yolo.enabled} theme={theme} size={10} />
                <Text style={styles.screenTitle}>
                  {yolo.enabled ? "YOLO mode is armed" : "YOLO mode is off"}
                </Text>
              </View>
              <Text style={styles.heroSubtitle}>
                {yolo.enabled
                  ? remainingMs !== null
                    ? `${host.label} · Auto-disarms in ${formatClock(remainingMs)}`
                    : `${host.label} · Armed for ${formatClock(elapsedMs ?? 0)}`
                  : `${host.label} · Manual approval active`}
              </Text>
            </View>
            <View
              style={[
                styles.statusPill,
                yolo.enabled ? styles.statusPillArmed : styles.statusPillSafe,
              ]}
            >
              <Text
                style={[
                  styles.statusPillText,
                  yolo.enabled ? styles.statusPillTextArmed : styles.statusPillTextSafe,
                ]}
              >
                {yolo.enabled ? "ARMED" : "SAFE"}
              </Text>
            </View>
          </View>

          <WarningBanner theme={theme} compact={layout.compact} />
          <ScopeChecklist theme={theme} compact={layout.compact} />

          {!yolo.enabled ? (
            <DurationPicker
              theme={theme}
              compact={layout.compact}
              value={duration}
              disabled={yolo.busy}
              onChange={setDuration}
            />
          ) : null}

          <View style={styles.heroControls}>
            {yolo.enabled ? (
              <>
                {remainingMs !== null ? (
                  <ActionButton
                    theme={theme}
                    compact={layout.compact}
                    label="+15m"
                    icon="Timer"
                    variant="secondary"
                    disabled={yolo.busy}
                    onPress={handleExtend}
                  />
                ) : null}
                <ActionButton
                  theme={theme}
                  compact={layout.compact}
                  label={yolo.busy ? "Disarming..." : "Disarm YOLO mode"}
                  icon="ZapOff"
                  variant="primary"
                  disabled={yolo.busy}
                  onPress={handleDisable}
                />
              </>
            ) : (
              <ActionButton
                theme={theme}
                compact={layout.compact}
                label={formatArmLabel(duration, yolo.pendingCount, yolo.busy)}
                icon="Zap"
                variant="danger"
                disabled={yolo.busy}
                onPress={handleEnable}
              />
            )}
          </View>
        </View>

        {yolo.pending.length > 0 ? (
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionHeading}>Waiting right now</Text>
              <Text style={styles.sectionMeta}>
                {yolo.pendingCount} approval{yolo.pendingCount === 1 ? "" : "s"}
                {yolo.questionCount > 0
                  ? ` · ${yolo.questionCount} question${yolo.questionCount === 1 ? "" : "s"}`
                  : ""}
              </Text>
            </View>
            <View style={styles.feedSurface}>
              {yolo.pending.map((item, idx) => (
                <View key={`${item.agentId}:${item.id}`}>
                  {idx > 0 ? <View style={styles.rowHairline} /> : null}
                  <PendingRow
                    item={item}
                    theme={theme}
                    compact={layout.compact}
                    onOpenAgent={handleOpenAgent}
                  />
                </View>
              ))}
            </View>
          </View>
        ) : null}

        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionHeading}>Session approval log</Text>
            <View style={styles.sectionHeaderRight}>
              <Text style={styles.sectionMeta}>{yolo.approvedCount} approved</Text>
              {yolo.recent.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear approval log"
                  disabled={yolo.busy}
                  onPress={handleClear}
                  style={({ pressed }) => [styles.clearButton, pressed ? styles.pressed : null]}
                >
                  <Text style={styles.clearButtonText}>Clear</Text>
                </Pressable>
              ) : null}
            </View>
          </View>

          <View style={styles.feedSurface}>
            {yolo.recent.length > 0 ? (
              yolo.recent.map((item, idx) => (
                <View key={item.id}>
                  {idx > 0 ? <View style={styles.rowHairline} /> : null}
                  <ActivityRow
                    item={item}
                    now={now}
                    theme={theme}
                    compact={layout.compact}
                    onOpenAgent={handleOpenAgent}
                  />
                </View>
              ))
            ) : (
              <View style={styles.emptyFeed}>
                <Icon
                  name={yolo.enabled ? "Radio" : "Shield"}
                  size={18}
                  color={yolo.enabled ? theme.colors.statusWarning : theme.colors.foregroundMuted}
                />
                <Text style={styles.emptyFeedText}>
                  {yolo.enabled
                    ? "Listening to active agents. Auto-approved commands, edits, tools, and plans stream here in real time."
                    : "No requests auto-approved in this session yet. Arm YOLO mode above when you want unattended approvals."}
                </Text>
              </View>
            )}
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

export function YoloSettingsScreen({ theme, layout }: PluginSurfaceProps) {
  const yolo = useYolo();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [duration, setDuration] = useState<YoloDurationMinutes>(DEFAULT_DURATION);
  const now = useNow(yolo.enabled && yolo.expiresAt !== null, 5000);
  const styles = useMemo(() => createStyles(theme, layout.compact), [theme, layout.compact]);

  const handleConfirmEnable = useCallback(async () => {
    try {
      await yolo.enable(duration);
      setConfirmOpen(false);
    } catch {
      // Toast already shown by useYolo.
    }
  }, [duration, yolo]);

  const handleDisable = useCallback(() => {
    void yolo.disable().catch(() => {});
  }, [yolo]);

  const statusText = !yolo.enabled
    ? "Off"
    : yolo.expiresAt !== null
      ? `Armed (${formatBadgeRemaining(yolo.expiresAt, now)} left)`
      : "Armed (no timer)";

  return (
    <>
      <SettingsSection title="YOLO mode">
        <SettingsCard>
          <SettingsRow
            label="Status"
            hint="Applies to all active agents on this daemon across desktop, web, and phone."
          >
            <Text
              style={[
                styles.settingsStatus,
                { color: yolo.enabled ? theme.colors.statusWarning : theme.colors.foregroundMuted },
              ]}
            >
              {statusText}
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
              actionLabel={yolo.busy ? "Disarming..." : "Disarm"}
              disabled={yolo.busy}
              onPress={handleDisable}
            />
          ) : (
            <SettingsAction
              label="Auto-approve permissions"
              hint="Approve commands, file edits, tool calls, modes, and plans without asking. Questions still wait."
              actionLabel="Arm YOLO mode"
              disabled={yolo.busy}
              onPress={() => setConfirmOpen(true)}
            />
          )}
        </SettingsCard>
      </SettingsSection>

      <Modal title="Arm YOLO mode?" open={confirmOpen} onOpenChange={setConfirmOpen}>
        <Modal.Content>
          <WarningBanner theme={theme} compact={layout.compact} />
          <ScopeChecklist theme={theme} compact={layout.compact} />
          <DurationPicker
            theme={theme}
            compact={layout.compact}
            value={duration}
            disabled={yolo.busy}
            onChange={setDuration}
          />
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
              label={formatArmLabel(duration, yolo.pendingCount, yolo.busy)}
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
  const fontXl = theme.fontSize?.xl ?? 20;

  return StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: theme.colors.surface0,
    },
    screenContent: {
      paddingHorizontal: compact ? 16 : 32,
      paddingVertical: compact ? 16 : 28,
      alignItems: "center",
    },
    consoleColumn: {
      width: "100%",
      maxWidth: 720,
      gap: 24,
    },
    heroPanel: {
      backgroundColor: theme.colors.surface1,
      borderColor: theme.colors.border,
      borderWidth: 1,
      borderRadius: 14,
      padding: compact ? 16 : 22,
      gap: 16,
    },
    heroTopRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      justifyContent: "space-between",
      gap: 12,
    },
    heroTitleBlock: {
      flex: 1,
      gap: 4,
    },
    heroSubtitle: {
      color: theme.colors.foregroundMuted,
      fontSize: fontBase,
      fontVariant: ["tabular-nums"],
    },
    heroControls: {
      flexDirection: compact ? "column-reverse" : "row",
      justifyContent: "flex-end",
      alignItems: compact ? "stretch" : "center",
      gap: 10,
      paddingTop: 4,
    },
    popoverRoot: {
      flex: 1,
      minHeight: 0,
    },
    popoverScroll: {
      flex: 1,
    },
    popoverScrollContent: {
      padding: compact ? 16 : 14,
      gap: 10,
    },
    popoverFooter: {
      flexDirection: compact ? "column-reverse" : "row",
      justifyContent: "flex-end",
      gap: 8,
      paddingHorizontal: compact ? 16 : 14,
      paddingVertical: compact ? 12 : 10,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.border,
    },
    popoverHeader: {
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
      fontWeight: "700",
    },
    linkButton: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingVertical: 4,
      paddingHorizontal: 6,
      borderRadius: 6,
    },
    linkText: {
      color: theme.colors.accent,
      fontSize: fontSm,
      fontWeight: "600",
    },
    warningBanner: {
      gap: 6,
      padding: compact ? 12 : 14,
      borderRadius: 10,
      backgroundColor: theme.colors.surface0,
      borderWidth: 1.5,
      borderColor: theme.colors.statusDanger,
    },
    warningBannerDense: {
      gap: 4,
      padding: 10,
    },
    warningHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    warningTitle: {
      flex: 1,
      color: theme.colors.statusDanger,
      fontSize: fontSm,
      fontWeight: "700",
      letterSpacing: 0.4,
    },
    warningBody: {
      color: theme.colors.foreground,
      fontSize: fontBase,
      lineHeight: Math.round(fontBase * 1.45),
    },
    warningBodyDense: {
      color: theme.colors.foreground,
      fontSize: fontSm,
      lineHeight: Math.round(fontSm * 1.4),
    },
    scopeList: {
      gap: 8,
    },
    scopeRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 8,
    },
    scopeText: {
      flex: 1,
      color: theme.colors.foregroundMuted,
      fontSize: fontSm,
      lineHeight: Math.round(fontSm * 1.45),
    },
    scopeStrong: {
      color: theme.colors.foreground,
      fontWeight: "600",
    },
    durationBlock: {
      gap: 8,
    },
    durationHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    durationLabel: {
      color: theme.colors.foregroundMuted,
      fontSize: fontSm,
      fontWeight: "500",
    },
    durationRow: {
      flexDirection: "row",
      gap: 8,
    },
    durationChip: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      minHeight: compact ? 44 : 34,
      paddingHorizontal: 10,
      borderRadius: 999,
      backgroundColor: theme.colors.surface0,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    durationChipSelected: {
      backgroundColor: theme.colors.statusWarning,
      borderColor: theme.colors.statusWarning,
    },
    durationChipText: {
      color: theme.colors.foreground,
      fontSize: fontSm,
      fontWeight: "600",
      fontVariant: ["tabular-nums"],
    },
    durationChipTextSelected: {
      color: theme.colors.surface0,
      fontWeight: "700",
    },
    armedMetaStrip: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: 10,
      backgroundColor: theme.colors.surface1,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    armedMetaLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    armedMetaTimer: {
      color: theme.colors.foreground,
      fontSize: fontBase,
      fontWeight: "600",
      fontVariant: ["tabular-nums"],
    },
    miniChip: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      minHeight: 32,
      borderRadius: 999,
      backgroundColor: theme.colors.surface2,
      borderWidth: 1,
      borderColor: theme.colors.border,
      alignItems: "center",
      justifyContent: "center",
    },
    miniChipText: {
      color: theme.colors.foreground,
      fontSize: fontSm,
      fontWeight: "600",
      fontVariant: ["tabular-nums"],
    },
    divider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: theme.colors.border,
    },
    popoverFeed: {
      gap: 8,
    },
    popoverQueue: {
      gap: 6,
      paddingTop: 2,
    },
    compactQueueRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingVertical: 4,
    },
    compactQueueTool: {
      color: theme.colors.statusWarning,
      fontSize: fontSm,
      fontWeight: "600",
      maxWidth: 110,
    },
    compactQueueSummary: {
      flex: 1,
      color: theme.colors.foregroundMuted,
      fontSize: fontSm,
    },
    sectionCaption: {
      color: theme.colors.foregroundMuted,
      fontSize: fontSm,
      fontWeight: "600",
    },
    statusPill: {
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
      borderWidth: 1,
    },
    statusPillArmed: {
      backgroundColor: theme.colors.statusWarning,
      borderColor: theme.colors.statusWarning,
    },
    statusPillSafe: {
      backgroundColor: theme.colors.surface0,
      borderColor: theme.colors.border,
    },
    statusPillText: {
      fontSize: fontSm,
      fontWeight: "700",
      letterSpacing: 0.4,
    },
    statusPillTextArmed: {
      color: theme.colors.surface0,
    },
    statusPillTextSafe: {
      color: theme.colors.foregroundMuted,
    },
    sectionBlock: {
      gap: 10,
    },
    sectionHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
      paddingHorizontal: 2,
    },
    sectionHeaderRight: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
    },
    sectionHeading: {
      color: theme.colors.foreground,
      fontSize: fontBase,
      fontWeight: "600",
    },
    sectionMeta: {
      color: theme.colors.foregroundMuted,
      fontSize: fontSm,
      fontVariant: ["tabular-nums"],
    },
    clearButton: {
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 6,
    },
    clearButtonText: {
      color: theme.colors.foregroundMuted,
      fontSize: fontSm,
      fontWeight: "600",
    },
    feedSurface: {
      backgroundColor: theme.colors.surface1,
      borderColor: theme.colors.border,
      borderWidth: 1,
      borderRadius: 12,
      overflow: "hidden",
    },
    rowHairline: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: theme.colors.border,
      marginHorizontal: 14,
    },
    feedRow: {
      paddingHorizontal: 14,
      paddingVertical: compact ? 12 : 10,
      gap: 4,
    },
    feedRowTop: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
    },
    feedTitleGroup: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      flex: 1,
      minWidth: 0,
    },
    kindTag: {
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 5,
      backgroundColor: theme.colors.surface2,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    kindTagWarn: {
      borderColor: theme.colors.statusWarning,
    },
    kindTagSafe: {
      borderColor: theme.colors.statusSuccess,
    },
    kindTagText: {
      color: theme.colors.foregroundMuted,
      fontSize: Math.max(10, fontSm - 2),
      fontWeight: "700",
      letterSpacing: 0.3,
    },
    kindTagTextWarn: {
      color: theme.colors.statusWarning,
    },
    kindTagTextSafe: {
      color: theme.colors.statusSuccess,
    },
    feedToolName: {
      color: theme.colors.foreground,
      fontSize: fontBase,
      fontWeight: "600",
      flexShrink: 1,
    },
    feedAgent: {
      color: theme.colors.foregroundMuted,
      fontSize: fontSm,
      flexShrink: 2,
    },
    feedTime: {
      color: theme.colors.foregroundMuted,
      fontSize: fontSm,
      fontVariant: ["tabular-nums"],
    },
    queueTag: {
      fontSize: fontSm,
      fontWeight: "600",
    },
    feedSummary: {
      color: theme.colors.foregroundMuted,
      fontSize: fontSm,
      lineHeight: Math.round(fontSm * 1.45),
    },
    emptyFeed: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingHorizontal: 16,
      paddingVertical: 18,
    },
    emptyFeedText: {
      flex: 1,
      color: theme.colors.foregroundMuted,
      fontSize: fontBase,
      lineHeight: Math.round(fontBase * 1.45),
    },
    muted: {
      color: theme.colors.foregroundMuted,
      fontSize: fontSm,
      lineHeight: Math.round(fontSm * 1.45),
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
      paddingHorizontal: 16,
      paddingVertical: compact ? 12 : 9,
      minHeight: compact ? 48 : 38,
      borderRadius: 10,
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
    ghostButton: {
      backgroundColor: "transparent",
      borderColor: "transparent",
    },
    pressed: {
      opacity: 0.78,
    },
    pressedRow: {
      backgroundColor: theme.colors.surface2,
    },
    disabled: {
      opacity: 0.48,
    },
    buttonText: {
      fontSize: fontBase,
      fontWeight: "600",
      fontVariant: ["tabular-nums"],
    },
    settingsStatus: {
      fontSize: fontBase,
      fontWeight: "600",
      fontVariant: ["tabular-nums"],
    },
    settingsValue: {
      color: theme.colors.foreground,
      fontSize: fontBase,
      fontVariant: ["tabular-nums"],
    },
  });
}
