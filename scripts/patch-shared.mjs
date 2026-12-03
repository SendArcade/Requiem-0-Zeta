import { existsSync } from "node:fs";
console.log("exists", existsSync("packages/shared/src/index.ts"));
