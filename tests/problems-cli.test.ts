// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ validate: vi.fn(), end: vi.fn(), pool: vi.fn() }));
vi.mock("pg", () => ({ Pool: class { constructor() { mocks.pool(); } end = mocks.end; } }));
vi.mock("../src/lib/problem-pipeline", async importOriginal => ({
  ...await importOriginal<typeof import("../src/lib/problem-pipeline")>(),
  validateAndPublish: mocks.validate,
}));
const argv = process.argv;
const exitCode = process.exitCode;
afterEach(() => {
  process.argv = argv;
  process.exitCode = exitCode;
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

async function run(mode: string, ...paths: string[]) {
  vi.resetModules();
  vi.stubEnv("JUDGE0_URL", "https://sandbox.invalid");
  vi.stubEnv("JUDGE0_PYTHON_LANGUAGE_ID", "71");
  vi.stubEnv("JUDGE0_AUTH_TOKEN", "secret-must-not-be-printed");
  vi.stubEnv("DATABASE_URL", "postgres://private-database");
  process.argv = ["node", "scripts/problems.ts", mode, ...(paths[0]?.startsWith("--") ? paths : ["problems/drafts/relay-basin-storage.json", ...paths])];
  await import("../scripts/problems");
}

it.each(["validate", "publish"])("reports sandbox failure safely for %s and releases database resources", async mode => {
  // Import after resetModules so the CLI and fixture use the same error class.
  mocks.validate.mockImplementation(async () => { const judge = await import("../src/lib/judge"); throw new judge.JudgeUnavailableError(); });
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  await run(mode);
  expect(process.exitCode).toBe(1);
  expect(error).toHaveBeenCalledTimes(1);
  const message = error.mock.calls[0][0];
  expect(message).toMatch(/No problem was published/);
  expect(message).toMatch(/isolated Judge0.*JUDGE0_URL.*JUDGE0_PYTHON_LANGUAGE_ID.*JUDGE0_AUTH_TOKEN/);
  expect(message).toMatch(/Do not run draft solutions on the host.*Retry the same command/);
  expect(message).not.toContain("secret-must-not-be-printed");
  expect(message).not.toContain("private-database");
  expect(log).not.toHaveBeenCalled();
  expect(mocks.end).toHaveBeenCalledTimes(mode === "publish" ? 1 : 0);
});

it("keeps unrelated validation failures visible and closes the publication pool", async () => {
  const failure = new Error("Reference disagrees with brute force");
  mocks.validate.mockRejectedValue(failure);
  await expect(run("publish")).rejects.toBe(failure);
  expect(mocks.end).toHaveBeenCalledTimes(1);
});

it("prints successful validation results without failure guidance", async () => {
  mocks.validate.mockResolvedValue({ validated: true });
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  await run("validate");
  expect(JSON.parse(log.mock.calls[0][0])).toEqual({ validated: true });
  expect(error).not.toHaveBeenCalled();
});

const secondDraft = "problems/drafts/relay-balance-window.json";

it("validates exactly the 20 launch drafts in authoring order", async () => {
  mocks.validate.mockResolvedValue({ validated: true });
  const log = vi.spyOn(console, "log").mockImplementation(() => {});

  await run("validate", "--launch");

  const results = JSON.parse(log.mock.calls[0][0]);
  expect(results).toHaveLength(20);
  expect(mocks.validate).toHaveBeenCalledTimes(20);
  expect(results[0].path).toBe(secondDraft);
  expect(results[19].path).toBe("problems/drafts/relay-basin-storage.json");
  expect(results.map(({ path }: { path: string }) => path)).not.toContain("problems/drafts/relay-stable-captures.json");
  expect(mocks.pool).not.toHaveBeenCalled();
});

it("validates the 40 expansion drafts with no database connection", async () => {
  mocks.validate.mockResolvedValue({ validated: true });
  const log = vi.spyOn(console, "log").mockImplementation(() => {});

  await run("validate", "--expansion");

  const results = JSON.parse(log.mock.calls[0][0]);
  expect(results).toHaveLength(40);
  expect(mocks.validate).toHaveBeenCalledTimes(40);
  expect(results[0].path).toBe("problems/drafts/relay-stable-captures.json");
  expect(results[39].path).toBe("problems/drafts/relay-capture-charge.json");
  expect(mocks.pool).not.toHaveBeenCalled();
});

it.each([
  ["publish", "--launch"],
  ["validate", "--launch", secondDraft],
  ["publish", "--expansion"],
  ["validate", "--expansion", secondDraft],
  ["validate", "--launch", "--expansion"],
])(
  "rejects invalid catalog batch arguments for %s",
  async (mode, ...args) => {
    await expect(run(mode, ...args)).rejects.toThrow("Usage:");
    expect(mocks.validate).not.toHaveBeenCalled();
    expect(mocks.pool).not.toHaveBeenCalled();
  },
);

it("stops launch catalog validation when the judge transport refuses the connection", async () => {
  const fetch = vi.fn().mockRejectedValue(new TypeError("fetch failed", {
    cause: Object.assign(new Error("Connection refused"), { code: "ECONNREFUSED" }),
  }));
  vi.stubGlobal("fetch", fetch);
  mocks.validate.mockImplementation(async (...args) => {
    const pipeline = await vi.importActual<typeof import("../src/lib/problem-pipeline")>("../src/lib/problem-pipeline");
    return pipeline.validateAndPublish(args[0], args[1], args[2]);
  });
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  await run("validate", "--launch");
  expect(fetch).toHaveBeenCalledTimes(1);
  const [draft] = mocks.validate.mock.calls[0];
  const [, request] = fetch.mock.calls[0];
  expect(JSON.parse(request.body)).toMatchObject({
    language_id: 71,
    cpu_time_limit: draft.cpuLimitMs / 1000,
    memory_limit: draft.memoryLimitKb,
    enable_network: false,
  });
  expect(process.exitCode).toBe(1);
  expect(mocks.validate).toHaveBeenCalledTimes(1);
  expect(mocks.pool).not.toHaveBeenCalled();
  expect(error).toHaveBeenCalledWith(expect.stringContaining(secondDraft));
  expect(JSON.parse(log.mock.calls[0][0])).toEqual([]);
});

it("validates multiple drafts in order without opening a database connection", async () => {
  mocks.validate.mockResolvedValue({ validated: true });
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  await run("validate", secondDraft);
  expect(mocks.validate.mock.calls.map(([draft]) => draft.slug)).toEqual([
    "relay-basin-storage", "relay-balance-window",
  ]);
  expect(JSON.parse(log.mock.calls[0][0])).toEqual([
    { path: "problems/drafts/relay-basin-storage.json", result: { validated: true } },
    { path: secondDraft, result: { validated: true } },
  ]);
  expect(mocks.pool).not.toHaveBeenCalled();
});

it("reports partial batch results and stops after sandbox failure", async () => {
  mocks.validate.mockResolvedValueOnce({ validated: true }).mockImplementationOnce(async () => {
    const { JudgeUnavailableError } = await import("../src/lib/judge");
    throw new JudgeUnavailableError();
  });
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  await run("validate", secondDraft, "unused.json");
  expect(process.exitCode).toBe(1);
  expect(mocks.validate).toHaveBeenCalledTimes(2);
  expect(error.mock.calls[0][0]).toContain(secondDraft);
  expect(JSON.parse(log.mock.calls[0][0])).toEqual([
    { path: "problems/drafts/relay-basin-storage.json", result: { validated: true } },
  ]);
});

it.each([["--launch", 20], ["--expansion", 40]] as const)(
  "reports draft failures in %s and still validates the rest of the catalog",
  async (flag, count) => {
    mocks.validate.mockImplementationOnce(async () => {
      const { ProblemValidationError } = await import("../src/lib/problem-pipeline");
      throw new ProblemValidationError("Solution validation failed");
    }).mockResolvedValueOnce({ validated: true }).mockImplementationOnce(async () => {
      const { ProblemValidationError } = await import("../src/lib/problem-pipeline");
      throw new ProblemValidationError("Brute force must CPU-timeout on all three runs of every benchmark");
    }).mockResolvedValue({ validated: true });
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    await run("validate", flag);
    expect(process.exitCode).toBe(1);
    expect(mocks.validate).toHaveBeenCalledTimes(count);
    expect(mocks.pool).not.toHaveBeenCalled();
    const results = JSON.parse(log.mock.calls[0][0]);
    expect(results).toHaveLength(count);
    expect(results.slice(0, 3)).toEqual([
      { path: `problems/drafts/${mocks.validate.mock.calls[0][0].slug}.json`, error: "Solution validation failed" },
      { path: `problems/drafts/${mocks.validate.mock.calls[1][0].slug}.json`, result: { validated: true } },
      { path: `problems/drafts/${mocks.validate.mock.calls[2][0].slug}.json`, error: expect.stringContaining("CPU-timeout") },
    ]);
    expect(results.at(-1).result).toEqual({ validated: true });
  },
);

it("rejects a single draft without emitting a batch report", async () => {
  mocks.validate.mockImplementationOnce(async () => {
    const { ProblemValidationError } = await import("../src/lib/problem-pipeline");
    throw new ProblemValidationError("Solution validation failed");
  });
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  await expect(run("validate")).rejects.toThrow("Solution validation failed");
  expect(log).not.toHaveBeenCalled();
});

it("rejects multiple publication paths before opening a database connection", async () => {
  await expect(run("publish", secondDraft)).rejects.toThrow("Usage:");
  expect(mocks.pool).not.toHaveBeenCalled();
  expect(mocks.validate).not.toHaveBeenCalled();
});

it.each(["JUDGE0_URL", "JUDGE0_PYTHON_LANGUAGE_ID"])("blocks publication when %s is missing", async setting => {
  vi.resetModules();
  vi.stubEnv("JUDGE0_URL", "https://sandbox.invalid");
  vi.stubEnv("JUDGE0_PYTHON_LANGUAGE_ID", "71");
  vi.stubEnv("DATABASE_URL", "postgres://private-database");
  vi.stubEnv(setting, undefined);
  process.argv = ["node", "scripts/problems.ts", "publish", secondDraft];

  await expect(import("../scripts/problems")).rejects.toThrow("An isolated Judge0 deployment is required");
  expect(mocks.validate).not.toHaveBeenCalled();
  expect(mocks.pool).not.toHaveBeenCalled();
});
