import { describe, expect, it } from "vitest";
import { campaignPrintHtml, PRINTABLE_COLLECTIONS } from "../lib/campaignPrint";
import { blankItem, COLLECTION_BY_KEY } from "../lib/collections";
describe("campaign printing", () => {
  for (const key of PRINTABLE_COLLECTIONS) {
    it("prints " + key + " with a privacy warning", () => {
      const item = blankItem(COLLECTION_BY_KEY[key], "one");
      const html = campaignPrintHtml("Test <campaign>", key, [item]);
      expect(html).toContain("GM COPY");
      expect(html).toContain("Test &lt;campaign&gt;");
      expect(html).toContain(COLLECTION_BY_KEY[key].title);
    });
  }
  it("includes handout image data but rejects unsafe markup", () => {
    const item = blankItem(COLLECTION_BY_KEY.handouts, "one", {title:"<script>bad</script>",images:"img1,img2"});
    const html = campaignPrintHtml("Test", "handouts", [item], {img1:{type:"image/png",data:"AAAA",name:"Picture"},img2:{type:"image/svg+xml",data:"AAAA"}});
    expect(html).toContain("data:image/png;base64,AAAA");
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("data:image/svg");
  });
});
