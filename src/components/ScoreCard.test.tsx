// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { ScoreCard } from "./ScoreCard";
import { hauntingScore } from "@/core/score";
import { DISCLAIMER } from "@/core/disclaimer";

// Component test of the scored state. Inputs are constructed here (labelled
// as test input, not real data); the score comes from the real core function.
describe("ScoreCard", () => {
  const result = hauntingScore([
    {
      id: "t1",
      label: "GASOLINE TANK",
      category: "fuel_storage",
      distanceMeters: 40,
      years: [1905, 1922],
      confidence: 0.9,
      epaMatch: "EPA leaking-tank record nearby",
    },
    {
      id: "t2",
      label: "Print.",
      category: "printing",
      distanceMeters: 120,
      years: [1922],
      confidence: 0.8,
      epaMatch: null,
    },
  ]);

  it("shows the score, its level, every factor and the disclaimer together", () => {
    render(<ScoreCard result={result} state="OH" />);
    const card = screen.getByRole("region", { name: "Haunting Score" });
    expect(within(card).getByText(String(result.score))).toBeInTheDocument();
    const factors = within(card).getByRole("list", { name: "Score factors" });
    expect(within(factors).getAllByRole("listitem")).toHaveLength(result.reasons.length);
    expect(factors).toHaveTextContent("Fuel or oil storage");
    expect(factors).toHaveTextContent("40 m away");
    expect(factors).toHaveTextContent("1905–1922");
    expect(factors).toHaveTextContent("EPA leaking-tank record nearby");
    expect(within(card).getByRole("note")).toHaveTextContent(DISCLAIMER);
  });

  it("shows the disclaimer even with no score", () => {
    render(<ScoreCard result={null} state={null} />);
    const card = screen.getAllByRole("region", { name: "Haunting Score" }).at(-1)!;
    expect(card).toHaveTextContent("No score yet");
    expect(within(card).getByRole("note")).toHaveTextContent(DISCLAIMER);
  });
});
