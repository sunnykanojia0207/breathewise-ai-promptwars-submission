import { COPILOT_SCOPES, type CopilotScope } from "@/contracts/ai/copilot";

/**
 * Which scope a `/copilot?scope=…` link is asking for (Phase 3.7, OD-3.13).
 *
 * A deep link is a *request*, not a fact. Two links name a scope the server can
 * derive (`today`, `community`); any other name arrives from a screen this build
 * does not narrate (Indoors, Journeys) or from a typo. Both of those are handled the
 * same honest way: the screen says the scope is unavailable and waits for an explicit
 * choice. It never quietly answers about today's air while the URL says otherwise.
 */
export type CopilotScopeState =
  { kind: "requested"; scope: CopilotScope } | { kind: "unsupported"; requested: string };

export function isCopilotScope(value: unknown): value is CopilotScope {
  return typeof value === "string" && (COPILOT_SCOPES as readonly string[]).includes(value);
}

export function readCopilotScope(raw: string | undefined): CopilotScopeState {
  if (raw === undefined || raw === "") return { kind: "requested", scope: "today" };
  if (isCopilotScope(raw)) return { kind: "requested", scope: raw };
  return { kind: "unsupported", requested: raw };
}
