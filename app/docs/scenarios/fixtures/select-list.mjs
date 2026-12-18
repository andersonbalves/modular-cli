import { createRequire } from "node:module";

const packageEntry = process.argv[2];
const requireFromPackage = createRequire(packageEntry);
const { createElement: h } = requireFromPackage("react");
const { render } = await import(requireFromPackage.resolve("ink"));
const { SelectList } = await import(packageEntry);

const items = [
  { label: "Skills", value: "skills" },
  { label: "Devin", value: "devin" },
];

let selected;
const app = render(
  h(SelectList, {
    items,
    onSelect(value) {
      selected = value;
      app.unmount();
    },
  }),
);
await app.waitUntilExit();
console.log(`Selecionado: ${selected}`);
