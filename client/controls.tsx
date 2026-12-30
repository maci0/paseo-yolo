import type { PluginTheme } from "@getpaseo/plugin";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useMemo } from "react";
import { Pressable, Text, View } from "react-native";
import {
  YOLO_DURATION_PRESETS,
  YOLO_WARNING_TEXT,
  YOLO_WARNING_TITLE,
  formatShortMinutes,
  type YoloDurationMinutes,
} from "../shared/yolo";
import { createStyles } from "./styles";

export const DEFAULT_DURATION: YoloDurationMinutes = 30;

export function WarningBanner({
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

export function ScopeChecklist({ theme, compact }: { theme: PluginTheme; compact: boolean }) {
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

export function DurationPicker({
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

export function ActionButton({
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

export function formatArmLabel(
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
