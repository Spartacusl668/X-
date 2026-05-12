import test from "node:test";
import assert from "node:assert/strict";
import { BciIntentConfirmationPlugin } from "../plugins/bci-intent-confirmation-plugin/index.ts";

function buildContext(riskLevel: "low" | "medium" | "high" = "low") {
  const handlers = new Map<string, (payload: any) => Promise<void>>();
  const emitted: Array<{ event: string; payload: any }> = [];
  const auditLogs: Array<{ type: string; metadata: Record<string, unknown> }> = [];

  const ctx = {
    intentStream: {
      on(event: string, handler: (payload: any) => Promise<void>) {
        handlers.set(event, handler);
      },
      async emit(event: string, payload: any) {
        emitted.push({ event, payload });
      },
    },
    permissions: {
      async check() {
        return { allowed: true };
      },
    },
    risk: {
      async evaluate() {
        return {
          level: riskLevel,
          decision: riskLevel === "low" ? "allow" : riskLevel === "medium" ? "require_confirmation" : "block",
        };
      },
    },
    audit: {
      async log(entry: { type: string; pluginId: string; metadata: Record<string, unknown> }) {
        auditLogs.push({ type: entry.type, metadata: entry.metadata });
      },
    },
  };

  return {
    ctx,
    emitted,
    auditLogs,
    async push(signal: Record<string, unknown>) {
      const handler = handlers.get("bci.signal");
      assert.ok(handler);
      await handler(signal);
    },
  };
}

test("confirm intent generated from focus + double blink", async () => {
  const fx = buildContext("low");
  await BciIntentConfirmationPlugin.register(fx.ctx as any);
  await fx.push({ type: "multimodal_state", userDid: "did:neuro:1", focusLevel: 0.9, blinkPattern: "double", timestamp: 1000 });
  assert.equal(fx.emitted[0].event, "intent.confirm");
});

test("cancel intent generated from sustained jaw clench", async () => {
  const fx = buildContext("low");
  await BciIntentConfirmationPlugin.register(fx.ctx as any);
  await fx.push({ type: "multimodal_state", userDid: "did:neuro:1", jawClench: true, timestamp: 1000 });
  await fx.push({ type: "multimodal_state", userDid: "did:neuro:1", jawClench: true, timestamp: 1900 });
  assert.equal(fx.emitted[0].event, "intent.cancel");
});

test("fatigue warning generated", async () => {
  const fx = buildContext("low");
  await BciIntentConfirmationPlugin.register(fx.ctx as any);
  await fx.push({ type: "multimodal_state", userDid: "did:neuro:1", fatigueScore: 0.9, timestamp: 1000 });
  assert.equal(fx.emitted[0].event, "intent.safety.fatigue_warning");
});

test("high-risk action blocked", async () => {
  const fx = buildContext("high");
  await BciIntentConfirmationPlugin.register(fx.ctx as any);
  await fx.push({ type: "multimodal_state", userDid: "did:neuro:1", fatigueScore: 0.91, timestamp: 1000 });
  assert.equal(fx.emitted.length, 0);
  assert.ok(fx.auditLogs.some((x) => x.type === "final.action" && x.metadata.result === "blocked"));
});

test("raw signal not written to audit log", async () => {
  const fx = buildContext("low");
  await BciIntentConfirmationPlugin.register(fx.ctx as any);
  const raw = { eeg: [1, 2, 3], emg: [9] };
  await fx.push({
    type: "multimodal_state",
    userDid: "did:neuro:1",
    focusLevel: 0.9,
    blinkPattern: "double",
    raw,
    timestamp: 1000,
  });

  const serialized = JSON.stringify(fx.auditLogs);
  assert.equal(serialized.includes('"raw"'), false);
  assert.ok(fx.auditLogs.some((x) => x.type === "signal.received"));
});


test("stress pause recommendation generated", async () => {
  const fx = buildContext("low");
  await BciIntentConfirmationPlugin.register(fx.ctx as any);
  await fx.push({ type: "multimodal_state", userDid: "did:neuro:1", stressScore: 0.9, timestamp: 1000 });
  assert.equal(fx.emitted[0].event, "intent.safety.pause_recommendation");
});

test("medium-risk action requires confirmation", async () => {
  const fx = buildContext("medium");
  await BciIntentConfirmationPlugin.register(fx.ctx as any);
  await fx.push({ type: "multimodal_state", userDid: "did:neuro:1", fatigueScore: 0.9, timestamp: 1000 });
  assert.equal(fx.emitted[0].event, "intent.confirmation_required");
});
