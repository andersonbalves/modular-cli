import { Badge, Row, Text } from "@modular-cli/tui-components";

export const Estado = ({ ativa }: { ativa: boolean }) => (
  <Row>
    <Text>sincronizacao</Text>
    <Badge kind={ativa ? "success" : "neutral"}>{ativa ? "ativa" : "pausada"}</Badge>
  </Row>
);
