import { beforeEach, describe, expect, it } from "vitest";
import { forgetFavorites, parseFavorites, setFavorite, toggleFavorite } from "@/lib/favorites";
import { drives } from "@/data/drives";
import { matches } from "@/components/roadmuse/Drives";

describe("favorite drives", () => {
  beforeEach(() => {
    window.localStorage.clear();
    forgetFavorites();
  });

  it("are still there when the visitor returns", () => {
    setFavorite("stelvio");
    setFavorite("amalfi");
    forgetFavorites(); // a new visit reads from the browser again
    expect(parseFavorites(window.localStorage.getItem("rm.favorites.1"))).toEqual([
      "amalfi",
      "stelvio",
    ]);
    const shown = drives
      .filter((d) => matches(d, "favorites", ["amalfi", "stelvio"]))
      .map((d) => d.id);
    expect(shown.sort()).toEqual(["amalfi", "stelvio"]);
  });

  it("a second tap on the heart removes the drive", () => {
    expect(toggleFavorite(["verdon"], "verdon")).toEqual([]);
    expect(toggleFavorite([], "verdon")).toEqual(["verdon"]);
  });

  it("damaged storage counts as no favorites", () => {
    expect(parseFavorites("{oops")).toEqual([]);
    expect(parseFavorites('{"a":1}')).toEqual([]);
    expect(parseFavorites('["a","a",5]')).toEqual(["a"]);
  });
});
