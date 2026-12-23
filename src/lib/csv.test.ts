import { describe, expect, it } from "vitest";
import { streamText, toCsv } from "./csv";

const body = (rows: Parameters<typeof toCsv>[0]) => toCsv(rows).slice(1);

describe("toCsv", () => {
  it("starts with a BOM and ends lines with CRLF", () => {
    const out = toCsv([["a", "b"], ["c", "d"]]);
    expect(out.charCodeAt(0)).toBe(0xfeff);
    expect(out.slice(1)).toBe("a,b\r\nc,d\r\n");
  });
  it("quotes commas, quotes, line breaks and edge spaces", () => {
    expect(body([["a,b", 'say "hi"', "l1\nl2", "l1\r\nl2", " lead", "trail ", "mid dle"]])).toBe(
      '"a,b","say ""hi""","l1\nl2","l1\r\nl2"," lead","trail ",mid dle\r\n',
    );
  });
  it("writes null and undefined as empty and numbers plainly", () => {
    expect(body([[null, undefined, 0, 12, -3, 1.5]])).toBe(",,0,12,-3,1.5\r\n");
  });
  it.each(["=1+1", "+1", "-1", "@SUM(A1)", "\tx", "\rx"])("guards a string starting with %j", (s) => {
    const out = body([[s]]);
    expect(out.startsWith(`'${s}`) || out.startsWith(`"'${s}`)).toBe(true);
  });
  it("guards a negative number string but not a negative number", () => {
    expect(body([["-5", -5]])).toBe("'-5,-5\r\n");
  });
});

describe("streamText", () => {
  it("delivers the same text in several chunks, even with characters outside the BMP", async () => {
    const text = "a,b\n" + "😀é,".repeat(50_000);
    const body = await new Response(streamText(text, 1000)).text();
    expect(body).toBe(text);
  });
});
