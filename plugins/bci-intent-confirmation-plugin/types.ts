export type IntentType =
  | "intent.confirm"
  | "intent.cancel"
  | "intent.safety.fatigue_warning"
  | "intent.safety.pause_recommendation";

export type RiskLevel = "low" | "medium" | "high";

export interface NeuroWebPlugin {
  id: string;
  name: string;
  version: string;
  register(ctx: PluginContext): Promise<void>;
}

export interface PluginContext {
  intentStream: {
    on(eventName: string, handler: (payload: any) => Promise<void>): void;
    emit(eventName: string, payload: any): Promise<void>;
  };
  permissions: {
    check(input: {
      userDid: string;
      intentType: IntentType;
      pluginId: string;
    }): Promise<{ allowed: boolean; reason?: string }>;
  };
  risk: {
    evaluate(input: {
      userDid: string;
      intentType: IntentType;
      target?: string;
      metadata?: Record<string, unknown>;
    }): Promise<{
      level: RiskLevel;
      decision: "allow" | "require_confirmation" | "block";
    }>;
  };
  audit: {
    log(entry: {
      type: string;
      pluginId: string;
      metadata: Record<string, unknown>;
    }): Promise<void>;
  };
}

/**
 * Minimal compatible interface when host runtime types are unavailable.
 * This signal is already normalized by simulator/body-signal adapters.
 */
export interface NormalizedBCISignal {
  type: "multimodal_state";
  userDid: string;
  timestamp?: number;
  focusLevel?: number;
  blinkPattern?: "single" | "double" | "long" | "none";
  jawClench?: boolean;
  fatigueScore?: number;
  stressScore?: number;
  target?: string;
}

export interface IntentEvent {
  id: string;
  type: IntentType;
  userDid: string;
  confidence: number;
  target?: string;
  metadata: Record<string, unknown>;
  createdAt: number;
}
