import {
  Badge,
  DataTable,
  Spinner,
  Stack,
  StatusAlert,
  Text,
  TreeView,
  type TableColumn,
  type TreeNode,
} from "@modular-cli/tui-components";

export const TextDemo = () => (
  <Stack>
    <Text>Primário</Text>
    <Text tone="text.secondary">Secundário</Text>
    <Text tone="text.muted">Discreto</Text>
    <Text tone="accent" bold>
      Destaque em negrito
    </Text>
  </Stack>
);

export const BadgeDemo = () => (
  <Stack>
    <Badge kind="success">pronto</Badge>
    <Badge kind="error">falhou</Badge>
    <Badge kind="warning">atenção</Badge>
    <Badge kind="info">novo</Badge>
    <Badge>neutro</Badge>
  </Stack>
);

export const StatusAlertDemo = () => (
  <Stack>
    <StatusAlert kind="success">Operação concluída.</StatusAlert>
    <StatusAlert kind="error">Não foi possível concluir.</StatusAlert>
    <StatusAlert kind="warning">Há itens pendentes.</StatusAlert>
    <StatusAlert kind="info">Nada a fazer por enquanto.</StatusAlert>
  </Stack>
);

export const SpinnerDemo = () => <Spinner label="Carregando…" />;

const COLUMNS: readonly TableColumn[] = [
  { key: "name", header: "Nome" },
  { key: "role", header: "Papel" },
  { key: "active", header: "Ativo" },
];

const ROWS = [
  { name: "Ana", role: "Autora", active: true },
  { name: "Bruno", role: "Revisor", active: true },
  { name: "Carla", role: "Mantenedora", active: false },
];

export const DataTableDemo = () => <DataTable columns={COLUMNS} rows={ROWS} />;

const NODES: readonly TreeNode[] = [
  {
    label: "app",
    children: [
      { label: "api", children: [{ label: "sdk" }, { label: "tui-components" }] },
      { label: "core" },
    ],
  },
  { label: "docs" },
];

export const TreeViewDemo = () => <TreeView nodes={NODES} />;
