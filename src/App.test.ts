// @vitest-environment jsdom

import { createAgent } from "@ui-sdk/vue/agent";
import { cleanup, render, screen, within } from "@testing-library/vue";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import App from "./App.vue";

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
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
