/** Scenarios with this step reset the shared Devin stub, so only one of them runs at a time. */
export const SERIAL_STEP = "o registro de requisições do stub Devin está vazio";

interface Scenario {
  readonly steps: readonly { readonly text: string }[];
}

const resetsSharedState = ({ steps }: Scenario): boolean =>
  steps.some(({ text }) => text === SERIAL_STEP);

export const canRunAlongside = (next: Scenario, running: readonly Scenario[]): boolean =>
  !resetsSharedState(next) || !running.some(resetsSharedState);
