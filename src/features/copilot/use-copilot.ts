"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useConsent } from "@/components/providers/consent-provider";
import { useHousehold } from "@/components/providers/household-provider";
import { useLocale } from "@/components/providers/locale-provider";
import type { CopilotScope } from "@/contracts/ai/copilot";
import type { AiFailureCode } from "@/contracts/errors";
import { toPlanHouseholdContext } from "@/domain/household";
import {
  MAX_HISTORY_TURNS,
  readCopilotEnvelope,
  readRetryAfter,
  type CopilotEnvelope,
  type CopilotRefusal,
} from "@/domain/copilot-response";

/**
 * The whole Copilot conversation, in `useState` (Phase 3.7, OD-3.14).
 *
 * Three properties matter more than the features:
 *
 *  1. **Nothing is persisted.** The thread lives in this component's memory. A
 *     reload is a new, empty conversation — there is no `localStorage`, no
 *     `sessionStorage`, no cookie and no server record to fall back on.
 *  2. **Only user turns are sent back.** The visible thread holds assistant turns
 *     too, but the request carries the last six *user* questions as `history`. Text
 *     the app appears to have written is never re-submitted as context (R-67).
 *  3. **A turn is a complete validated document.** `readCopilotEnvelope` is the only
 *     reader; a body that fails the contract becomes a failure state, not a partial
 *     render. There is no streaming and no progressive reveal (OD-3.12).
 */

export type CopilotTurnResult =
  | {
      kind: "answer";
      answer: Extract<CopilotEnvelope, { kind: "answer" }>["answer"];
      evidenceIds: string[];
    }
  | { kind: "refusal"; refusal: CopilotRefusal }
  | {
      kind: "fallback";
      fallback: Extract<CopilotEnvelope, { kind: "fallback" }>["fallback"];
      failureCode: AiFailureCode;
      retryable: boolean;
      evidenceIds: string[];
    }
  | { kind: "failed"; failureCode: AiFailureCode; retryable: boolean };

export interface CopilotTurn {
  id: string;
  role: "user" | "assistant";
  /** The question, on a user turn. */
  text?: string;
  /** The validated result, on an assistant turn. */
  result?: CopilotTurnResult;
}

export interface CopilotRateLimit {
  secondsRemaining: number;
}

let turnCounter = 0;
function nextId(): string {
  turnCounter += 1;
  return `t${turnCounter}`;
}

