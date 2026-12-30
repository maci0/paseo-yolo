import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

export interface PersistedYoloState {
  enabled: boolean;
  armedAt: number | null;
  expiresAt: number | null;
}

export interface YoloStore {
  read(): PersistedYoloState;
  write(state: PersistedYoloState): void;
}

export function defaultStatePath(): string {
  const home = process.env.PASEO_HOME?.trim() || join(homedir(), ".paseo");
  return join(home, "plugin-data", "paseo-yolo", "state.json");
}

function parseOptionalTimestamp(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : null;
}

export function createFileYoloStore(filePath = defaultStatePath()): YoloStore {
  return {
    read() {
      try {
        const raw = readFileSync(filePath, "utf8");
        const parsed = JSON.parse(raw) as {
          enabled?: unknown;
          armedAt?: unknown;
          expiresAt?: unknown;
        };
        const enabled = parsed.enabled === true;
        return {
          enabled,
          armedAt: enabled ? parseOptionalTimestamp(parsed.armedAt) : null,
          expiresAt: enabled ? parseOptionalTimestamp(parsed.expiresAt) : null,
        };
      } catch {
        return { enabled: false, armedAt: null, expiresAt: null };
      }
    },
    write(state) {
      const dir = dirname(filePath);
      mkdirSync(dir, { recursive: true, mode: 0o700 });
      const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
      writeFileSync(tmp, JSON.stringify(state, null, 2) + "\n", { mode: 0o600 });
      renameSync(tmp, filePath);
    },
  };
}
