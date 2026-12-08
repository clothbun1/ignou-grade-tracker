"use strict";

const STORAGE_KEY = "ignou_degree_tracker_v1";

const DEFAULT_RULES = {
  UG: { assignmentMin: 35, teeMin: 35, practicalMin: 40, aggregateMin: 40 },
  PG: { assignmentMin: 40, teeMin: 40, practicalMin: 50, aggregateMin: 40 },
};

function createId(prefix) {
  return prefix + "_" + Math.random().toString(36).slice(2, 9);
}

function createEmptyCourse(overrides) {
  return Object.assign(
    {
      id: createId("crs"),
      code: "",
      credits: 4,
      mode: "theory_30_70", // theory_30_70 | practical_100 | theory_practical | custom_assign_tee
      assignObtained: "",
      assignMax: 100,
      teeObtained: "",
      teeMax: 100,
      practicalObtained: "",
      practicalMax: 100,
      weightAssign: 30,
      weightTee: 70,
      weightPractical: 0,
      assignmentSubmitted: false,
      gradeCardStatus: "Not Completed", // Completed | Not Completed
      showOverride: false,
      overrideAssignMin: "",
      overrideTeeMin: "",
      overridePracticalMin: "",
      overrideAggMin: "",
    },
    overrides || {}
  );
}

function createSampleState() {
  return {
    version: 1,
    isSample: true,
    programLevel: "UG",
    targetPct: 60,
    overrides: {
      assignMin: "",
      teeMin: "",
      practicalMin: "",
      aggMin: "",
    },
    cycle: {
      name: "June TEE Cycle",
      assignmentDate: "",
      examFormDate: "",
      reRegDate: "",
    },
    semesters: [
      {
        id: createId("sem"),
        name: "Semester 1 (Sample)",
        courses: [
          createEmptyCourse({
            code: "BEVAE-181",
            credits: 4,
            mode: "theory_30_70",
            assignObtained: 80,
            assignMax: 100,
            teeObtained: 60,
            teeMax: 100,
            assignmentSubmitted: true,
            gradeCardStatus: "Completed",
          }),
          createEmptyCourse({
            code: "BHDAE-182",
            credits: 4,
            mode: "theory_30_70",
            assignObtained: 78,
            assignMax: 100,
            teeObtained: "",
            teeMax: 50,
            assignmentSubmitted: true,
            gradeCardStatus: "Not Completed",
          }),
        ],
      },
    ],
  };
}

function createBlankState() {
  return {
    version: 1,
    isSample: false,
    programLevel: "UG",
    targetPct: 60,
    overrides: {
      assignMin: "",
      teeMin: "",
      practicalMin: "",
      aggMin: "",
    },
    cycle: {
      name: "June TEE Cycle",
      assignmentDate: "",
      examFormDate: "",
      reRegDate: "",
    },
    semesters: [
      {
        id: createId("sem"),
        name: "Semester 1",
        courses: [createEmptyCourse()],
      },
    ],
  };
}

