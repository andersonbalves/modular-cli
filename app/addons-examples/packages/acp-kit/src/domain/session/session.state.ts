/** Session phases and the permission queue (REQ-AGENT-06, 07, 08). Pure: effects are returned, never run. */

export type SessionPhase =
  | "starting"
  | "authenticating"
  | "ready"
  | "turn"
  | "cancelling"
  | "exited";

export type SessionEvent =
  | { readonly type: "initialized"; readonly authRequired: boolean }
  | { readonly type: "authenticated" }
  | { readonly type: "authFailed" }
  /** The user submitted a prompt; `midTurn` says the agent accepts prompts while a turn runs. */
  | { readonly type: "submit"; readonly midTurn?: boolean }
  /** `esc` during a turn. */
  | { readonly type: "interrupt" }
  | { readonly type: "turnEnded" }
  | { readonly type: "exited" };

export type SessionEffect =
  | "sendPrompt"
  | "sendCancel"
  /** Answer every pending permission request as cancelled. */
  | "cancelPermissions";

export interface PhaseStep {
  readonly phase: SessionPhase;
  readonly effects: readonly SessionEffect[];
}

const stay = (phase: SessionPhase): PhaseStep => ({ phase, effects: [] });

/** The next phase and the effects the shell must run. Events that make no sense in a phase change nothing. */
export const nextPhase = (phase: SessionPhase, event: SessionEvent): PhaseStep => {
  if (phase === "exited") return stay(phase);
  switch (event.type) {
    case "exited":
      return stay("exited");
    case "initialized":
      return phase === "starting"
        ? stay(event.authRequired ? "authenticating" : "ready")
        : stay(phase);
    case "authenticated":
      return phase === "authenticating" ? stay("ready") : stay(phase);
    case "authFailed":
      return stay(phase);
    case "submit":
      if (phase === "ready") return { phase: "turn", effects: ["sendPrompt"] };
      if (phase === "turn" && event.midTurn === true) return { phase, effects: ["sendPrompt"] };
      return stay(phase);
    case "interrupt":
      // The phase is the guard: `session/cancel` leaves only from `turn`, so it goes out once per turn.
      return phase === "turn"
        ? { phase: "cancelling", effects: ["sendCancel", "cancelPermissions"] }
        : stay(phase);
    case "turnEnded":
      return phase === "turn" || phase === "cancelling" ? stay("ready") : stay(phase);
  }
};

/** Whether a permission request that arrives in `phase` is answered as cancelled without being shown. */
export const autoCancelsPermissions = (phase: SessionPhase): boolean =>
  phase === "cancelling" || phase === "exited";

/** Requests waiting for an answer, oldest first. Only the first is visible. */
export type PermissionQueue<T> = readonly T[];

export const emptyQueue = <T>(): PermissionQueue<T> => [];

export const enqueue = <T>(queue: PermissionQueue<T>, request: T): PermissionQueue<T> => [
  ...queue,
  request,
];

/** The request on screen, if any. */
export const visible = <T>(queue: PermissionQueue<T>): T | undefined => queue[0];

/** The queue after the visible request was answered. */
export const answered = <T>(queue: PermissionQueue<T>): PermissionQueue<T> => queue.slice(1);

/** Splits the queue for a cancel: every pending request must be answered as cancelled, and none remains. */
export const cancelAll = <T>(
  queue: PermissionQueue<T>,
): { queue: PermissionQueue<T>; cancelled: readonly T[] } => ({
  queue: [],
  cancelled: queue,
});
