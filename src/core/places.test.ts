import { describe, expect, it } from "vitest";
import {
  editionGroups,
  groupLabel,
  looksLikeAddress,
  parseLatLon,
  resolvePlace,
  type Place,
} from "./places";

const columbus: Place = {
  name: "Columbus, Ohio",
  years: [1891, 1921, 1922],
  center: [-83, 39.96],
};

describe("editionGroups", () => {
  it("keeps a survey published over two years together", () => {
    expect(editionGroups([1922, 1891, 1921, 1922])).toEqual([[1891], [1921, 1922]]);
    expect(groupLabel([1921, 1922])).toBe("1921–22");
    expect(groupLabel([1891])).toBe("1891");
  });
});

describe("resolvePlace", () => {
  it.each(["Columbus", "columbus, oh", "COLUMBUS OHIO", "Columbus, Ohio", "colum"])(
    "%s finds Columbus",
    (q) => expect(resolvePlace(q, [columbus])).toBe(columbus),
  );
  it.each(["Chicago", "co", "", "New Columbus"])("%s finds nothing", (q) =>
    expect(resolvePlace(q, [columbus])).toBeNull(),
  );
});

describe("looksLikeAddress", () => {
  it("needs a house number", () => {
    expect(looksLikeAddress("1 S High St, Columbus")).toBe(true);
    expect(looksLikeAddress("Columbus")).toBe(false);
  });
});

describe("parseLatLon", () => {
  it("reads latitude, longitude as [lon, lat]", () => {
    expect(parseLatLon("39.96216, -83.0007")).toEqual([-83.0007, 39.96216]);
  });
  it.each(["1 S High St, Columbus", "39.9", "95, -83", "39.9, -183", "Columbus"])(
    "rejects %s",
    (q) => expect(parseLatLon(q)).toBeNull(),
  );
});
