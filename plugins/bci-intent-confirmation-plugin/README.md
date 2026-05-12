# bci-intent-confirmation-plugin

NeuroWeb5 plugin that converts normalized simulator/body-signal inputs into explicit, auditable, authorized intent events.

## Safety guarantees

- Never reads minds or raw neural streams.
- Only handles `bci.signal` normalized events.
- Uses permission and risk engines before action emission.
- High-risk actions are blocked by default.
- Writes audit entries for signal received, inferred intent, permission/risk decisions, and final action.

## Signal -> intent mapping

- `focus_level > 0.75` + `blink_pattern === "double"` -> `intent.confirm`
- `jaw_clench === true` sustained for `>800ms` -> `intent.cancel`
- `fatigue_score > 0.8` -> `intent.safety.fatigue_warning`
- `stress_score > 0.85` -> `intent.safety.pause_recommendation`

## Installation / registration

```ts
import { BciIntentConfirmationPlugin } from "./plugins/bci-intent-confirmation-plugin";

await runtime.registerPlugin(BciIntentConfirmationPlugin);
```

See `examples/basic.ts` for a fuller SDK usage sample.


## Web demo

Open `plugins/bci-intent-confirmation-plugin/examples/demo.html` directly in browser, or run:

```bash
python -m http.server 8080
# then visit http://localhost:8080/plugins/bci-intent-confirmation-plugin/examples/demo.html
```
