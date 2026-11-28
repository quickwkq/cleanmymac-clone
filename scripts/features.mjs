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
  "",
);
fs.writeFileSync(
  new URL("../docs/FEATURES.md", import.meta.url),
  rows.join("\n"),
);
