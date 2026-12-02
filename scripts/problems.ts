import { readFile, stat } from "node:fs/promises";
import { Pool } from "pg";
import { createJudge, JudgeUnavailableError } from "../src/lib/judge";
import { parseProblemDraft, ProblemValidationError, validateAndPublish } from "../src/lib/problem-pipeline";
import { launchCatalog } from "./launch-problems";
import { expansionCatalog } from "./expansion-problems";

const [mode, ...args] = process.argv.slice(2);
const catalogs = new Map<string, readonly string[]>([
  ["--launch", launchCatalog],
  ["--expansion", expansionCatalog],
]);
const catalog = mode === "validate" && args.length === 1 ? catalogs.get(args[0]) : undefined;
const paths = catalog ? catalog.map(slug => `problems/drafts/${slug}.json`) : args;
if ((!catalog && args.some(arg => catalogs.has(arg))) || !paths.length || (mode !== "validate" && (mode !== "publish" || paths.length !== 1))) {
  throw new Error("Usage: npm run problems -- validate <draft.json> [draft.json ...] | validate --launch | validate --expansion | publish <draft.json>");
}
const url = process.env.JUDGE0_URL;
const languageId = process.env.JUDGE0_PYTHON_LANGUAGE_ID;
if (!url || !languageId) throw new Error("An isolated Judge0 deployment is required");
if (mode === "publish" && !process.env.DATABASE_URL) throw new Error("DATABASE_URL is required to publish");

const pool = mode === "publish" ? new Pool({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000, statement_timeout: 10_000 }) : undefined;
const results = [];

function parseDraftJson(source: string): unknown {
  try {
    return JSON.parse(source);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    throw new ProblemValidationError("Invalid draft JSON");
  }
}

try {
  for (const path of paths) {
    try {
      if ((await stat(path)).size > 4_000_000) throw new ProblemValidationError("Draft exceeds 4 MB");
      const draft = parseProblemDraft(parseDraftJson(await readFile(path, "utf8")));
      let timeouts = 0;
      const judge = createJudge({
        url,
        pythonLanguageId: Number(languageId),
        authToken: process.env.JUDGE0_AUTH_TOKEN,
        cpuLimitSeconds: draft.cpuLimitMs / 1000,
        memoryLimitKb: draft.memoryLimitKb,
        onExecutionStatus: status => { if (status === 5) timeouts++; },
      });
      const result = await validateAndPublish(draft, async request => {
        timeouts = 0;
        const score = await judge(request);
        return { score, timeouts };
      }, pool);
      results.push({ path, result });
    } catch (error) {
      if (paths.length > 1 && error instanceof ProblemValidationError) {
        results.push({ path, error: error.message });
        process.exitCode = 1;
        continue;
      }
      if (!(error instanceof JudgeUnavailableError)) {
        if (paths.length === 1) throw error;
        throw new Error(`Validation failed for ${path}`, { cause: error });
      }
      console.error(`Sandbox validation could not complete for ${path}. No problem was published. Check that your isolated Judge0 deployment is running and reachable, and verify JUDGE0_URL, JUDGE0_PYTHON_LANGUAGE_ID and JUDGE0_AUTH_TOKEN in your environment. Do not run draft solutions on the host. Retry the same command after restoring the sandbox.`);
      process.exitCode = 1;
      break;
    }
  }
  if (paths.length > 1 || results.length) {
    console.log(JSON.stringify(paths.length === 1 ? results[0].result : results, null, 2));
  }
} finally { await pool?.end(); }
