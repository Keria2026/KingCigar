import { describe, expect, it } from "bun:test";
import { createApiClient } from "./index";

describe("createApiClient", () => {
  it("builds a typed openapi-fetch client", () => {
    const client = createApiClient("http://localhost:8082");
    expect(typeof client.GET).toBe("function");
    expect(typeof client.POST).toBe("function");
  });
});
