export interface Skill {
  readonly id: string;
  readonly tags: readonly string[];
}

// Devolve uma cópia nova; o original nunca muda.
export const comTag = (skill: Skill, tag: string): Skill => ({
  ...skill,
  tags: [...skill.tags, tag],
});
