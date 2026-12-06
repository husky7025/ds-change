/* 결보강 엔진 점검 스크립트
   실행: node tests/engine-check.js            (저장소의 timetable.csv 사용)
         node tests/engine-check.js 다른.csv   (다른 시간표로 점검)
   통과하면 "모두 통과"를 출력하고, 실패하면 이유를 출력하고 종료 코드 1로 끝난다. */
const fs = require("fs");
const path = require("path");
const assert = require("assert");
const E = require(path.join(__dirname, "..", "engine.js"));

const csvPath = process.argv[2] || path.join(__dirname, "..", "timetable.csv");
const data = E.parseCSV(fs.readFileSync(csvPath, "utf8"));
const list = E.parseSheetValues(data);
const idx = E.buildScheduleIndex(list);
const teachers = (data[3] || []).slice(2).map(function(t) { return String(t || "").trim(); }).filter(Boolean);
E.setMaxPeriod(E.maxPeriodOf(list));

let passed = 0;
function check(name, fn) {
  try { fn(); passed++; console.log("  통과  " + name); }
  catch (e) { console.error("  실패  " + name + "\n        " + e.message); process.exitCode = 1; }
}

/* 앞으로 4주 안의 평일 3일 연속 기간들 (공휴일 목록과 관계없이 요일만 맞춘다) */
function tripPeriods() {
  const days = ["", "월", "화", "수", "목", "금"];
  const out = [];
  const start = new Date();
  start.setDate(start.getDate() + 7 - start.getDay() + 1); // 다음 주 월요일
  for (let w = 0; w < 2; w++) {
    [0, 2].forEach(function(offset) { // 월~수, 수~금
      const dates = [];
      for (let i = 0; i < 3; i++) {
        const d = new Date(start);
        d.setDate(start.getDate() + w * 7 + offset + i);
        const key = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
        dates.push({ date: key, day: days[d.getDay()], shortDate: key });
      }
      out.push(dates);
    });
  }
  return out;
}

/* 배정 결과로 각 교사·날짜의 실제 수업 교시를 만들어, 배정 때문에 limit 이상 연속이 생긴 곳을 센다 */
function countConsecutiveViolations(tripTeacher, lessons, assignments, limit) {
  const per = {};
  function change(t, date, day, p, isAdd) {
    const k = t + "|" + date;
    if (!per[k]) per[k] = { ps: new Set(Object.keys((idx[t] || {})[day] || {}).map(Number)), added: new Set() };
    if (isAdd) { per[k].ps.add(p); per[k].added.add(p); } else per[k].ps.delete(p);
  }
  lessons.forEach(function(l) {
    const a = assignments[l.id];
    if (!a) return;
    change(tripTeacher, l.date, l.day, l.period, false);
    change(a.teacherB, l.date, l.day, l.period, true);
    if (a.type === "수업교체") {
      change(a.teacherB, a.dateB, a.dayB, a.periodB, false);
      change(tripTeacher, a.dateB, a.dayB, a.periodB, true);
    }
  });
  let bad = 0;
  Object.keys(per).forEach(function(k) {
    const ps = per[k].ps, added = per[k].added;
    let run = [];
    for (let p = 1; p <= E.getMaxPeriod() + 1; p++) {
      if (ps.has(p)) { run.push(p); continue; }
      if (run.length >= limit && run.some(function(q) { return added.has(q); })) bad++;
      run = [];
    }
  });
  return bad;
}

console.log("시간표: " + csvPath + " (교사 " + teachers.length + "명, 수업 " + list.length + "개, 최대 " + E.getMaxPeriod() + "교시)");

check("시간표를 읽는다", function() {
  assert.ok(teachers.length > 0, "교사가 없습니다");
  assert.ok(list.length > 0, "수업이 없습니다");
  list.forEach(function(s) { assert.ok(s.period >= 1, "교시가 1보다 작습니다: " + JSON.stringify(s)); });
});

check("CSV 따옴표·줄바꿈을 읽는다", function() {
  assert.deepStrictEqual(E.parseCSV('a,"b,c","d""e"\r\n1,2,3'), [["a", "b,c", 'd"e'], ["1", "2", "3"]]);
});

check("날짜로 바뀐 반 이름(03월 09일)을 3-9로 되돌린다", function() {
  assert.strictEqual(E.normalizeClassroom("03월 09일"), "3-9");
  assert.strictEqual(E.normalizeClassroom("2-4"), "2-4");
});

