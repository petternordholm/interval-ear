// @vitest-environment jsdom

import { createAgent } from "@ui-sdk/vue/agent";
import { cleanup, render, screen, within } from "@testing-library/vue";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import * as audio from "./audio";
import App from "./App.vue";

const COMPACT_QUERY = "(orientation: landscape) and (max-height: 500px)";

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test("Settings shows Up, Down, and Either with the drill", async () => {
  const user = userEvent.setup();
  render(App);

  await user.click(screen.getByRole("button", { name: "Settings" }));
  const dialog = await screen.findByRole("dialog", {
    name: "What to practice",
  });

  const drill = within(dialog).getByRole("radiogroup", { name: "Drill" });
  const direction = within(dialog).getByRole("radiogroup", {
    name: "Direction",
  });
  const intervals = within(dialog).getByRole("group", {
    name: "Intervals in the drill",
  });

  expect(follows(drill, direction)).toBe(true);
  expect(follows(direction, intervals)).toBe(true);
  expect(
    within(direction)
      .getByRole("radio", { name: "Up" })
      .getAttribute("aria-checked"),
  ).toBe("true");
  expect(within(direction).getByRole("radio", { name: "Down" })).toBeTruthy();
  expect(within(direction).getByRole("radio", { name: "Either" })).toBeTruthy();
});

test("the page and Settings keep the same direction", async () => {
  const user = userEvent.setup();
  render(App);

  const page = screen.getByRole("radiogroup", { name: "Direction" });
  expect(checked(page, "Up")).toBe(true);
  await user.click(within(page).getByRole("radio", { name: "Down" }));

  await user.click(screen.getByRole("button", { name: "Settings" }));
  const dialog = await screen.findByRole("dialog", {
    name: "What to practice",
  });
  const settingsDirection = within(dialog).getByRole("radiogroup", {
    name: "Direction",
  });
  expect(checked(settingsDirection, "Down")).toBe(true);

  await user.click(
    within(settingsDirection).getByRole("radio", { name: "Either" }),
  );
  expect(checked(page, "Either")).toBe(true);
  expect(page.closest('[role="dialog"]')).toBeNull();
});

test("a direction change applies to the next note", async () => {
  vi.spyOn(Math, "random").mockReturnValue(0);
  const user = userEvent.setup();
  render(App);

  await user.click(screen.getByRole("button", { name: "Play the first note" }));
  expect(screen.getByText("Above E2")).toBeTruthy();

  await user.click(screen.getByRole("button", { name: "Settings" }));
  const dialog = await screen.findByRole("dialog", {
    name: "What to practice",
  });
  await user.click(within(dialog).getByRole("radio", { name: "Down" }));
  await user.click(within(dialog).getByRole("button", { name: "Done" }));

  expect(screen.getByText("Above E2")).toBeTruthy();

  const neck = screen.getByRole("group", { name: /Bass neck/ });
  await user.click(within(neck).getAllByRole("button")[0]!);
  await user.click(screen.getByRole("button", { name: "Next note" }));
  expect(screen.getByText("Below E2")).toBeTruthy();
});

test("a short settings dialog scrolls inside itself", async () => {
  const user = userEvent.setup();
  render(App);
  await user.click(screen.getByRole("button", { name: "Settings" }));
  const dialog = await screen.findByRole("dialog", {
    name: "What to practice",
  });

  const scroll = dialog.querySelector("[data-slot='scroll']");
  expect(scroll).toBeInstanceOf(HTMLElement);
  const region = scroll as HTMLElement;
  expect(
    region.contains(
      within(dialog).getByRole("heading", { name: "What to practice" }),
    ),
  ).toBe(false);
  expect(
    region.contains(within(dialog).getByRole("button", { name: "Done" })),
  ).toBe(false);
  expect(
    region.contains(
      within(dialog).getByRole("button", { name: "Clear score" }),
    ),
  ).toBe(false);
  expect(
    region.contains(
      within(dialog).getByRole("radiogroup", { name: "Direction" }),
    ),
  ).toBe(true);
});

