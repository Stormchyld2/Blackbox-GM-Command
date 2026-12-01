import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { tick } from "svelte";
import App from "../App.svelte";
import { campaign, parseCampaignFile } from "../lib/campaign.svelte";
import { exportImages, imageIds, imageProblem, imageUrl, importImages, MAX_IMAGE_BYTES, MAX_IMAGES_PER_HANDOUT } from "../lib/handoutImages";
import { nav } from "../lib/nav.svelte";
import { ui } from "../lib/ui.svelte";

// A 1x1 transparent PNG.
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const png = (name = "map.png") => new File([Uint8Array.from(atob(PNG), (c) => c.charCodeAt(0))], name, { type: "image/png" });

beforeEach(() => {
  campaign.replace(null);
  ui.closeAll();
  nav.go("campaign");
  nav.campaignSection = "handouts";
});

const openHandouts = async () => {
  render(App);
  await fireEvent.click(screen.getByTestId("section-handouts"));
  await fireEvent.click(screen.getByTestId("add-handout"));
  await tick();
};
const pick = async (files: File[]) => fireEvent.change(screen.getByTestId("handout-image-input"), { target: { files } });

describe("handout image rules", () => {
  it("accepts plain raster images only, with a size limit", () => {
    expect(imageProblem({ name: "a.png", type: "image/png", size: 10 })).toBeNull();
    expect(imageProblem({ name: "a.svg", type: "image/svg+xml", size: 10 })).toContain("not a PNG");
    expect(imageProblem({ name: "a.pdf", type: "application/pdf", size: 10 })).toContain("not a PNG");
    expect(imageProblem({ name: "big.png", type: "image/png", size: MAX_IMAGE_BYTES + 1 })).toContain("larger than");
    expect(imageProblem({ name: "e.png", type: "image/png", size: 0 })).toContain("empty");
    expect(imageIds("a, b,,c")).toEqual(["a", "b", "c"]);
  });
  it("skips invalid images from a campaign file", async () => {
    const n = await importImages({
      ok1: { name: "a.png", type: "image/png", data: PNG },
      bad1: { name: "x.svg", type: "image/svg+xml", data: PNG },
      bad2: { name: "x.png", type: "image/png", data: "not base64 !!" },
      "bad/id": { name: "x.png", type: "image/png", data: PNG },
      bad3: "nope",
    });
    expect(n).toBe(1);
    expect(await imageUrl("ok1")).toBeTruthy();
    expect(await imageUrl("bad1")).toBeNull();
  });
});

describe("handout images in the app", () => {
  it("adds, shows, counts and removes an image", async () => {
    await openHandouts();
    await pick([png("map.png")]);
    await waitFor(() => expect(screen.getAllByTestId("handout-image")).toHaveLength(1));
    const h = campaign.value.handouts[0];
    expect(imageIds(h.images)).toHaveLength(1);
    expect(screen.getByAltText("map.png")).toBeTruthy();
    expect(screen.getByTestId("handout-row").textContent).toContain("1 image");
    await fireEvent.click(screen.getByLabelText("View map.png"));
    expect(screen.getByTestId("handout-image-big")).toBeTruthy();
    await fireEvent.keyDown(document.activeElement ?? window, { key: "Escape" });
    const confirmation = vi.spyOn(window, "confirm").mockReturnValue(true);
    try { await fireEvent.click(screen.getByTestId("handout-image-remove")); } finally { confirmation.mockRestore(); }
    await waitFor(() => expect(screen.queryAllByTestId("handout-image")).toHaveLength(0));
    expect(campaign.value.handouts[0].images).toBe("");
    expect(await imageUrl(imageIds(h.images)[0])).toBeTruthy();
    campaign.undoRemoval();
    expect(imageIds(campaign.value.handouts[0].images)).toHaveLength(1);
  });

  it("refuses a file that is not an image and keeps the handout unchanged", async () => {
    await openHandouts();
    await pick([new File(["<svg/>"], "x.svg", { type: "image/svg+xml" })]);
    await waitFor(() => expect(screen.getByTestId("handout-image-error").textContent).toContain("not a PNG"));
    expect(campaign.value.handouts[0].images).toBe("");
  });

  it("holds at most the per-handout limit", async () => {
    await openHandouts();
    await pick(Array.from({ length: MAX_IMAGES_PER_HANDOUT + 2 }, (_, i) => png(`m${i}.png`)));
    await waitFor(() => expect(screen.getByTestId("handout-image-error").textContent).toContain(`at most ${MAX_IMAGES_PER_HANDOUT}`));
    expect(imageIds(campaign.value.handouts[0].images)).toHaveLength(MAX_IMAGES_PER_HANDOUT);
  });

  it("a campaign export embeds the images and an import restores them; removing the handout retains recoverable images", async () => {
    await openHandouts();
    await pick([png("map.png")]);
    await waitFor(() => expect(screen.getAllByTestId("handout-image")).toHaveLength(1));
    const [id] = imageIds(campaign.value.handouts[0].images);
    const file = campaign.toJson(await exportImages(campaign.handoutImageIds()));
    expect(JSON.parse(file).images[id].type).toBe("image/png");
    expect(JSON.parse(file).images[id].data).toBe(PNG);
    // A file with no images stays as before.
    expect(JSON.parse(campaign.toJson({})).images).toBeUndefined();
    const parsed = parseCampaignFile(file);
    expect(imageIds(parsed.campaign.handouts[0].images)).toEqual([id]);
    campaign.remove("handouts", campaign.value.handouts[0].id);
    expect(await imageUrl(id)).toBeTruthy();
    campaign.undoRemoval();
    expect(campaign.value.handouts[0].images).toBe(id);
    expect(await importImages(parsed.images)).toBe(1);
    expect(await imageUrl(id)).toBeTruthy();
  });

  it("refuses campaign import if the required persistent backup cannot be made", async () => {
    campaign.update({ name: "With maps" });
    campaign.add("handouts", { title: "Harbor chart", images: "chart-1" });
    const file = new File([campaign.toJson({ "chart-1": { name: "chart.png", type: "image/png", data: PNG } })], "c.blackbox-campaign.json", { type: "application/json" });
    campaign.replace(null);
    nav.go("campaign");
    nav.campaignSection = "overview";
    render(App);
    const confirmation = vi.spyOn(window, "confirm").mockReturnValue(true);
    try {
      await fireEvent.change(screen.getByTestId("campaign-import-input"), { target: { files: [file] } });
      await waitFor(() => expect(screen.getByTestId("campaign-message").textContent).toContain("Backup storage unavailable"));
      expect(campaign.value.handouts).toHaveLength(0);
    } finally { confirmation.mockRestore(); }
  });
});
