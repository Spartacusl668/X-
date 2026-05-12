import type {
  NeuroWebPlugin,
  PluginContext,
  NormalizedBCISignal,
  IntentEvent,
} from "./types.ts";

const JAW_CLENCH_THRESHOLD_MS = 800;

export const BciIntentConfirmationPlugin: NeuroWebPlugin = {
  id: "bci-intent-confirmation-plugin",
  name: "BCI Intent Confirmation Plugin",
  version: "0.1.0",

  async register(ctx: PluginContext) {
    let jawClenchStartedAt: number | null = null;

    ctx.intentStream.on("bci.signal", async (signal: NormalizedBCISignal) => {
      await ctx.audit.log({
        type: "signal.received",
        pluginId: this.id,
        metadata: {
          signalType: signal.type,
          timestamp: signal.timestamp,
          rawDataPersisted: false,
        },
      });

      const intent = inferIntent(signal, {
        jawClenchStartedAt,
        setJawClenchStartedAt: (value) => {
          jawClenchStartedAt = value;
        },
      });

      if (!intent) return;

      await ctx.audit.log({
        type: "intent.inferred",
        pluginId: this.id,
        metadata: {
          intentType: intent.type,
          confidence: intent.confidence,
          source: "normalized_bci_signal",
        },
      });

      const permission = await ctx.permissions.check({
        userDid: signal.userDid,
        intentType: intent.type,
        pluginId: this.id,
      });

      await ctx.audit.log({
        type: "permission.checked",
        pluginId: this.id,
        metadata: {
          intentType: intent.type,
          allowed: permission.allowed,
          reason: permission.reason,
        },
      });

      if (!permission.allowed) {
        await ctx.audit.log({
          type: "intent.blocked",
          pluginId: this.id,
          metadata: {
            intentType: intent.type,
            reason: "permission_denied",
          },
        });
        return;
      }

      const risk = await ctx.risk.evaluate({
        userDid: signal.userDid,
        intentType: intent.type,
        target: intent.target,
        metadata: intent.metadata,
      });

      await ctx.audit.log({
        type: "risk.evaluated",
        pluginId: this.id,
        metadata: {
          intentType: intent.type,
          riskLevel: risk.level,
          decision: risk.decision,
        },
      });

      if (risk.level === "high") {
        await ctx.audit.log({
          type: "final.action",
          pluginId: this.id,
          metadata: {
            intentType: intent.type,
            result: "blocked",
            reason: "high_risk_blocked_by_default",
          },
        });
        return;
      }

      if (risk.level === "medium") {
        await ctx.intentStream.emit("intent.confirmation_required", {
          ...intent,
          status: "confirmation_required",
        });

        await ctx.audit.log({
          type: "final.action",
          pluginId: this.id,
          metadata: {
            intentType: intent.type,
            result: "confirmation_required",
          },
        });
        return;
      }

      await ctx.intentStream.emit(intent.type, {
        ...intent,
        status: "authorized",
      });

      await ctx.audit.log({
        type: "final.action",
        pluginId: this.id,
        metadata: {
          intentType: intent.type,
          result: "authorized",
        },
      });
    });
  },
};

export function inferIntent(
  signal: NormalizedBCISignal,
  jawState: {
    jawClenchStartedAt: number | null;
    setJawClenchStartedAt: (value: number | null) => void;
  }
): IntentEvent | null {
  const now = signal.timestamp ?? Date.now();

  if (
    signal.focusLevel !== undefined &&
    signal.focusLevel > 0.75 &&
    signal.blinkPattern === "double"
  ) {
    return {
      id: crypto.randomUUID(),
      type: "intent.confirm",
      userDid: signal.userDid,
      confidence: Math.min(signal.focusLevel, 0.95),
      target: signal.target ?? "ai_assistant",
      metadata: { sourceSignals: ["focus_level", "blink_pattern"], rawDataPersisted: false },
      createdAt: now,
    };
  }

  if (signal.jawClench === true) {
    if (!jawState.jawClenchStartedAt) {
      jawState.setJawClenchStartedAt(now);
      return null;
    }
    const duration = now - jawState.jawClenchStartedAt;
    if (duration >= JAW_CLENCH_THRESHOLD_MS) {
      jawState.setJawClenchStartedAt(null);
      return {
        id: crypto.randomUUID(),
        type: "intent.cancel",
        userDid: signal.userDid,
        confidence: 0.9,
        target: signal.target ?? "current_action",
        metadata: { sourceSignals: ["jaw_clench"], durationMs: duration, rawDataPersisted: false },
        createdAt: now,
      };
    }
  } else {
    jawState.setJawClenchStartedAt(null);
  }

  if (signal.fatigueScore !== undefined && signal.fatigueScore > 0.8) {
    return {
      id: crypto.randomUUID(),
      type: "intent.safety.fatigue_warning",
      userDid: signal.userDid,
      confidence: signal.fatigueScore,
      target: "safety_layer",
      metadata: { sourceSignals: ["fatigue_score"], rawDataPersisted: false },
      createdAt: now,
    };
  }

  if (signal.stressScore !== undefined && signal.stressScore > 0.85) {
    return {
      id: crypto.randomUUID(),
      type: "intent.safety.pause_recommendation",
      userDid: signal.userDid,
      confidence: signal.stressScore,
      target: "safety_layer",
      metadata: { sourceSignals: ["stress_score"], rawDataPersisted: false },
      createdAt: now,
    };
  }

  return null;
}
