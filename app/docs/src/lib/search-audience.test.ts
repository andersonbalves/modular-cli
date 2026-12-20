import { describe, expect, it } from "vitest";
import { audienceTags } from "./search-audience";

describe("search audiences", () => {
  it("classifies the three guide journeys and keeps shared reference available to all", () => {
    expect(audienceTags("/docs/documentacao/instalacao")).toBe("cli");
    expect(audienceTags("/docs/addons/componentes/select-list")).toBe("addons");
    expect(audienceTags("/docs/arquitetura/host")).toBe("core");
    expect(audienceTags("/docs/referencia")).toEqual(["cli", "addons", "core"]);
  });
});
