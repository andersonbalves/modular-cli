import { sdkErrors, type CliError } from "@modular-cli/sdk";
import { Component, type ReactNode } from "react";
import { Text } from "../data-display/data-display.js";
import { Panel } from "../layout/layout.js";

export interface AddonErrorBoundaryProps {
  /** Id of the Addon whose view this boundary wraps; it goes into the reported error. */
  readonly addonId: string;
  /** Receives `INTERNAL/UNEXPECTED_FAILURE` for the render error; the host decides what to do with it. */
  readonly onError?: (error: CliError) => void;
  /** The Addon view to protect. */
  readonly children?: ReactNode;
}

interface State {
  readonly failed: boolean;
}

const ErrorPanel = ({ addonId }: { readonly addonId: string }) => (
  <Panel title={`Falha no addon "${addonId}"`} tone="status.error">
    <Text>A tela do addon encontrou um erro inesperado e foi encerrada.</Text>
    <Text tone="text.secondary">Execute novamente com --verbose e reporte o problema.</Text>
  </Panel>
);

/** Keeps an addon view's render error from crashing the host (REQ-TUI-06). */
export class AddonErrorBoundary extends Component<AddonErrorBoundaryProps, State> {
  override state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  override componentDidCatch(error: unknown): void {
    this.props.onError?.(sdkErrors.unexpectedFailure(this.props.addonId, error));
  }

  override render(): ReactNode {
    return this.state.failed ? <ErrorPanel addonId={this.props.addonId} /> : this.props.children;
  }
}
