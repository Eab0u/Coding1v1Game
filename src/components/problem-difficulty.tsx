import { Badge } from "./ui";

const levels = ["Easy", "Medium", "Hard"];

export function ProblemDifficulty({ difficulty }: { difficulty: string }) {
  const level = levels.findIndex(label => label.toLowerCase() === difficulty) + 1;

  if (!level) return <Badge>Difficulty unavailable</Badge>;

  return <Badge className="problem-difficulty" data-level={level}>
    <span className="problem-difficulty-bars" aria-hidden="true">
      {levels.map((label, index) => <span key={label} data-filled={index < level} />)}
    </span>
    <span className="sr-only">Difficulty: </span>{levels[level - 1]}
  </Badge>;
}