test("an agent can change direction on the page and in Settings", async () => {
  const agent = createAgent();
  render(App);

  const visible = () =>
    agent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more");

  const expectNamed = () => {
    for (const entry of visible()) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no name`,
      ).toBeTruthy();
    }
  };

  expectNamed();
  expect(visible().map((entry) => entry.label)).toContain("Direction");

  const down = visible()
    .find((entry) => entry.label === "Direction")
    ?.items?.find((item) => item.label === "Down");
  expect(down?.value).toBeTruthy();

  const page = await agent.act({
    steps: [{ ref: "Direction", action: "setValue", args: [down!.value] }],
  });
  expect(page.ok, page.error?.message).toBe(true);
  expect(
    checked(screen.getByRole("radiogroup", { name: "Direction" }), "Down"),
  ).toBe(true);

  const opened = await agent.act({
    steps: [{ ref: "Settings", action: "press" }],
  });
  expect(opened.ok, opened.error?.message).toBe(true);

  const dialog = await screen.findByRole("dialog", {
    name: "What to practice",
  });
  expectNamed();
  expect(visible().map((entry) => entry.label)).toContain("Direction");

  const either = visible()
    .find((entry) => entry.label === "Direction")
    ?.items?.find((item) => item.label === "Either");
  const settings = await agent.act({
    steps: [{ ref: "Direction", action: "setValue", args: [either!.value] }],
  });
  expect(settings.ok, settings.error?.message).toBe(true);
  expect(
    checked(
      within(dialog).getByRole("radiogroup", { name: "Direction" }),
      "Either",
    ),
  ).toBe(true);
  expect(
    checked(
      screen.getAllByRole("radiogroup", { name: "Direction" })[0]!,
      "Either",
    ),
  ).toBe(true);
});

test("a short landscape screen shows the neck and one bar", () => {
  viewport(true);
  render(App);

  expect(screen.queryByRole("heading", { name: "Interval ear" })).toBeNull();
  expect(screen.queryByText(/You see the root/)).toBeNull();
  expect(screen.queryByText(/G is the top string/)).toBeNull();
  expect(screen.queryByText("Other note")).toBeNull();
  expect(screen.queryByRole("radiogroup", { name: "Direction" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Note names" })).toBeNull();
  expect(screen.queryByText("Tap a dot to choose the tone")).toBeNull();

  const neck = screen.getByRole("group", { name: /Bass neck/ });
  for (const dot of within(neck).getAllByRole("button")) {
    expect(dot.textContent?.trim()).toBe("");
  }
  expect(within(neck).getByText("G")).toBeTruthy();
  expect(within(neck).getByText("E")).toBeTruthy();
  expect(within(neck).getByText("0")).toBeTruthy();
  expect(within(neck).getByText("16")).toBeTruthy();

  const bar = screen.getByRole("region", { name: "Practice" });
  expect(
    within(bar).getByText("Find the second note on the bass"),
  ).toBeTruthy();
  expect(within(bar).getByRole("button", { name: "Play" })).toBeTruthy();
  const settings = within(bar).getByRole("button", { name: "Settings" });
  expect(settings.textContent?.trim()).toBe("");

  expect(neck.parentElement?.getAttribute("data-fit")).toBe("width");
  const lane = neck.querySelector(".neck-lane")?.getAttribute("style") ?? "";
  expect(lane).toContain("minmax(0px, 1fr)");
  expect(lane).not.toContain("2.65rem");
});

test("the bar moves from Play to the prompt to the verdict", async () => {
  viewport(true);
  allowSound();
  vi.spyOn(Math, "random").mockReturnValue(0);
  const user = userEvent.setup();
  render(App);

  const bar = () => screen.getByRole("region", { name: "Practice" });
  expect(within(bar()).queryByText(/streak/)).toBeNull();

  await user.click(within(bar()).getByRole("button", { name: "Play" }));
  expect(within(bar()).getByText("Above E2")).toBeTruthy();
  expect(within(bar()).getByRole("button", { name: "Replay" })).toBeTruthy();
  expect(within(bar()).queryByRole("button", { name: "Next" })).toBeNull();
  expect(within(bar()).queryByText(/streak/)).toBeNull();
  expect(within(bar()).queryByText("A2")).toBeNull();
  expect(screen.queryByText("Other note")).toBeNull();

  const neck = screen.getByRole("group", { name: /Bass neck/ });
  await user.click(
    within(neck).getByRole("button", { name: "A 2, G string, fret 2" }),
  );

  const verdict = "A2, a perfect fourth above E2";
  const copy = within(bar()).getByText(verdict);
  expect(copy.getAttribute("data-clamp")).toBe("2");
  const score = within(bar()).getByText("1 streak · 100%");
  expect(follows(copy, score)).toBe(true);
  expect(within(bar()).queryByText(/\d+\/\d+/)).toBeNull();
  expect(within(bar()).getByRole("button", { name: "Replay" })).toBeTruthy();
  expect(within(bar()).getByRole("button", { name: "Next" })).toBeTruthy();
  expect(within(bar()).getByRole("button", { name: "Settings" })).toBeTruthy();

  await user.click(within(bar()).getByRole("button", { name: "Next" }));
  expect(within(bar()).getByText("1 streak · 100%")).toBeTruthy();
  expect(within(bar()).queryByText(verdict)).toBeNull();
  expect(within(bar()).getByRole("button", { name: "Replay" })).toBeTruthy();
  expect(within(bar()).queryByRole("button", { name: "Next" })).toBeNull();
});

test("the prompt pulses while a note sounds and hides the other note", async () => {
  vi.useFakeTimers();
  viewport(true);
  allowSound();
  vi.spyOn(Math, "random").mockReturnValue(0);
  const user = userEvent.setup({
    advanceTimers: vi.advanceTimersByTime,
    delay: null,
  });
  render(App);

  await user.click(screen.getByRole("button", { name: "Play" }));
  const copy = screen.getByText("Above E2");
  expect(copy.hasAttribute("data-live")).toBe(true);

  const neck = screen.getByRole("group", { name: /Bass neck/ });
  const roots = within(neck).getAllByRole("button", { name: /, the root$/ });
  expect(roots.length).toBeGreaterThan(0);
  for (const dot of roots) expect(dot.hasAttribute("data-live")).toBe(true);
  const other = within(neck).getByRole("button", {
    name: "A 2, G string, fret 2",
  });
  expect(other.hasAttribute("data-live")).toBe(false);
  expect(other.getAttribute("data-role")).toBeNull();

  await user.click(other);
  const verdict = screen.getByText("A2, a perfect fourth above E2");
  await vi.advanceTimersByTimeAsync(280);
  const correct = within(neck).getByRole("button", {
    name: "A 2, G string, fret 2, the note that played",
  });
  expect(verdict.hasAttribute("data-live")).toBe(true);
  expect(correct.getAttribute("data-role")).toBe("correct");
  expect(correct.hasAttribute("data-live")).toBe(false);
  await vi.advanceTimersByTimeAsync(1650);
  expect(correct.hasAttribute("data-live")).toBe(true);
  expect(verdict.hasAttribute("data-live")).toBe(true);
  for (const dot of within(neck).getAllByRole("button", {
    name: /, the root$/,
  })) {
    expect(dot.hasAttribute("data-live")).toBe(false);
  }
});

test("a fret tap pulses the bar, and the right frets pulse when that note plays", async () => {
  vi.useFakeTimers();
  viewport(true);
  allowSound();
  vi.spyOn(Math, "random").mockReturnValue(0);
  const user = userEvent.setup({
    advanceTimers: vi.advanceTimersByTime,
    delay: null,
  });
  render(App);

  const neck = screen.getByRole("group", { name: /Bass neck/ });
  await user.click(
    within(neck).getByRole("button", { name: "E 1, E string, open" }),
  );
  const prompt = screen.getByText("Find the second note on the bass");
  expect(prompt.hasAttribute("data-live")).toBe(true);

  await user.click(screen.getByRole("button", { name: "Play" }));
  await user.click(
    within(neck).getByRole("button", { name: "E 1, E string, open" }),
  );
  await vi.advanceTimersByTimeAsync(3000);
  const verdict = screen.getByText(
    "You played E1. The note was A2, a perfect fourth above E2.",
  );
  expect(verdict.hasAttribute("data-live")).toBe(false);

  const correct = () =>
    within(neck).getByRole("button", {
      name: "A 2, G string, fret 2, the note that played",
    });
  await user.click(
    within(neck).getByRole("button", { name: "B 2, G string, fret 4" }),
  );
  expect(verdict.hasAttribute("data-live")).toBe(true);
  expect(correct().hasAttribute("data-live")).toBe(false);

  await user.click(correct());
  expect(verdict.hasAttribute("data-live")).toBe(true);
  expect(correct().hasAttribute("data-live")).toBe(true);
});

test("a browser that cannot play sound shows that in the prompt's place", async () => {
  viewport(true);
  vi.spyOn(Math, "random").mockReturnValue(0);
  const user = userEvent.setup();
  render(App);

  await user.click(screen.getByRole("button", { name: "Play" }));
  const bar = screen.getByRole("region", { name: "Practice" });
  expect(within(bar).getByText("This browser cannot play sound.")).toBeTruthy();
  expect(within(bar).queryByText("Above E2")).toBeNull();
  expect(
    within(bar).queryByText("Find the second note on the bass"),
  ).toBeNull();

  const neck = screen.getByRole("group", { name: /Bass neck/ });
  await user.click(
    within(neck).getByRole("button", { name: "E 1, E string, open" }),
  );
  expect(
    within(bar).getByText(
      "You played E1. The note was A2, a perfect fourth above E2.",
    ),
  ).toBeTruthy();
});

test("neck taps sound before Play, answer a guess, and sound afterward", async () => {
  viewport(true);
  allowSound();
  vi.spyOn(Math, "random").mockReturnValue(0);
  const user = userEvent.setup();
  render(App);

  const neck = screen.getByRole("group", { name: /Bass neck/ });
  await user.click(
    within(neck).getByRole("button", { name: "E 1, E string, open" }),
  );
  expect(screen.getByText("Playing E 1, E string, open")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Play" })).toBeTruthy();

  await user.click(screen.getByRole("button", { name: "Play" }));
  const root = within(neck).getAllByRole("button", { name: /, the root$/ })[0];
  expect(root?.getAttribute("data-role")).toBe("root");
  await user.click(
    within(neck).getByRole("button", { name: "E 1, E string, open" }),
  );
  expect(
    screen.getByText(
      "You played E1. The note was A2, a perfect fourth above E2.",
    ),
  ).toBeTruthy();
  expect(
    within(neck)
      .getByRole("button", { name: /E string, open, your answer/ })
      .getAttribute("data-role"),
  ).toBe("wrong");
  expect(screen.getByText("0 streak · 0%")).toBeTruthy();

  await user.click(
    within(neck).getByRole("button", { name: "B 2, G string, fret 4" }),
  );
  expect(screen.getByText("Playing B 2, G string, fret 4")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Next" })).toBeTruthy();
  expect(screen.getByText("0 streak · 0%")).toBeTruthy();
});

test("Settings on the short screen reaches Up, Down, and Either", async () => {
  viewport(true);
  const user = userEvent.setup();
  render(App);

  await user.click(screen.getByRole("button", { name: "Settings" }));
  const dialog = await screen.findByRole("dialog", {
    name: "What to practice",
  });
  const direction = within(dialog).getByRole("radiogroup", {
    name: "Direction",
  });
  expect(within(direction).getByRole("radio", { name: "Up" })).toBeTruthy();
  expect(within(direction).getByRole("radio", { name: "Down" })).toBeTruthy();
  expect(within(direction).getByRole("radio", { name: "Either" })).toBeTruthy();
  expect(screen.getAllByRole("radiogroup", { name: "Direction" })).toHaveLength(
    1,
  );
});

test("dragging the window short switches to the neck and one bar", async () => {
  const media = viewport(false);
  render(App);
  expect(screen.getByRole("heading", { name: "Interval ear" })).toBeTruthy();

  media.dispatch(true);
  expect(await screen.findByRole("region", { name: "Practice" })).toBeTruthy();
  expect(screen.queryByRole("heading", { name: "Interval ear" })).toBeNull();
  expect(screen.getByRole("button", { name: "Play" })).toBeTruthy();
});

test("a taller screen keeps the page, the long score, and direction", async () => {
  viewport(false);
  const user = userEvent.setup();
  render(App);

  expect(screen.getByRole("heading", { name: "Interval ear" })).toBeTruthy();
  expect(screen.getByText("No notes yet")).toBeTruthy();
  expect(screen.getByText(/You see the root/)).toBeTruthy();
  expect(screen.getByRole("radiogroup", { name: "Direction" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Note names" })).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Play the first note" }),
  ).toBeTruthy();
  expect(screen.queryByRole("region", { name: "Practice" })).toBeNull();

  await user.click(screen.getByRole("button", { name: "Play the first note" }));
  const neck = screen.getByRole("group", { name: /Bass neck/ });
  expect(within(neck).getAllByRole("button")[0]?.textContent?.trim()).not.toBe(
    "",
  );
  await user.click(within(neck).getAllByRole("button")[0]!);
  expect(screen.getByText(/\d+ streak · \d+\/\d+ · \d+%/)).toBeTruthy();
  expect(screen.getByRole("button", { name: "Next note" })).toBeTruthy();
});

function viewport(matches: boolean) {
  const listeners = new Set<(event: MediaQueryListEvent) => void>();
  const list = {
    matches,
    media: COMPACT_QUERY,
    addEventListener(
      _type: string,
      listener: (event: MediaQueryListEvent) => void,
    ) {
      listeners.add(listener);
    },
    removeEventListener(
      _type: string,
      listener: (event: MediaQueryListEvent) => void,
    ) {
      listeners.delete(listener);
    },
    dispatch(next: boolean) {
      list.matches = next;
      const event = {
        matches: next,
        media: COMPACT_QUERY,
      } as MediaQueryListEvent;
      for (const listener of listeners) listener(event);
    },
  };
  vi.stubGlobal("matchMedia", (query: string) => {
    if (query === COMPACT_QUERY) return list;
    return {
      matches: false,
      media: query,
      addEventListener() {},
      removeEventListener() {},
    };
  });
  return list;
}

function allowSound() {
  vi.spyOn(audio, "canPlay").mockReturnValue(true);
  vi.spyOn(audio, "stopNotes").mockImplementation(() => {});
  vi.spyOn(audio, "scheduleNote").mockImplementation(() => {});
  vi.spyOn(audio, "audioContext").mockReturnValue({
    currentTime: 0,
  } as AudioContext);
}

function checked(group: HTMLElement, name: string): boolean {
  return (
    within(group).getByRole("radio", { name }).getAttribute("aria-checked") ===
    "true"
  );
}

function follows(earlier: HTMLElement, later: HTMLElement): boolean {
  return (
    (earlier.compareDocumentPosition(later) &
      Node.DOCUMENT_POSITION_FOLLOWING) !==
    0
  );
}