check("하루 결강이면 같은 날 맞교환 후보가 없다", function() {
  let sameDay = 0, withSameDayAllowed = 0;
  list.forEach(function(l) {
    const r1 = E.searchScheduleLocal(idx, list, teachers, l.teacher, l.day, l.period, 3, true, false, "", true);
    const r2 = E.searchScheduleLocal(idx, list, teachers, l.teacher, l.day, l.period, 3, true, false, "", false);
    if (r1.success) sameDay += r1.swapData.filter(function(x) { return x.dayB === l.day; }).length;
    if (r2.success) withSameDayAllowed += r2.swapData.filter(function(x) { return x.dayB === l.day; }).length;
  });
  assert.strictEqual(sameDay, 0, "같은 날 후보 " + sameDay + "건");
  assert.ok(withSameDayAllowed > 0, "'기타'일 때는 같은 날 뒤 교시 후보가 나와야 합니다");
});

check("단일 탐색 후보는 모두 그 시간에 비어 있다", function() {
  list.slice(0, 200).forEach(function(l) {
    const r = E.searchScheduleLocal(idx, list, teachers, l.teacher, l.day, l.period, 0, true, true, "", true);
    r.substituteData.forEach(function(c) { assert.ok(E.isTeacherFree(idx, c.teacher, l.day, l.period), c.teacher + " 공강 아님"); });
    r.swapData.forEach(function(c) {
      assert.ok(E.isTeacherFree(idx, c.teacherB, l.day, l.period), c.teacherB + "가 결강 시간에 수업 있음");
      assert.ok(E.isTeacherFree(idx, l.teacher, c.dayB, c.periodB), l.teacher + "가 교체 시간에 수업 있음");
    });
  });
});

[2, 3].forEach(function(limit) {
  ["swap_first", "sub_only"].forEach(function(policy) {
    check("출장 자동 배정이 " + limit + "연속 제한을 지킨다 (" + policy + ")", function() {
      const tsm = E.buildTeacherSubjectMap(list);
      let violations = 0, total = 0;
      tripPeriods().forEach(function(dates) {
        teachers.forEach(function(t) {
          const lessons = E.getTripLessonsForDates(list, t, dates);
          if (!lessons.length) return;
          const r = E.autoAssignTripSubstitutes(idx, list, teachers, lessons, tsm, limit, policy, true, dates.map(function(d) { return d.date; }));
          total += lessons.length;
          violations += countConsecutiveViolations(t, lessons, r.assignments, limit);
        });
      });
      assert.ok(total > 0, "점검할 출장 수업이 없습니다");
      assert.strictEqual(violations, 0, "연속 제한 위반 " + violations + "건");
    });
  });
});

check("출장 자동 배정이 한 교사를 같은 칸에 두 번 넣지 않는다", function() {
  const tsm = E.buildTeacherSubjectMap(list);
  tripPeriods().forEach(function(dates) {
    teachers.forEach(function(t) {
      const lessons = E.getTripLessonsForDates(list, t, dates);
      if (!lessons.length) return;
      const r = E.autoAssignTripSubstitutes(idx, list, teachers, lessons, tsm, 3, "swap_first", true, dates.map(function(d) { return d.date; }));
      const seen = {};
      lessons.forEach(function(l) {
        const a = r.assignments[l.id];
        if (!a) return;
        const k = a.teacherB + "|" + l.date + "|" + l.period;
        assert.ok(!seen[k], "겹침: " + k);
        seen[k] = true;
      });
    });
  });
});

check("교사명 오타·수업 없는 교시를 알려 준다", function() {
  const t = teachers[0];
  assert.strictEqual(E.teacherNameProblem(teachers, t), "");
  assert.ok(E.teacherNameProblem(teachers, t + "없는이름").indexOf("찾을 수 없습니다") >= 0);
  const free = [1, 2, 3, 4, 5, 6, 7].find(function(p) { return E.isTeacherFree(idx, t, "월", p); });
  if (free) assert.ok(E.describeMissingLesson(list, teachers, t, "월", free).indexOf("수업이 없습니다") >= 0);
});

check("최대 교시는 7 이상이고, 8교시가 있으면 늘어난다", function() {
  assert.ok(E.maxPeriodOf(list) >= 7);
  assert.strictEqual(E.maxPeriodOf([{ period: 8 }]), 8);
  E.setMaxPeriod(8);
  assert.strictEqual(Object.keys(E.buildGridData([]).월).length, 8);
  E.setMaxPeriod(E.maxPeriodOf(list));
});

console.log(process.exitCode ? "\n실패한 항목이 있습니다." : "\n모두 통과 (" + passed + "개)");
