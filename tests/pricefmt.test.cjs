// 料金の見出し（tools/pricefmt.py）：公式の文にある数字だけを使い、税を決めつけず、読み落としで「最安」を間違えない。
const { execFileSync } = require("child_process");
const out = execFileSync("python3", ["tools/pricefmt_selftest.py"], { encoding: "utf-8" });
if (!/PRICEFMT_OK/.test(out)) { console.error(out); process.exit(1); }
console.log("pricefmt: " + out.trim());
