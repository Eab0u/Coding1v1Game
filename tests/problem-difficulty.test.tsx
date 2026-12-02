import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { ProblemDifficulty } from "../src/components/problem-difficulty";

it.each([
  ["easy", "Easy", 1],
  ["medium", "Medium", 2],
  ["hard", "Hard", 3],
])("displays the %s difficulty in text and bars", (difficulty, label, level) => {
  render(<ProblemDifficulty difficulty={difficulty} />);

  const badge = screen.getByText(label);
  expect(badge).toHaveTextContent(`Difficulty: ${label}`);
  const bars = badge.querySelector(".problem-difficulty-bars");
  expect(bars).toHaveAttribute("aria-hidden", "true");
  expect(bars?.children).toHaveLength(3);
  expect(bars?.querySelectorAll('[data-filled="true"]')).toHaveLength(level);
});

it("shows a neutral label when the saved difficulty is unknown", () => {
  render(<ProblemDifficulty difficulty="unknown" />);

  expect(screen.getByText("Difficulty unavailable")).not.toHaveAttribute("data-level");
});
