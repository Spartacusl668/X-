import { BciIntentConfirmationPlugin } from "../index.ts";

export async function setup(runtime: {
  registerPlugin: (plugin: unknown) => Promise<void>;
  on: (event: string, handler: (payload: any) => void) => void;
}) {
  await runtime.registerPlugin(BciIntentConfirmationPlugin);

  runtime.on("intent.confirm", (intent) => {
    console.log("Confirmed user intent:", intent.id, intent.userDid);
  });

  runtime.on("intent.safety.fatigue_warning", (intent) => {
    console.warn("Fatigue warning received. Recommend pause:", intent.userDid);
  });
}
