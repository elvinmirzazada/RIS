import { describe, expect, it } from "vitest";
import { APP_TIME_ZONE, currentMonth, dayRange, formatDate, formatDateTime, monthRange, toIsoWithOffset } from "./time";

const hours = (r: { gte?: Date; lt?: Date }) => (r.lt!.getTime() - r.gte!.getTime()) / 3_600_000;

describe("time (default zone)", () => {
  it("defaults to Europe/Tallinn", () => {
    expect(APP_TIME_ZONE).toBe("Europe/Tallinn");
  });
  it("ordinary winter day", () => {
    const r = dayRange("2027-01-15", "2027-01-15");
    expect(r.gte!.toISOString()).toBe("2027-01-14T22:00:00.000Z");
    expect(r.lt!.toISOString()).toBe("2027-01-15T22:00:00.000Z");
  });
  it("summer day uses +03:00", () => {
    expect(dayRange("2027-07-01").gte!.toISOString()).toBe("2027-06-30T21:00:00.000Z");
  });
  it("spring clock change day is 23 hours", () => {
    const r = dayRange("2027-03-28", "2027-03-28");
    expect(hours(r)).toBe(23);
    expect(r.gte!.toISOString()).toBe("2027-03-27T22:00:00.000Z");
  });
  it("autumn clock change day is 25 hours", () => {
    const r = dayRange("2027-10-31", "2027-10-31");
    expect(hours(r)).toBe(25);
    expect(r.gte!.toISOString()).toBe("2027-10-30T21:00:00.000Z");
  });
  it("to is inclusive across several days and year end", () => {
    const r = dayRange("2027-12-30", "2027-12-31");
    expect(r.lt!.toISOString()).toBe("2027-12-31T22:00:00.000Z");
    expect(hours(r)).toBe(48);
    expect(dayRange(undefined, "2027-12-31").lt!.toISOString()).toBe("2027-12-31T22:00:00.000Z");
  });
  it("drops invalid or missing bounds", () => {
    expect(dayRange()).toEqual({});
    expect(dayRange("nope", "2027-02-30")).toEqual({});
    expect(Object.keys(dayRange("2027-01-01", "bad"))).toEqual(["gte"]);
  });
  it("month ranges, including December and clock changes", () => {
    expect(monthRange("2027-12").gte.toISOString()).toBe("2027-11-30T22:00:00.000Z");
    expect(monthRange("2027-12").lt.toISOString()).toBe("2027-12-31T22:00:00.000Z");
    expect(monthRange("2027-03").lt.toISOString()).toBe("2027-03-31T21:00:00.000Z");
    expect((monthRange("2027-10").lt.getTime() - monthRange("2027-10").gte.getTime()) / 3_600_000).toBe(31 * 24 + 1);
  });
  it("throws on invalid months", () => {
    for (const bad of ["2027-13", "2027-00", "2027-1", "abc", ""]) expect(() => monthRange(bad)).toThrow(/Invalid month/);
  });
  it("formats a known instant", () => {
    const d = new Date("2027-03-03T12:05:00Z");
    expect(formatDateTime(d)).toBe("3 Mar 2027, 14:05");
    expect(formatDate(d)).toBe("3 Mar 2027");
    expect(formatDate(new Date("2027-09-09T12:00:00Z"))).toBe("9 Sep 2027");
    expect(formatDateTime(new Date("2027-01-01T22:30:00Z"))).toBe("2 Jan 2027, 00:30");
  });
  it("formats ISO with offset", () => {
    expect(toIsoWithOffset(new Date("2027-03-03T12:05:07.123Z"))).toBe("2027-03-03T14:05:07.123+02:00");
    expect(toIsoWithOffset(new Date("2027-07-03T12:05:07Z"))).toBe("2027-07-03T15:05:07.000+03:00");
  });
  it("currentMonth looks like YYYY-MM", () => {
    expect(currentMonth()).toMatch(/^\d{4}-(0[1-9]|1[0-2])$/);
  });
});
