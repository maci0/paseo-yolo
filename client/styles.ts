import type { PluginTheme } from "@getpaseo/plugin";
import { StyleSheet } from "react-native";

export function createStyles(theme: PluginTheme, compact: boolean) {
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