function toNum(val) {
  if (val === "" || val === null || val === undefined) return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function minRequiredRaw(maxMarks, minPct) {
  if (!maxMarks || maxMarks <= 0) return 0;
  return Math.ceil((maxMarks * minPct) / 100);
}

function getEffectiveRules(state, course) {
  const base = DEFAULT_RULES[state.programLevel === "PG" ? "PG" : "UG"];
  const g = state.overrides || {};
  const assignMin =
    toNum(course.overrideAssignMin) ?? toNum(g.assignMin) ?? base.assignmentMin;
  const teeMin =
    toNum(course.overrideTeeMin) ?? toNum(g.teeMin) ?? base.teeMin;
  const practicalMin =
    toNum(course.overridePracticalMin) ?? toNum(g.practicalMin) ?? base.practicalMin;
  const aggMin =
    toNum(course.overrideAggMin) ?? toNum(g.aggMin) ?? base.aggregateMin;

  return { assignMin, teeMin, practicalMin, aggMin };
}

function getCourseWeights(course) {
  if (course.mode === "practical_100") {
    return { assign: 0, tee: 0, practical: 100, usesAssign: false, usesTee: false, usesPractical: true };
  }
  if (course.mode === "theory_practical") {
    const a = toNum(course.weightAssign) ?? 25;
    const t = toNum(course.weightTee) ?? 50;
    const p = toNum(course.weightPractical) ?? 25;
    return { assign: a, tee: t, practical: p, usesAssign: a > 0, usesTee: t > 0, usesPractical: p > 0 };
  }
  if (course.mode === "custom_assign_tee") {
    const a = toNum(course.weightAssign) ?? 25;
    const t = toNum(course.weightTee) ?? 75;
    return { assign: a, tee: t, practical: 0, usesAssign: a > 0, usesTee: t > 0, usesPractical: false };
  }
  return { assign: 30, tee: 70, practical: 0, usesAssign: true, usesTee: true, usesPractical: false };
}

function evaluateComponent(obtained, maxMarks, minPct) {
  if (obtained === null || maxMarks === null || maxMarks <= 0) {
    return { entered: false, valid: true, pct: null, requiredRaw: minRequiredRaw(maxMarks, minPct), pass: null };
  }
  if (obtained < 0 || obtained > maxMarks) {
    return { entered: true, valid: false, pct: null, requiredRaw: minRequiredRaw(maxMarks, minPct), pass: false };
  }
  const requiredRaw = minRequiredRaw(maxMarks, minPct);
  const pct = (obtained / maxMarks) * 100;
  return {
    entered: true,
    valid: true,
    pct: round2(pct),
    requiredRaw,
    pass: obtained >= requiredRaw,
  };
}

function evaluateCourse(state, course) {
  const rules = getEffectiveRules(state, course);
  const weights = getCourseWeights(course);
  const weightSum = weights.assign + weights.tee + weights.practical;

  const assignObt = toNum(course.assignObtained);
  const assignMax = toNum(course.assignMax) ?? 100;
  const teeObt = toNum(course.teeObtained);
  const teeMax = toNum(course.teeMax) ?? 100;
  const pracObt = toNum(course.practicalObtained);
  const pracMax = toNum(course.practicalMax) ?? 100;

  const assignEval = weights.usesAssign
    ? evaluateComponent(assignObt, assignMax, rules.assignMin)
    : { entered: true, valid: true, pct: 0, requiredRaw: 0, pass: true, skipped: true };

  const teeEval = weights.usesTee
    ? evaluateComponent(teeObt, teeMax, rules.teeMin)
    : { entered: true, valid: true, pct: 0, requiredRaw: 0, pass: true, skipped: true };

  const pracEval = weights.usesPractical
    ? evaluateComponent(pracObt, pracMax, rules.practicalMin)
    : { entered: true, valid: true, pct: 0, requiredRaw: 0, pass: true, skipped: true };

  const allEntered =
    (!weights.usesAssign || assignEval.entered) &&
    (!weights.usesTee || teeEval.entered) &&
    (!weights.usesPractical || pracEval.entered);

  const allValid =
    assignEval.valid && teeEval.valid && pracEval.valid && Math.abs(weightSum - 100) < 0.01;

  let weightedPct = null;
  let status = "PENDING"; // PASS | FAIL_COMPONENT | FAIL_AGGREGATE | PENDING | INVALID
  let reason = "";

  if (!allValid) {
    status = "INVALID";
    reason = Math.abs(weightSum - 100) >= 0.01
      ? "Component weights must total 100%."
      : "Check that obtained marks do not exceed max marks.";
  } else if (allEntered) {
    const rawTotal =
      (weights.usesAssign ? (assignEval.pct * weights.assign) / 100 : 0) +
      (weights.usesTee ? (teeEval.pct * weights.tee) / 100 : 0) +
      (weights.usesPractical ? (pracEval.pct * weights.practical) / 100 : 0);

    weightedPct = round2(rawTotal);

    const failedParts = [];
    if (weights.usesAssign && !assignEval.pass) failedParts.push("Assignment");
    if (weights.usesTee && !teeEval.pass) failedParts.push("TEE");
    if (weights.usesPractical && !pracEval.pass) failedParts.push("Practical");

    if (failedParts.length > 0) {
      status = "FAIL_COMPONENT";
      reason = "Failed in " + failedParts.join(" & ") + " (components checked separately).";
    } else if (weightedPct < rules.aggMin) {
      status = "FAIL_AGGREGATE";
      reason = "Overall weighted score is below " + rules.aggMin + "%.";
    } else {
      status = "PASS";
      reason = "All components and aggregate passed.";
    }
  } else {
    const failedSoFar = [];
    if (weights.usesAssign && assignEval.entered && !assignEval.pass) failedSoFar.push("Assignment");
    if (weights.usesTee && teeEval.entered && !teeEval.pass) failedSoFar.push("TEE");
    if (weights.usesPractical && pracEval.entered && !pracEval.pass) failedSoFar.push("Practical");
    if (failedSoFar.length > 0) {
      reason = failedSoFar.join(" & ") + " below minimum pass marks.";
    }
  }

  // "What do I need in TEE?" helper when assignment is entered and TEE is pending (2-part theory courses)
  let teeHelper = null;
  if (
    allValid &&
    weights.usesAssign &&
    weights.usesTee &&
    !weights.usesPractical &&
    assignEval.entered &&
    !teeEval.entered &&
    teeMax > 0
  ) {
    const assignContrib = (assignEval.pct * weights.assign) / 100;
    const minTeePassRaw = minRequiredRaw(teeMax, rules.teeMin);
    const neededPctForAgg = ((rules.aggMin - assignContrib) / weights.tee) * 100;
    const rawForAgg = Math.max(minTeePassRaw, Math.ceil((neededPctForAgg * teeMax) / 100));

    const targetPct = Math.min(95, Math.max(40, toNum(state.targetPct) ?? 60));
    const neededPctForTarget = ((targetPct - assignContrib) / weights.tee) * 100;
    const rawForTarget = Math.max(minTeePassRaw, Math.ceil((neededPctForTarget * teeMax) / 100));

    teeHelper = {
      teeMax,
      minPassRaw: rawForAgg,
      targetPct,
      targetRaw: rawForTarget,
      targetReachable: rawForTarget <= teeMax,
      maxPossiblePct: round2(assignContrib + weights.tee),
    };
  }

  return {
    rules,
    weights,
    assignEval,
    teeEval,
    pracEval,
    weightedPct,
    status,
    reason,
    teeHelper,
  };
}

function getDivisionLabel(pct) {
  if (pct === null) return { text: "No graded courses", cls: "badge-neutral" };
  if (pct >= 60) return { text: "First Division", cls: "badge-pass" };
  if (pct >= 50) return { text: "Second Division", cls: "badge-warn" };
  if (pct >= 40) return { text: "Third Division", cls: "badge-warn" };
  return { text: "Below 40%", cls: "badge-fail" };
}

function summarizeDegree(state) {
  let totalPlannedCredits = 0;
  let earnedCredits = 0;
  let gradedCredits = 0;
  let weightedSum = 0;
  let totalCourses = 0;
  let passedCount = 0;
  let actionNeededCount = 0;
  let pendingCount = 0;
  let failedInGraded = 0;

  for (const sem of state.semesters) {
    for (const course of sem.courses) {
      totalCourses += 1;
      const credits = Math.max(0, toNum(course.credits) ?? 0);
      totalPlannedCredits += credits;

      const evalRes = evaluateCourse(state, course);

      if (evalRes.status === "PASS") {
        passedCount += 1;
        earnedCredits += credits;
      } else if (evalRes.status === "FAIL_COMPONENT" || evalRes.status === "FAIL_AGGREGATE" || evalRes.status === "INVALID") {
        actionNeededCount += 1;
      } else {
        pendingCount += 1;
        if (course.gradeCardStatus === "Completed") {
          earnedCredits += credits;
        }
      }

      if (evalRes.weightedPct !== null && credits > 0) {
        gradedCredits += credits;
        weightedSum += evalRes.weightedPct * credits;
        if (evalRes.status !== "PASS") {
          failedInGraded += 1;
        }
      }
    }
  }

  const overallPct = gradedCredits > 0 ? round2(weightedSum / gradedCredits) : null;
  return {
    totalPlannedCredits,
    earnedCredits,
    gradedCredits,
    overallPct,
    division: getDivisionLabel(overallPct),
    totalCourses,
    passedCount,
    actionNeededCount,
    pendingCount,
    failedInGraded,
  };
}

function computeCountdown(dateStr) {
  if (!dateStr) return { text: "Set date", cls: "countdown-pill" };
  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const parts = dateStr.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return { text: "Set date", cls: "countdown-pill" };
  const targetUtc = Date.UTC(parts[0], parts[1] - 1, parts[2]);
  const diffDays = Math.round((targetUtc - todayUtc) / 86400000);

  if (diffDays === 0) return { text: "Today", cls: "countdown-pill countdown-soon" };
  if (diffDays > 0 && diffDays <= 7) return { text: diffDays + "d left", cls: "countdown-pill countdown-soon" };
  if (diffDays > 7) return { text: diffDays + "d left", cls: "countdown-pill countdown-ok" };
  return { text: Math.abs(diffDays) + "d ago", cls: "countdown-pill countdown-past" };
}

// Browser UI Controller
(function initApp() {
  if (typeof document === "undefined") return;

  let state = loadState();
  let toastTimer = null;

  const els = {
    overallPct: document.getElementById("overall-pct"),
    divisionBadge: document.getElementById("division-badge"),
    gradedMeta: document.getElementById("graded-meta"),
    creditsSummary: document.getElementById("credits-summary"),
    courseCounts: document.getElementById("course-counts"),
    creditsProgress: document.getElementById("credits-progress"),
    statusBreakdown: document.getElementById("status-breakdown"),
    activeRulesLabel: document.getElementById("active-rules-label"),
    activeRulesDetail: document.getElementById("active-rules-detail"),
    levelUg: document.getElementById("level-ug"),
    levelPg: document.getElementById("level-pg"),
    targetPct: document.getElementById("target-pct"),
    overrideAssign: document.getElementById("override-assign"),
    overrideTee: document.getElementById("override-tee"),
    overridePractical: document.getElementById("override-practical"),
    overrideAgg: document.getElementById("override-agg"),
    cycleSelect: document.getElementById("cycle-select"),
    dateAssignment: document.getElementById("date-assignment"),
    dateExamform: document.getElementById("date-examform"),
    dateRereg: document.getElementById("date-rereg"),
    countdownAssignment: document.getElementById("countdown-assignment"),
    countdownExamform: document.getElementById("countdown-examform"),
    countdownRereg: document.getElementById("countdown-rereg"),
    semestersContainer: document.getElementById("semesters-container"),
    addSemesterBtn: document.getElementById("add-semester-btn"),
    exportBtn: document.getElementById("export-btn"),
    importInput: document.getElementById("import-input"),
    clearBtn: document.getElementById("clear-btn"),
    sampleBanner: document.getElementById("sample-banner"),
    dismissSampleBtn: document.getElementById("dismiss-sample-btn"),
    statusToast: document.getElementById("status-toast"),
  };

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createSampleState();
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.semesters)) return createSampleState();
      return parsed;
    } catch (_) {
      return createSampleState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {
      showToast("Storage is full. Export a JSON backup so you do not lose data.");
    }
  }

  function showToast(msg) {
    els.statusToast.textContent = msg;
    els.statusToast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.statusToast.hidden = true;
    }, 3500);
  }

  function syncSettingsInputs() {
    els.levelUg.classList.toggle("active", state.programLevel !== "PG");
    els.levelPg.classList.toggle("active", state.programLevel === "PG");

    const base = DEFAULT_RULES[state.programLevel === "PG" ? "PG" : "UG"];
    els.overrideAssign.placeholder = "Default: " + base.assignmentMin + "%";
    els.overrideTee.placeholder = "Default: " + base.teeMin + "%";
    els.overridePractical.placeholder = "Default: " + base.practicalMin + "%";
    els.overrideAgg.placeholder = "Default: " + base.aggregateMin + "%";

    els.targetPct.value = state.targetPct ?? 60;
    els.overrideAssign.value = state.overrides?.assignMin ?? "";
    els.overrideTee.value = state.overrides?.teeMin ?? "";
    els.overridePractical.value = state.overrides?.practicalMin ?? "";
    els.overrideAgg.value = state.overrides?.aggMin ?? "";

    els.cycleSelect.value = state.cycle?.name || "June TEE Cycle";
    els.dateAssignment.value = state.cycle?.assignmentDate || "";
    els.dateExamform.value = state.cycle?.examFormDate || "";
    els.dateRereg.value = state.cycle?.reRegDate || "";

    els.sampleBanner.hidden = !state.isSample;
  }

  function renderSummary() {
    const sum = summarizeDegree(state);
    els.overallPct.textContent = sum.overallPct !== null ? sum.overallPct.toFixed(2) + "%" : "--%";
    els.divisionBadge.textContent = sum.division.text;
    els.divisionBadge.className = "badge " + sum.division.cls;

    if (sum.gradedCredits > 0) {
      els.gradedMeta.textContent =
        "Based on " +
        sum.gradedCredits +
        " graded credits" +
        (sum.failedInGraded > 0 ? " (includes " + sum.failedInGraded + " course needing re-exam)" : ".");
    } else {
      els.gradedMeta.textContent = "Enter marks below to calculate across graded credits.";
    }

    els.creditsSummary.textContent = sum.earnedCredits + " / " + sum.totalPlannedCredits;
    els.courseCounts.textContent = sum.totalCourses + (sum.totalCourses === 1 ? " course" : " courses");
    const pctFill =
      sum.totalPlannedCredits > 0
        ? Math.min(100, Math.round((sum.earnedCredits / sum.totalPlannedCredits) * 100))
        : 0;
    els.creditsProgress.style.width = pctFill + "%";
    els.statusBreakdown.textContent =
      "Passed: " +
      sum.passedCount +
      " · Action Needed: " +
      sum.actionNeededCount +
      " · Pending: " +
      sum.pendingCount;

    const rules = getEffectiveRules(state, {});
    const isCustom =
      toNum(state.overrides?.assignMin) !== null ||
      toNum(state.overrides?.teeMin) !== null ||
      toNum(state.overrides?.practicalMin) !== null ||
      toNum(state.overrides?.aggMin) !== null;

    els.activeRulesLabel.textContent =
      (state.programLevel === "PG" ? "PG" : "UG") +
      (isCustom ? " (Custom Override)" : " Defaults") +
      ": " +
      rules.assignMin +
      "% Assign / " +
      rules.teeMin +
      "% TEE";
    els.activeRulesDetail.textContent =
      "Practical min: " +
      rules.practicalMin +
      "% · Aggregate min: " +
      rules.aggMin +
      "% · 50-mark exams round up (" +
      minRequiredRaw(50, rules.teeMin) +
      "/50).";

    const c1 = computeCountdown(state.cycle?.assignmentDate);
    els.countdownAssignment.textContent = c1.text;
    els.countdownAssignment.className = c1.cls;

    const c2 = computeCountdown(state.cycle?.examFormDate);
    els.countdownExamform.textContent = c2.text;
    els.countdownExamform.className = c2.cls;

    const c3 = computeCountdown(state.cycle?.reRegDate);
    els.countdownRereg.textContent = c3.text;
    els.countdownRereg.className = c3.cls;
  }

  function escapeAttr(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function renderMarkBox(course, label, prefix, minPct, maxVal, obtVal, weightPct) {
    const evalObj =
      prefix === "assign"
        ? evaluateComponent(toNum(obtVal), toNum(maxVal) ?? 100, minPct)
        : prefix === "tee"
        ? evaluateComponent(toNum(obtVal), toNum(maxVal) ?? 100, minPct)
        : evaluateComponent(toNum(obtVal), toNum(maxVal) ?? 100, minPct);

    const m = toNum(maxVal) ?? 100;
    const req = minRequiredRaw(m, minPct);
    const pillText = !evalObj.entered
      ? "Min " + req + "/" + m
      : !evalObj.valid
      ? "Invalid"
      : evalObj.pass
      ? "Pass (" + evalObj.pct.toFixed(0) + "%)"
      : "Fail (<" + req + ")";
    const pillCls = !evalObj.entered
      ? "badge-neutral"
      : evalObj.pass
      ? "badge-pass"
      : "badge-fail";

    return `
      <div class="mark-box">
        <div class="mark-box-head">
          <span>${label} (${weightPct}%)</span>
          <span class="badge ${pillCls}">${pillText}</span>
        </div>
        <div class="mark-inputs">
          <input type="number" min="0" max="${m}" step="0.5" placeholder="Marks"
            data-field="${prefix}Obtained" value="${escapeAttr(obtVal)}" aria-label="${label} obtained marks">
          <span class="slash">/</span>
          <input type="number" min="1" max="500" step="1" placeholder="Max"
            data-field="${prefix}Max" value="${escapeAttr(maxVal)}" aria-label="${label} max marks">
        </div>
        <div class="max-quick">
          <span>Pass ≥ ${req}/${m} (${minPct}%)</span>
          <span class="quick-pills">
            <button type="button" class="quick-pill ${m === 100 ? "active" : ""}" data-quick-max="${prefix}:100">100</button>
            <button type="button" class="quick-pill ${m === 50 ? "active" : ""}" data-quick-max="${prefix}:50">50</button>
          </span>
        </div>
      </div>
    `;
  }

  function renderCourseResultHtml(res) {
    let statusBadge = `<span class="badge badge-neutral">Pending</span>`;
    if (res.status === "PASS") {
      statusBadge = `<span class="badge badge-pass">PASS</span>`;
    } else if (res.status === "FAIL_COMPONENT" || res.status === "FAIL_AGGREGATE") {
      statusBadge = `<span class="badge badge-fail">FAIL</span>`;
    } else if (res.status === "INVALID") {
      statusBadge = `<span class="badge badge-fail">Check Inputs</span>`;
    }

    const totalText = res.weightedPct !== null ? res.weightedPct.toFixed(2) + "%" : "--%";
    const reasonHtml = res.reason ? `<span class="kpi-sub-inline">${escapeAttr(res.reason)}</span>` : "";

    let helperHtml = "";
    if (res.teeHelper) {
      const h = res.teeHelper;
      const targetMsg = h.targetReachable
        ? `For ${h.targetPct}% overall: need <strong>${h.targetRaw}/${h.teeMax}</strong> in TEE`
        : `${h.targetPct}% overall is out of reach (max possible: ${h.maxPossiblePct}%)`;
      helperHtml = `
        <div class="tee-helper">
          <strong>TEE Target Helper:</strong> Minimum to pass course is <strong>${h.minPassRaw}/${h.teeMax}</strong> &middot; ${targetMsg}.
        </div>
      `;
    }

    return `
      <div class="course-result-bar">
        <div class="result-badges">
          <span class="course-total-score">${totalText}</span>
          ${statusBadge}
          ${reasonHtml}
        </div>
        <button type="button" class="btn-link" data-action="toggle-override">
          ${res.showOverride ? "Hide course pass %" : "Custom course pass %"}
        </button>
      </div>
      ${helperHtml}
    `;
  }

  function renderSemesters() {
    if (!state.semesters.length) {
      els.semestersContainer.innerHTML =
        `<div class="card empty-state">No semesters added yet. Click <strong>+ Add Semester / Year</strong> above to begin tracking.</div>`;
      return;
    }

    els.semestersContainer.innerHTML = state.semesters
      .map((sem, semIdx) => {
        const coursesHtml = sem.courses.length
          ? sem.courses
              .map((course) => {
                const res = evaluateCourse(state, course);
                res.showOverride = course.showOverride;

                let markBoxesHtml = "";
                if (res.weights.usesAssign) {
                  markBoxesHtml += renderMarkBox(
                    course,
                    "Assignment",
                    "assign",
                    res.rules.assignMin,
                    course.assignMax,
                    course.assignObtained,
                    res.weights.assign
                  );
                }
                if (res.weights.usesTee) {
                  markBoxesHtml += renderMarkBox(
                    course,
                    "TEE Theory",
                    "tee",
                    res.rules.teeMin,
                    course.teeMax,
                    course.teeObtained,
                    res.weights.tee
                  );
                }
                if (res.weights.usesPractical) {
                  markBoxesHtml += renderMarkBox(
                    course,
                    "Practical / Project",
                    "practical",
                    res.rules.practicalMin,
                    course.practicalMax,
                    course.practicalObtained,
                    res.weights.practical
                  );
                }

                const showCustomWeights =
                  course.mode === "theory_practical" || course.mode === "custom_assign_tee";

                const customWeightsHtml = showCustomWeights
                  ? `
                    <div class="custom-split-row">
                      <label class="field">
                        <span>Assign Weight %</span>
                        <input type="number" min="0" max="100" data-field="weightAssign" value="${escapeAttr(course.weightAssign)}">
                      </label>
                      <label class="field">
                        <span>TEE Weight %</span>
                        <input type="number" min="0" max="100" data-field="weightTee" value="${escapeAttr(course.weightTee)}">
                      </label>
                      ${
                        course.mode === "theory_practical"
                          ? `<label class="field">
                              <span>Practical Weight %</span>
                              <input type="number" min="0" max="100" data-field="weightPractical" value="${escapeAttr(course.weightPractical)}">
                            </label>`
                          : ""
                      }
                    </div>
                  `
                  : "";

                const overrideHtml = course.showOverride
                  ? `
                    <div class="course-override-panel">
                      <label class="field">
                        <span>Assign Min %</span>
                        <input type="number" min="1" max="100" placeholder="Inherited" data-field="overrideAssignMin" value="${escapeAttr(course.overrideAssignMin)}">
                      </label>
                      <label class="field">
                        <span>TEE Min %</span>
                        <input type="number" min="1" max="100" placeholder="Inherited" data-field="overrideTeeMin" value="${escapeAttr(course.overrideTeeMin)}">
                      </label>
                      <label class="field">
                        <span>Practical Min %</span>
                        <input type="number" min="1" max="100" placeholder="Inherited" data-field="overridePracticalMin" value="${escapeAttr(course.overridePracticalMin)}">
                      </label>
                      <label class="field">
                        <span>Aggregate Min %</span>
                        <input type="number" min="1" max="100" placeholder="Inherited" data-field="overrideAggMin" value="${escapeAttr(course.overrideAggMin)}">
                      </label>
                    </div>
                  `
                  : "";

                return `
                  <article class="course-card" data-sem-id="${sem.id}" data-course-id="${course.id}">
                    <div class="course-top-grid">
                      <label class="field">
                        <span>Course Code</span>
                        <input type="text" placeholder="e.g., BEVAE-181" data-field="code" value="${escapeAttr(course.code)}">
                      </label>
                      <label class="field">
                        <span>Credits</span>
                        <input type="number" min="1" max="32" step="1" data-field="credits" value="${escapeAttr(course.credits)}">
                      </label>
                      <label class="field">
                        <span>Evaluation Mode</span>
                        <select data-field="mode">
                          <option value="theory_30_70" ${course.mode === "theory_30_70" ? "selected" : ""}>Theory (30:70 Assign + TEE)</option>
                          <option value="practical_100" ${course.mode === "practical_100" ? "selected" : ""}>Practical / Project (100%)</option>
                          <option value="theory_practical" ${course.mode === "theory_practical" ? "selected" : ""}>Theory + Practical (Custom %)</option>
                          <option value="custom_assign_tee" ${course.mode === "custom_assign_tee" ? "selected" : ""}>Custom Split (Assign + TEE)</option>
                        </select>
                      </label>
                      <label class="field">
                        <span>Grade Card Status</span>
                        <select data-field="gradeCardStatus">
                          <option value="Not Completed" ${course.gradeCardStatus === "Not Completed" ? "selected" : ""}>Not Completed</option>
                          <option value="Completed" ${course.gradeCardStatus === "Completed" ? "selected" : ""}>Completed</option>
                        </select>
                      </label>
                      <button type="button" class="btn-danger-link" data-action="delete-course" title="Remove course">Remove</button>
                    </div>

                    <div class="course-checks">
                      <label class="checkbox-label">
                        <input type="checkbox" data-field="assignmentSubmitted" ${course.assignmentSubmitted ? "checked" : ""}>
                        <span>Assignment Submitted</span>
                      </label>
                    </div>

                    ${customWeightsHtml}
                    <div class="marks-grid">${markBoxesHtml}</div>
                    ${overrideHtml}
                    <div data-result-slot>${renderCourseResultHtml(res)}</div>
                  </article>
                `;
              })
              .join("")
          : `<div class="empty-state">No courses in this semester yet. Click <strong>+ Add Course</strong>.</div>`;

        return `
          <section class="semester-card" data-sem-id="${sem.id}">
            <div class="semester-header">
              <div class="semester-title-wrap">
                <input type="text" class="semester-name-input" value="${escapeAttr(sem.name)}" data-sem-name aria-label="Semester name">
                <span class="kpi-sub-inline">${sem.courses.length} course(s)</span>
              </div>
              <div class="semester-actions">
                <button type="button" class="btn btn-secondary btn-sm" data-action="add-course">+ Add Course</button>
                ${
                  state.semesters.length > 1 || semIdx > 0
                    ? `<button type="button" class="btn-danger-link" data-action="delete-sem">Delete Semester</button>`
                    : ""
                }
              </div>
            </div>
            <div class="courses-list">${coursesHtml}</div>
          </section>
        `;
      })
      .join("");
  }

  function renderAll() {
    syncSettingsInputs();
    renderSummary();
    renderSemesters();
  }

  function findCourse(semId, courseId) {
    const sem = state.semesters.find((s) => s.id === semId);
    if (!sem) return null;
    const course = sem.courses.find((c) => c.id === courseId);
    return { sem, course };
  }

  function updateCourseCardPartial(cardEl, course) {
    const res = evaluateCourse(state, course);
    res.showOverride = course.showOverride;
    const slot = cardEl.querySelector("[data-result-slot]");
    if (slot) slot.innerHTML = renderCourseResultHtml(res);

    // Update component badges & required labels live without stealing focus
    const marksGrid = cardEl.querySelector(".marks-grid");
    if (marksGrid) {
      const boxes = marksGrid.querySelectorAll(".mark-box");
      const activeSpecs = [];
      if (res.weights.usesAssign) activeSpecs.push({ label: "Assignment", weight: res.weights.assign, min: res.rules.assignMin, max: course.assignMax, ev: res.assignEval });
      if (res.weights.usesTee) activeSpecs.push({ label: "TEE Theory", weight: res.weights.tee, min: res.rules.teeMin, max: course.teeMax, ev: res.teeEval });
      if (res.weights.usesPractical) activeSpecs.push({ label: "Practical / Project", weight: res.weights.practical, min: res.rules.practicalMin, max: course.practicalMax, ev: res.pracEval });

      activeSpecs.forEach((sp, i) => {
        const box = boxes[i];
        if (!box) return;
        const m = toNum(sp.max) ?? 100;
        const req = minRequiredRaw(m, sp.min);
        const headLabel = box.querySelector(".mark-box-head > span:first-child");
        if (headLabel) headLabel.textContent = sp.label + " (" + sp.weight + "%)";
        const badge = box.querySelector(".mark-box-head .badge");
        if (badge) {
          badge.textContent = !sp.ev.entered
            ? "Min " + req + "/" + m
            : !sp.ev.valid
            ? "Invalid"
            : sp.ev.pass
            ? "Pass (" + sp.ev.pct.toFixed(0) + "%)"
            : "Fail (<" + req + ")";
          badge.className =
            "badge " + (!sp.ev.entered ? "badge-neutral" : sp.ev.pass ? "badge-pass" : "badge-fail");
        }
        const passHint = box.querySelector(".max-quick > span:first-child");
        if (passHint) passHint.textContent = "Pass ≥ " + req + "/" + m + " (" + sp.min + "%)";
        box.querySelectorAll(".quick-pill").forEach((pill) => {
          const val = Number(pill.dataset.quickMax.split(":")[1]);
          pill.classList.toggle("active", m === val);
        });
      });
    }
    renderSummary();
  }

  // Event listeners — Programme & Cycle
  [els.levelUg, els.levelPg].forEach((btn) => {
    btn.addEventListener("click", () => {
      state.programLevel = btn.dataset.level;
      state.isSample = false;
      saveState();
      renderAll();
    });
  });

  els.targetPct.addEventListener("input", () => {
    state.targetPct = els.targetPct.value;
    saveState();
    renderSummary();
    renderSemesters();
  });

  [
    [els.overrideAssign, "assignMin"],
    [els.overrideTee, "teeMin"],
    [els.overridePractical, "practicalMin"],
    [els.overrideAgg, "aggMin"],
  ].forEach(([inputEl, key]) => {
    inputEl.addEventListener("input", () => {
      state.overrides = state.overrides || {};
      state.overrides[key] = inputEl.value;
      saveState();
      renderSummary();
      renderSemesters();
    });
  });

  els.cycleSelect.addEventListener("change", () => {
    state.cycle.name = els.cycleSelect.value;
    saveState();
  });

  [
    [els.dateAssignment, "assignmentDate"],
    [els.dateExamform, "examFormDate"],
    [els.dateRereg, "reRegDate"],
  ].forEach(([inputEl, key]) => {
    inputEl.addEventListener("change", () => {
      state.cycle[key] = inputEl.value;
      saveState();
      renderSummary();
    });
  });

  els.addSemesterBtn.addEventListener("click", () => {
    state.isSample = false;
    state.semesters.push({
      id: createId("sem"),
      name: "Semester " + (state.semesters.length + 1),
      courses: [createEmptyCourse()],
    });
    saveState();
    renderAll();
  });

  els.dismissSampleBtn.addEventListener("click", () => {
    state.isSample = false;
    saveState();
    els.sampleBanner.hidden = true;
  });

  // Delegated events inside Semesters & Courses
  els.semestersContainer.addEventListener("input", (e) => {
    const semCard = e.target.closest(".semester-card");
    if (!semCard) return;
    const semId = semCard.dataset.semId;

    if (e.target.hasAttribute("data-sem-name")) {
      const sem = state.semesters.find((s) => s.id === semId);
      if (sem) {
        sem.name = e.target.value;
        state.isSample = false;
        saveState();
      }
      return;
    }

    const courseCard = e.target.closest(".course-card");
    if (!courseCard) return;
    const found = findCourse(semId, courseCard.dataset.courseId);
    if (!found || !found.course) return;

    const field = e.target.dataset.field;
    if (!field) return;

    state.isSample = false;
    found.course[field] = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    saveState();

    if (field === "code" || field === "credits" || field === "assignmentSubmitted") {
      renderSummary();
    } else {
      updateCourseCardPartial(courseCard, found.course);
    }
  });

  els.semestersContainer.addEventListener("change", (e) => {
    const semCard = e.target.closest(".semester-card");
    const courseCard = e.target.closest(".course-card");
    if (!semCard || !courseCard) return;

    const found = findCourse(semCard.dataset.semId, courseCard.dataset.courseId);
    if (!found || !found.course) return;

    const field = e.target.dataset.field;
    if (!field) return;

    state.isSample = false;
    if (e.target.type === "checkbox") {
      found.course[field] = e.target.checked;
      saveState();
      renderSummary();
      return;
    }

    found.course[field] = e.target.value;

    if (field === "mode") {
      if (found.course.mode === "custom_assign_tee") {
        found.course.weightAssign = 25;
        found.course.weightTee = 75;
        found.course.weightPractical = 0;
      } else if (found.course.mode === "theory_practical") {
        found.course.weightAssign = 25;
        found.course.weightTee = 50;
        found.course.weightPractical = 25;
      } else if (found.course.mode === "theory_30_70") {
        found.course.weightAssign = 30;
        found.course.weightTee = 70;
        found.course.weightPractical = 0;
      } else if (found.course.mode === "practical_100") {
        found.course.weightAssign = 0;
        found.course.weightTee = 0;
        found.course.weightPractical = 100;
      }
      saveState();
      renderAll();
      return;
    }

    saveState();
    renderSummary();
  });

  els.semestersContainer.addEventListener("click", (e) => {
    const quickBtn = e.target.closest("[data-quick-max]");
    if (quickBtn) {
      const courseCard = quickBtn.closest(".course-card");
      const semCard = quickBtn.closest(".semester-card");
      if (!courseCard || !semCard) return;
      const found = findCourse(semCard.dataset.semId, courseCard.dataset.courseId);
      if (!found || !found.course) return;

      const [prefix, valStr] = quickBtn.dataset.quickMax.split(":");
      found.course[prefix + "Max"] = Number(valStr);
      const maxInput = courseCard.querySelector(`[data-field="${prefix}Max"]`);
      if (maxInput) maxInput.value = valStr;
      state.isSample = false;
      saveState();
      updateCourseCardPartial(courseCard, found.course);
      return;
    }

    const actionEl = e.target.closest("[data-action]");
    if (!actionEl) return;
    const action = actionEl.dataset.action;
    const semCard = actionEl.closest(".semester-card");
    if (!semCard) return;
    const semId = semCard.dataset.semId;

    if (action === "add-course") {
      const sem = state.semesters.find((s) => s.id === semId);
      if (sem) {
        sem.courses.push(createEmptyCourse());
        state.isSample = false;
        saveState();
        renderAll();
      }
    } else if (action === "delete-sem") {
      const sem = state.semesters.find((s) => s.id === semId);
      if (!sem) return;
      if (sem.courses.length > 0 && !confirm(`Delete "${sem.name}" and its courses?`)) return;
      state.semesters = state.semesters.filter((s) => s.id !== semId);
      saveState();
      renderAll();
    } else if (action === "delete-course") {
      const courseCard = actionEl.closest(".course-card");
      const sem = state.semesters.find((s) => s.id === semId);
      if (!sem || !courseCard) return;
      sem.courses = sem.courses.filter((c) => c.id !== courseCard.dataset.courseId);
      state.isSample = false;
      saveState();
      renderAll();
    } else if (action === "toggle-override") {
      const courseCard = actionEl.closest(".course-card");
      if (!courseCard) return;
      const found = findCourse(semId, courseCard.dataset.courseId);
      if (!found || !found.course) return;
      found.course.showOverride = !found.course.showOverride;
      saveState();
      renderAll();
    }
  });

  // Export / Import / Reset
  els.exportBtn.addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const dateStamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = "ignou-tracker-backup-" + dateStamp + ".json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast("Backup downloaded as JSON.");
  });

  els.importInput.addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = JSON.parse(String(reader.result));
        if (!imported || !Array.isArray(imported.semesters)) {
          showToast("Invalid backup file format.");
          return;
        }
        imported.isSample = false;
        state = imported;
        saveState();
        renderAll();
        showToast("Backup restored successfully.");
      } catch (_) {
        showToast("Could not read JSON backup file.");
      } finally {
        els.importInput.value = "";
      }
    };
    reader.readAsText(file);
  });

  els.clearBtn.addEventListener("click", () => {
    if (!confirm("Clear all saved semesters and start with a blank tracker? Tip: Export Backup first if you want to keep your data.")) {
      return;
    }
    state = createBlankState();
    saveState();
    renderAll();
    showToast("Started a clean tracker.");
  });

  renderAll();
})();

// Export pure calculation helpers for Node verification without impacting browser runtime
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    DEFAULT_RULES,
    createBlankState,
    createEmptyCourse,
    evaluateCourse,
    summarizeDegree,
    minRequiredRaw,
    computeCountdown,
  };
}
