export interface SkillEntry {
  readonly id: string;
  readonly summary: string;
  readonly installed: boolean;
}

export const BUILTIN_SKILLS: readonly SkillEntry[] = [
  { id: "fcis-review", summary: "Revisão de arquitetura Flow-First FCIS", installed: true },
  { id: "openspec-flow", summary: "Fluxo orientado a especificações OpenSpec", installed: false },
];

export const findSkill = (name: string): SkillEntry | undefined =>
  BUILTIN_SKILLS.find((skill) => skill.id === name);
