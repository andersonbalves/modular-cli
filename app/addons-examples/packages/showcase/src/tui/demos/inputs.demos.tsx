import {
  MultiSelectList,
  SelectList,
  Stack,
  Text,
  TextInput,
  type SelectItem,
} from "@modular-cli/tui-components";
import { useState } from "react";
import type { DemoProps } from "./demo-types.js";

const FRUITS: readonly SelectItem<string>[] = [
  { label: "Maçã", value: "maçã", hint: "doce" },
  { label: "Banana", value: "banana" },
  { label: "Caju", value: "caju", hint: "tropical" },
  { label: "Damasco", value: "damasco" },
];

export const SelectListDemo = ({ focused }: Partial<DemoProps>) => {
  const [chosen, setChosen] = useState<string | undefined>(undefined);
  return (
    <Stack>
      <SelectList items={FRUITS} onSelect={setChosen} isFocused={focused === true} />
      <Text tone="text.muted">{chosen ? `Escolhida: ${chosen}` : "Nada escolhido ainda."}</Text>
    </Stack>
  );
};

export const MultiSelectListDemo = ({ focused }: Partial<DemoProps>) => {
  const [chosen, setChosen] = useState<readonly string[] | undefined>(undefined);
  return (
    <Stack>
      <MultiSelectList
        items={FRUITS}
        initialSelected={[1]}
        onSubmit={setChosen}
        isFocused={focused === true}
      />
      <Text tone="text.muted">
        {chosen ? `Confirmadas: ${chosen.join(", ") || "nenhuma"}` : "Nada confirmado ainda."}
      </Text>
    </Stack>
  );
};

export const TextInputDemo = ({ focused }: Partial<DemoProps>) => {
  const [value, setValue] = useState("");
  return (
    <Stack>
      <TextInput placeholder="Digite algo" onChange={setValue} isFocused={focused === true} />
      <Text tone="text.muted">{`Você digitou ${value.length} caracteres.`}</Text>
    </Stack>
  );
};
