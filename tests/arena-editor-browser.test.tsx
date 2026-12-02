import { readFileSync } from "node:fs";
import { chromium, type Browser } from "@playwright/test";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import PythonEditor from "../src/components/python-editor";
import { Arena } from "../src/components/arena";

const preferences = vi.hoisted(() => ({ plain: false, wordWrap: false, fontSize: 15 }));
vi.mock("../src/components/use-editor-preferences", () => ({
  useEditorPreferences: () => ({ preferences, unavailable: false }),
}));
vi.mock("next/dynamic", () => ({ default: () => PythonEditor }));
vi.mock("monaco-editor", () => ({}));
vi.mock("@monaco-editor/react", () => ({
  loader: { config: () => {} },
  default: ({ height, value, options }: { height: string; value: string; options: { ariaLabel: string } }) =>
    <textarea aria-label={options.ariaLabel} defaultValue={value} style={{ height, display: "block", width: "100%" }}/>,
}));

let browser: Browser;
beforeAll(async () => { browser = await chromium.launch(); });
afterAll(async () => { await browser?.close(); });

it.each([320, 1280].flatMap(width => [false, true].map(plain => ({ width, plain }))))(
  "puts Submit next after the draft at $width px (plain=$plain)",
  async ({ width, plain }) => {
    preferences.plain = plain;
    const page = await browser.newPage({ viewport: { width, height: 800 } });
    try {
      const content = renderToStaticMarkup(<Arena initial={{
        id: "arena", status: "active", deadline: "2026-11-06T12:05:00Z", serverTime: "2026-11-06T12:00:00Z",
        player: { username: "player", rating: 800 }, opponent: { username: "opponent", rating: 800 },
        problem: { title: "Signal", statement: "Read the signal.", signature: "def solve():", difficulty: "easy", constraints: "None", examples: [] },
        progress: { passed: 0, total: 3 },
      }}/>);
      await page.setContent(`<style>${readFileSync("src/app/globals.css", "utf8")}</style>${content}`);
      const editor = page.getByRole("textbox", { name: "Python solution" });
      const submit = page.getByRole("button", { name: "Submit solution" });
      const settings = page.getByText("Editor settings and tools", { exact: true });
      const keyboardHelp = page.getByText(plain ? "Plain editor tools and keyboard help" : "Advanced editor keyboard help");
      const shortcuts = page.getByText("Draft and submission shortcuts");
      const wrap = page.getByRole("button", { name: "Wrap long lines" });
      expect(await wrap.isVisible()).toBe(false);
      await editor.focus();
      await page.keyboard.press("Tab");
      expect(await submit.evaluate(el => el === document.activeElement)).toBe(true);
      const draftBounds = (await editor.boundingBox())!;
      expect((await submit.boundingBox())!.y - draftBounds.y - draftBounds.height).toBeLessThan(160);
      for (const summary of [settings, keyboardHelp, shortcuts]) {
        await summary.focus();
        await page.keyboard.press("Enter");
        expect(await summary.evaluate(el => (el.parentElement as HTMLDetailsElement).open)).toBe(true);
      }
      expect(await wrap.isVisible()).toBe(true);
      const guidance = [
        [wrap, /Long lines stay on one visual line/],
        [page.getByRole("button", { name: "Increase solution text size" }), /Text size: 12 to 24px/],
        [page.getByRole("button", { name: plain ? "Use advanced editor" : "Use plain text editor" }), /syntax highlighting/],
        [page.getByRole("button", { name: "Download solution (.py)" }), /current draft as solution.py/],
        [page.getByRole("button", { name: "Copy solution" }), /clipboard permission/],
        [page.getByRole("button", { name: "Reset to starter code" }), /already matches the starter code/],
      ] as const;
      for (const [button, text] of guidance) {
        const id = (await button.getAttribute("aria-describedby"))!;
        const help = page.locator(`[id="${id}"]`);
        expect(await help.isVisible()).toBe(true);
        expect(await help.innerText()).toMatch(text);
      }
      if (plain) expect(await page.getByRole("button", { name: "Indent", exact: true }).isVisible()).toBe(true);
      expect(await page.locator("#submit-shortcut").isVisible()).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    } finally { await page.close(); }
  },
);
