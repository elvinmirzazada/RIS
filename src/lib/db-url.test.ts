import { describe, expect, it } from "vitest";
import { poolUrl } from "./db-url";

describe("poolUrl", () => {
  it("adds small-pool defaults and keeps what the URL already sets", () => {
    const url = new URL(poolUrl("mysql://u:p@host:4000/db?connectionLimit=7", true));
    expect(url.searchParams.get("connectionLimit")).toBe("7");
    expect(url.searchParams.get("minimumIdle")).toBe("0");
    expect(url.searchParams.get("idleTimeout")).toBe("5");
    expect(url.searchParams.get("ssl")).toBeNull();
    expect(url.host).toBe("host:4000");
  });

  it("leaves the pool alone outside serverless", () => {
    expect(new URL(poolUrl("mysql://u:p@host:4000/db", false)).searchParams.has("connectionLimit")).toBe(false);
  });

  it("passes a missing or unparsable value through", () => {
    expect(poolUrl(undefined, true)).toBe("");
    expect(poolUrl("not a url", true)).toBe("not a url");
  });

  it("turns sslaccept=strict into the driver's ssl=true", () => {
    expect(new URL(poolUrl("mysql://u:p@host:4000/db?sslaccept=strict")).searchParams.get("ssl")).toBe("true");
    expect(new URL(poolUrl("mysql://u:p@host:4000/db?ssl=true")).searchParams.get("ssl")).toBe("true");
  });
});
