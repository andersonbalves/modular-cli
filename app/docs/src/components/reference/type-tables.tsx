import { TypeTable } from "fumadocs-ui/components/type-table";
import { apiIndex } from "../../lib/api-reference";
import {
  typeTableErrorMessage,
  typeTableRows,
  type TypeTableOptions,
  type TypeTableRow,
} from "../../domain/documentation/reference/type-table";

const tableOf = (rows: readonly TypeTableRow[]) => (
  <TypeTable
    type={Object.fromEntries(
      rows.map((row) => [
        row.name,
        {
          type: row.type,
          description: row.description,
          required: row.required,
          ...(row.default === undefined ? {} : { default: row.default }),
          ...(row.link === undefined ? {} : { typeDescriptionLink: row.link }),
        },
      ]),
    )}
  />
);

/** Rows of one export, or an error that fails the build naming it (REQ-GUIDE-03). */
async function rowsOf(packageName: string, name: string, options: TypeTableOptions = {}) {
  const api = (await apiIndex()).find((entry) => entry.name === packageName);
  if (!api) throw new Error(`Tabela de tipos: o pacote "${packageName}" não existe.`);
  const rows = typeTableRows(api, name, options);
  if (rows.isErr()) throw new Error(`${typeTableErrorMessage(rows.error)} (pacote ${packageName})`);
  return rows.value;
}

/** The fields of any public type, from TypeDoc. `kind` picks one member of a union such as `Block`. */
export async function ApiTypeTable({
  package: packageName,
  name,
  kind,
}: {
  package: string;
  name: string;
  kind?: string;
}) {
  return tableOf(await rowsOf(packageName, name, kind === undefined ? {} : { kind }));
}

/** The props of a `tui-components` component, from TypeDoc. */
export async function ComponentProps({ component }: { component: string }) {
  const rows = await rowsOf("tui-components", component);
  return rows.length ? tableOf(rows) : <p>Este componente não recebe props.</p>;
}