export function useCopilot({ scope }: { scope: CopilotScope }) {
  const { locale } = useLocale();
  const { snapshot } = useConsent();
  const { status: householdStatus, household, profile } = useHousehold();

  const [turns, setTurns] = useState<CopilotTurn[]>([]);
  const [asking, setAsking] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [rateLimit, setRateLimit] = useState<CopilotRateLimit | null>(null);
  const [failure, setFailure] = useState<{ code: AiFailureCode; retryable: boolean } | null>(null);
  const [lastQuestion, setLastQuestion] = useState<string | null>(null);

  const controller = useRef<AbortController | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      controller.current?.abort();
      controller.current = null;
    };
  }, []);

  // A countdown that only exists while it is needed, and one interval per second.
  useEffect(() => {
    if (!rateLimit || rateLimit.secondsRemaining <= 0) return;
    const timer = window.setTimeout(() => {
      setRateLimit((current) =>
        current === null ? null : { secondsRemaining: Math.max(0, current.secondsRemaining - 1) },
      );
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [rateLimit]);

  const householdFacts =
    householdStatus === "ready" ? toPlanHouseholdContext(household, profile) : null;
  const attachHousehold = snapshot.shareHouseholdContext && householdFacts !== null;

  const ask = useCallback(
    async (question: string, historyOverride?: string[]) => {
      const trimmed = question.trim();
      if (trimmed.length < 2 || asking) return;

      // Six preceding user questions, newest last — and the current one is separate.
      const history =
        historyOverride ??
        turns
          .filter((turn) => turn.role === "user")
          .map((turn) => turn.text ?? "")
          .filter((text) => text.length > 0)
          .slice(-MAX_HISTORY_TURNS);

      const abort = new AbortController();
      controller.current = abort;
      setAsking(true);
      setStopped(false);
      setFailure(null);
      setLastQuestion(trimmed);
      setTurns((current) => [...current, { id: nextId(), role: "user", text: trimmed }]);

      let result: CopilotTurnResult;
      try {
        const response = await fetch("/api/ai/copilot", {
          method: "POST",
          headers: { "content-type": "application/json", accept: "application/json" },
          cache: "no-store",
          signal: abort.signal,
          body: JSON.stringify({
            question: trimmed,
            scope,
            language: locale,
            style: "standard",
            history: history.map((text) => ({ role: "user", text })),
            ...(attachHousehold && householdFacts ? { household: householdFacts } : {}),
          }),
        });

        if (response.status === 429) {
          const seconds = readRetryAfter(response.headers.get("retry-after"));
          const payload: unknown = await response.json().catch(() => null);
          const read = readCopilotEnvelope(payload, scope);
          if (mounted.current) {
            setRateLimit({ secondsRemaining: seconds });
            if (read.kind === "fallback") {
              result = {
                kind: "fallback",
                fallback: read.fallback,
                failureCode: "RATE_LIMITED",
                retryable: true,
                evidenceIds: read.evidenceIds,
              };
            } else {
              result = { kind: "failed", failureCode: "RATE_LIMITED", retryable: true };
            }
          } else {
            return;
          }
        } else {
          const payload: unknown = await response.json().catch(() => null);
          const read = readCopilotEnvelope(payload, scope);
          switch (read.kind) {
            case "answer":
              result = { kind: "answer", answer: read.answer, evidenceIds: read.evidenceIds };
              break;
            case "refusal":
              result = { kind: "refusal", refusal: read.refusal };
              break;
            case "fallback":
              result = {
                kind: "fallback",
                fallback: read.fallback,
                failureCode: read.failureCode,
                retryable: read.retryable,
                evidenceIds: read.evidenceIds,
              };
              break;
            default:
              result = {
                kind: "failed",
                failureCode: read.failureCode,
                retryable: read.retryable,
              };
          }
          if (!response.ok && result.kind !== "failed" && result.kind !== "fallback") {
            result = { kind: "failed", failureCode: "PROVIDER_UNAVAILABLE", retryable: true };
          }
        }
      } catch {
        if (!mounted.current) return;
        // An aborted request is the reader's Stop control, not a failure.
        if (abort.signal.aborted) {
          setAsking(false);
          setStopped(true);
          controller.current = null;
          return;
        }
        result = { kind: "failed", failureCode: "PROVIDER_UNAVAILABLE", retryable: true };
      }

      if (!mounted.current) return;
      setAsking(false);
      controller.current = null;
      if (result.kind === "failed") {
        setFailure({ code: result.failureCode, retryable: result.retryable });
      }
      setTurns((current) => [...current, { id: nextId(), role: "assistant", result }]);
    },
    [asking, attachHousehold, householdFacts, locale, scope, turns],
  );

  /** Ask the last question again, without adding a second user turn for it. */
  const retry = useCallback(() => {
    if (lastQuestion === null) return;
    void (async () => {
      setTurns((current) => current.slice(0, -1));
      await ask(lastQuestion, []);
    })();
  }, [ask, lastQuestion]);

  const stop = useCallback(() => {
    controller.current?.abort();
  }, []);

  const clear = useCallback(() => {
    controller.current?.abort();
    controller.current = null;
    setTurns([]);
    setAsking(false);
    setStopped(false);
    setFailure(null);
    setRateLimit(null);
    setLastQuestion(null);
  }, []);

  /** A reader's own question count, used only for the composer's helper text. */
  const askedCount = turns.filter((turn) => turn.role === "user").length;

  return {
    turns,
    asking,
    stopped,
    failure,
    rateLimit,
    askedCount,
    /** True when a Stop is honest: a request is in flight. */
    canStop: asking,
    ask,
    retry,
    stop,
    clear,
    /** What the disclosure must say: the facts this build actually attaches. */
    householdIncluded: attachHousehold,
  };
}
