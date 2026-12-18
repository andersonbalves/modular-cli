import { ProgressBar, Stack, TaskList, type TaskItem } from "@modular-cli/tui-components";
import { useTick } from "./use-tick.js";
import type { DemoProps } from "./demo-types.js";

const TOTAL = 10;
const DEFAULT_TICK_MS = 400;

export const ProgressBarDemo = ({ tickMs = DEFAULT_TICK_MS }: Partial<DemoProps>) => {
  const tick = useTick(tickMs);
  return (
    <Stack>
      <ProgressBar value={tick % (TOTAL + 1)} total={TOTAL} label="Baixando" />
      <ProgressBar label="Sem total" />
    </Stack>
  );
};

const FLOW = ["Instalar dependências", "Compilar", "Testar"] as const;

/** The flow tasks advance with the tick; the last two show the other statuses. */
export const taskItemsAt = (tick: number): readonly TaskItem[] => {
  const active = tick % (FLOW.length + 2);
  return [
    ...FLOW.map((text, index): TaskItem => ({
      text,
      status: index < active ? "done" : index === active ? "running" : "pending",
    })),
    { text: "Verificar estilo", status: "failed" },
    { text: "Notificar a equipe", status: "skipped" },
  ];
};

export const TaskListDemo = ({ tickMs = DEFAULT_TICK_MS }: Partial<DemoProps>) => (
  <TaskList items={taskItemsAt(useTick(tickMs))} />
);
