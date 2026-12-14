"use strict";

const fs = require("fs");
const path = require("path");

const RUNTIME_CONFIG_PATH = path.join(__dirname, "..", "runtime", "config.json");
const REPO_CONFIG_PATH = path.join(__dirname, "..", "config.json");
// 노선 데이터도 설정과 같다. 업데이트는 runtime/에 쓰고, 없으면 저장소 사본을 읽는다.
const RUNTIME_LINE_JSON_PATH = path.join(__dirname, "..", "runtime", "line.json");
const REPO_LINE_JSON_PATH = path.join(__dirname, "..", "line.json");

const VALID_WEEKDAYS = new Set(["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]);
const VALID_FALLBACK_MODES = new Set(["any", "preferredOnly"]);

function normalizeTarget(target = {}) {
  const weekdays = Array.isArray(target.weekdays)
    ? target.weekdays.filter((day) => VALID_WEEKDAYS.has(day))
    : [];
  const monitorDates = Array.isArray(target.monitorDates)
    ? [...new Set(target.monitorDates)].sort()
    : [];
  const preferredSeats = Array.isArray(target.seatPreference?.preferredSeats)
    ? target.seatPreference.preferredSeats
    : [];
  const fallbackMode = VALID_FALLBACK_MODES.has(target.seatPreference?.fallbackMode)
    ? target.seatPreference.fallbackMode
    : "any";

  return {
    ...target,
    autoBookEnabled:
      typeof target.autoBookEnabled === "boolean"
        ? target.autoBookEnabled
        : weekdays.length > 0,
    monitorEnabled:
      typeof target.monitorEnabled === "boolean"
        ? target.monitorEnabled
        : monitorDates.length > 0,
    weekdays,
    monitorDates,
    seatPreference: { preferredSeats, fallbackMode },
  };
}

function normalizeConfig(config = {}) {
  return {
    ...config,
    targets: Array.isArray(config.targets)
      ? config.targets.filter(Boolean).map(normalizeTarget)
      : [],
  };
}

function validateTarget(input) {
  const target = normalizeTarget(input);
  const errors = [];

  if (!target.name?.trim()) errors.push("예약 이름이 필요합니다.");
  if (!target.lineTurnUid) errors.push("노선을 선택해주세요.");
  if (!target.onStationUid) errors.push("승차 정류장을 선택해주세요.");
  if (!target.offStationUid) errors.push("하차 정류장을 선택해주세요.");
  if (target.autoBookEnabled && target.weekdays.length === 0) {
    errors.push("자동예약 요일을 하나 이상 선택해주세요.");
  }
  if (target.monitorEnabled && target.monitorDates.length === 0) {
    errors.push("모니터링 날짜를 하나 이상 선택해주세요.");
  }

  return { valid: errors.length === 0, errors, target };
}

function validateConfig(config) {
  const normalized = normalizeConfig(config);
  const targets = normalized.targets.map((target, index) => ({
    index,
    ...validateTarget(target),
  }));
  return {
    valid: targets.every((result) => result.valid),
    targets,
    config: normalized,
  };
}

// 설정 페이지(server.js)는 runtime/config.json에 저장한다. 추적 중인 config.json을
// 덮어쓰면 작업 트리가 항상 dirty가 되어 git pull이 막히기 때문이다.
// 페이지에서 한 번도 저장하지 않아 runtime 사본이 없으면 저장소의 config.json을 쓴다.
function loadConfig({ runtimePath = RUNTIME_CONFIG_PATH, repoPath = REPO_CONFIG_PATH } = {}) {
  for (const candidate of [runtimePath, repoPath]) {
    let raw;
    try {
      raw = fs.readFileSync(candidate, "utf8");
    } catch (error) {
      if (error.code === "ENOENT") continue;
      throw error;
    }
    return JSON.parse(raw);
  }
  throw new Error(`설정 파일을 찾을 수 없습니다: ${runtimePath} 또는 ${repoPath}`);
}

// 지난 빈자리 감지 날짜를 설정 파일에서 지운다. 날짜가 하나도 남지 않으면 빈자리 감지를 꺼서
// "날짜를 하나 이상 고르라"는 검증 오류가 나지 않게 한다. 바뀐 것이 없으면 파일을 건드리지 않는다.
// 설정 페이지와 같은 형식(2칸 들여쓰기 + 줄바꿈)으로 같은 방식(임시 파일 후 rename)으로 쓴다.
function prunePastMonitorDates({ runtimePath = RUNTIME_CONFIG_PATH, today }) {
  let config;
  try {
    config = JSON.parse(fs.readFileSync(runtimePath, "utf8"));
  } catch {
    return { changed: false, removed: 0, disabled: [] };
  }
  let removed = 0;
  const disabled = [];
  for (const target of Array.isArray(config.targets) ? config.targets : []) {
    if (!Array.isArray(target.monitorDates)) continue;
    const future = target.monitorDates.filter((date) => date >= today);
    removed += target.monitorDates.length - future.length;
    if (future.length === target.monitorDates.length) continue;
    target.monitorDates = future;
    if (!future.length && target.monitorEnabled) {
      target.monitorEnabled = false;
      disabled.push(target.name);
    }
  }
  if (!removed) return { changed: false, removed: 0, disabled: [] };
  const temporaryPath = `${runtimePath}.tmp`;
  fs.writeFileSync(temporaryPath, `${JSON.stringify(config, null, 2)}\n`);
  fs.renameSync(temporaryPath, runtimePath);
  return { changed: true, removed, disabled };
}

module.exports = {
  REPO_CONFIG_PATH,
  REPO_LINE_JSON_PATH,
  RUNTIME_CONFIG_PATH,
  RUNTIME_LINE_JSON_PATH,
  loadConfig,
  normalizeConfig,
  prunePastMonitorDates,
  normalizeTarget,
  validateConfig,
  validateTarget,
};
