import fs from "node:fs";
const features = JSON.parse(
  fs.readFileSync(new URL("../src/features.json", import.meta.url), "utf8"),
);
const labels = {
  implemented: "已实现（见验收说明）",
  partial: "部分实现",
  pending: "未实现",
  excluded: "不适用",
};
const rows = [
  "# 逐项功能覆盖表",
  "",
  "以官方当前完整版功能为目标，重复出现在多个入口的同一能力合并为一行。实现状态与平台验收状态分开记录。",
  "",
  "来源与差异说明见 [参考研究](REFERENCE.md)，测试证据见 [验证记录](VALIDATION.md)。",
  "",
  "| ID | 能力 | 实现状态 | 范围与缺口 |",
  "| --- | --- | --- | --- |",
];
const seen = new Set();
for (const feature of features) {
  if (seen.has(feature.id) || !labels[feature.status])
    throw new Error(`Invalid feature: ${feature.id}`);
  seen.add(feature.id);
  rows.push(
    `| ${feature.id} | ${feature.name} | ${labels[feature.status]} | ${feature.note} |`,
  );
}
rows.push(
  "",
  "本表由 `src/features.json` 生成。运行 `node scripts/features.mjs` 同步，不以导航入口存在作为完成证据。",
  "每项测试与待验收条件见 [逐项测试映射](TEST-COVERAGE.md)。",
  "",
);
fs.writeFileSync(
  new URL("../docs/FEATURES.md", import.meta.url),
  rows.join("\n"),
);
const coverage = [
  "# 逐项测试映射",
  "",
  "每项独立列出证据。同一底层测试可以覆盖多个入口，但不等于逐项完成原生验收。无测试的能力明确留空，未实现项不以占位界面测试宣称通过。",
  "",
  "具体执行结果及 CI 版本见 [验证记录](VALIDATION.md)。本表与功能状态共同来自 `src/features.json`。",
  "",
  "| ID | 自动化测试证据 | 验收范围与缺口 |",
  "| --- | --- | --- |",
];
for (const feature of features) {
  if (!Array.isArray(feature.tests) || !feature.acceptance)
    throw new Error(`Missing validation: ${feature.id}`);
  const evidence = feature.tests.map(({ file, name }) => {
    const source = fs
      .readFileSync(new URL(`../${file}`, import.meta.url), "utf8")
      .split("\n");
    const line = source.findIndex((text) => text.includes(name));
    if (line < 0) throw new Error(`Missing test: ${file}: ${name}`);
    return `[\`${name}\`](../${file}#L${line + 1})`;
  });
  coverage.push(
    `| ${feature.id} | ${evidence.join("<br>") || "无专项测试"} | ${feature.acceptance} |`,
  );
}
fs.writeFileSync(
  new URL("../docs/TEST-COVERAGE.md", import.meta.url),
  coverage.join("\n") + "\n",
);
