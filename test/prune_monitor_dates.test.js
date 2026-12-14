const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const { prunePastMonitorDates } = require("../lib/config");

function writeConfig(targets) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "miri-prune-"));
  const runtimePath = path.join(dir, "config.json");
  const text = `${JSON.stringify({ targets }, null, 2)}\n`;
  fs.writeFileSync(runtimePath, text);
  return { runtimePath, text };
}

test("지난 날짜만 지우고 남은 날짜와 다른 설정은 그대로 둔다", () => {
  const { runtimePath } = writeConfig([
    { name: "출근", autoBookEnabled: true, weekdays: ["MON"], monitorEnabled: true, monitorDates: ["2026-12-10", "2026-12-14", "2026-12-20"] },
  ]);

  const result = prunePastMonitorDates({ runtimePath, today: "2026-12-14" });
  const saved = JSON.parse(fs.readFileSync(runtimePath, "utf8"));

  assert.deepEqual(result, { changed: true, removed: 1, disabled: [] });
  assert.deepEqual(saved.targets[0].monitorDates, ["2026-12-14", "2026-12-20"]);
  assert.equal(saved.targets[0].monitorEnabled, true);
  assert.deepEqual(saved.targets[0].weekdays, ["MON"]);
  assert.ok(fs.readFileSync(runtimePath, "utf8").endsWith("}\n"));
});

test("날짜가 하나도 안 남으면 빈자리 감지를 끈다", () => {
  const { runtimePath } = writeConfig([
    { name: "출근", monitorEnabled: true, monitorDates: ["2026-10-06", "2026-10-07"] },
  ]);

  const result = prunePastMonitorDates({ runtimePath, today: "2026-12-14" });
  const saved = JSON.parse(fs.readFileSync(runtimePath, "utf8"));

  assert.deepEqual(result, { changed: true, removed: 2, disabled: ["출근"] });
  assert.deepEqual(saved.targets[0].monitorDates, []);
  assert.equal(saved.targets[0].monitorEnabled, false);
});

test("지울 날짜가 없거나 설정 파일이 없으면 파일을 건드리지 않는다", () => {
  const { runtimePath, text } = writeConfig([
    { name: "출근", monitorEnabled: true, monitorDates: ["2026-12-20"] },
  ]);
  const before = fs.statSync(runtimePath).mtimeMs;

  assert.equal(prunePastMonitorDates({ runtimePath, today: "2026-12-14" }).changed, false);
  assert.equal(fs.readFileSync(runtimePath, "utf8"), text);
  assert.equal(fs.statSync(runtimePath).mtimeMs, before);
  assert.equal(prunePastMonitorDates({ runtimePath: `${runtimePath}.missing`, today: "2026-12-14" }).changed, false);
});
