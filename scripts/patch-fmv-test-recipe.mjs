import { readFileSync, writeFileSync } from "node:fs";
const path = "packages/shared/src/product-recipe.test.ts";
let text = readFileSync(path, "utf8");
const old = `  it("allows sealed NIB starters", () => {
    expect(productMarkConditions("starter")).toContain("sealed");
    expect(productMarkConditions("starter")).toContain("used");
  });
`;
const neu = `  it("keeps starter marks on opened starter+launcher (excludes sealed)", () => {
    expect(productMarkConditions("starter")).toEqual(DEFAULT_ORACLE_CONDITIONS);
    expect(productMarkConditions("starter")).not.toContain("sealed");
    expect(productMarkConditions("complete_loose")).toEqual(DEFAULT_ORACLE_CONDITIONS);
  });
`;
if (!text.includes(old)) throw new Error("starter mark test not found");
writeFileSync(path, text.replace(old, neu));
console.log("ok", path);
