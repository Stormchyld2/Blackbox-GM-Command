import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/svelte";
import App from "../App.svelte";
import { FORMS } from "../lib/forms";
import { RECORD_COVERAGE } from "../lib/encounterRecord";

describe("blank printable forms", () => {
  it("covers every blank form in the GM aids", () => {
    expect(FORMS.map((f) => f.aid).sort()).toEqual(["GM-02", "GM-04 section 6", "GM-05", "GM-06", "GM-06", "GM-07", "GM-08", "GM-09", "GM-10"].sort());
  });

  it("encounter record columns match the verified rules columns", () => {
    const f = FORMS.find((x) => x.id === "encounter-record")!;
    if (f.kind.type !== "table") throw new Error("table expected");
    expect(f.kind.columns).toEqual(Object.keys(RECORD_COVERAGE));
  });

  it("shows a form from the nav, with copies", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("nav-forms"));
    expect(screen.getAllByTestId("form-page")).toHaveLength(1);
    await fireEvent.change(screen.getByTestId("form-select"), { target: { value: "npc-card" } });
    expect(screen.getByText("Motive / boundary / leverage")).toBeTruthy();
    await fireEvent.input(screen.getByTestId("form-copies"), { target: { value: "3" } });
    expect(screen.getAllByTestId("form-page")).toHaveLength(3);
  });
});
