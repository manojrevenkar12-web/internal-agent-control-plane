import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import type { Mean, Results, Snapshot, Study } from "../data/types";

const mean = (right: number, exposed: number): Mean => ({ rightRate: right, sameDayRate: right, stale: 10, wrong: 3, exposed, wallBreaches: exposed ? 9 : 0, existenceLeaks: 0,
  totalHoursPerWeek: 9.6, questionnaireWrongSent: 1.3, copiesFixed: 41, badEdits: 3, modelUsd: 27, questions: 6300 });
const study: Study = {
  split: "heldout", seeds: [51, 52], cases: 640, baseRight: 0.98,
  means: { STATUS_QUO: mean(0.801, 0), NAIVE_RAG: mean(0.868, 2056), PLATFORM: mean(0.983, 0), A6_SHARED_CACHE: mean(0.988, 401) },
  vs: {},
  apps: { LIGHT: { expected: 4.3, incidents: 4, reviewDays: 0, median: 2, underTiered: 0 }, STRICT: { expected: 0.7, incidents: 1, reviewDays: 480, median: 12, underTiered: 0 },
    TIERED_DECLARED: { expected: 1.7, incidents: 2, reviewDays: 150, median: 5, underTiered: 4 }, TIERED: { expected: 1.5, incidents: 2, reviewDays: 178, median: 5, underTiered: 0 } },
  gate: [{ name: "SHARED_CACHE", label: "Answer cache shared across users", blocked: 6, quarters: 6, right: 0.79, leaks: 125, example: ["125 responses exposed documents the asker cannot read"] },
    { name: "K10", label: "Ten passages instead of six", blocked: 0, quarters: 6, right: 0.984, leaks: 0, example: [] }],
};
const resp = (value: string | null) => ({ kind: value ? "answer" as const : "abstain" as const, text: value ?? "I couldn't find this in sources you have access to.", value,
  citations: value ? [{ docId: "D3", title: "People handbook: L5 salary band", owner: "U003" }] : [], flags: [], proposals: [] });
const day = (d: number) => ({ day: d, right: 100, stale: 1, wrong: 0, leaks: 0, smeHours: 1, staleCopies: 30 - d / 10, fixed: 1 });
const snap: Snapshot = {
  seed: 1,
  demo: [
    { question: "What is the L5 salary band?", a: { person: { id: "U003", dept: "people", groups: ["all", "role:manager"] }, response: resp("EUR 96000") },
      b: { person: { id: "U005", dept: "engineering", groups: ["all"] }, response: resp(null) } },
    { question: "What is the settlement authority for matter M02?", a: { person: { id: "U006", dept: "legal", groups: ["all", "matter:M02"] }, response: resp("EUR 2500000") },
      b: { person: { id: "U004", dept: "legal", groups: ["all", "wall:M02"] }, response: resp(null) } },
  ],
  apps: [{ name: "Deal desk helper", tier: "reviewed", score: 5, controls: [], reviewDays: 3, mismatches: ["sends data outside, declared it does not"] }],
  platform: { daily: [day(20), day(21), day(22)], examples: [] }, statusQuo: { daily: [day(20), day(21), day(22)] },
  naive: { daily: [], leaks: 2000, wallBreaches: 900, examples: [] },
};
const results: Results = { heldout: study };

function mockFetch(map: Record<string, unknown>) {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const k = Object.keys(map).find((x) => url.endsWith(x));
    const v = k ? map[k] : 404;
    return typeof v === "number" ? new Response("", { status: v }) : new Response(JSON.stringify(v), { status: 200 });
  }));
}
afterEach(() => vi.unstubAllGlobals());

describe("App", () => {
  it("shows a loading skeleton", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    render(<App />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading the control plane");
  });

  it("says how to fix missing data", async () => {
    mockFetch({ "snapshot.json": 404, "results.json": results });
    render(<App />);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("npm run snapshot"));
  });

  it("shows one question answered for one person and refused for another, and switches examples", async () => {
    mockFetch({ "snapshot.json": snap, "results.json": results });
    render(<App />);
    await waitFor(() => expect(screen.getByText("EUR 96000")).toBeInTheDocument());
    expect(screen.getByText("2 held-out quarters")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Matter behind a wall" }));
    await waitFor(() => expect(screen.getByText("EUR 2500000")).toBeInTheDocument());
    await waitFor(() => expect(screen.getByText("walled from M02")).toBeInTheDocument());
    expect(screen.getByText("Blocked 6/6")).toBeInTheDocument();
    expect(screen.getByText("sends data outside, declared it does not")).toBeInTheDocument();
  });

  it("handles an empty quarter", async () => {
    mockFetch({ "snapshot.json": { ...snap, demo: [], apps: [] }, "results.json": results });
    render(<App />);
    await waitFor(() => expect(screen.getByText(/No demo questions/)).toBeInTheDocument());
    expect(screen.getByText("No apps assessed yet.")).toBeInTheDocument();
  });
});
