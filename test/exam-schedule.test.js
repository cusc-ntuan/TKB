import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  EXAMS,
  generateTimeTicks,
  groupExamsByGrade,
  renderExamSchedule,
} from "../public/js/exam-schedule.js";

const page = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
const styles = await readFile(new URL("../public/styles/main.css", import.meta.url), "utf8");

function toMinutes(time) {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

test("final semester 1 exam data has valid dates, durations, and a concise index mount", () => {
  assert.match(page, /Lịch kiểm tra cuối học kỳ I · Năm học 2026–2027/);
  assert.match(page, /theo dõi thông báo chính thức/);
  assert.match(page, /data-exam-grade-view/);
  assert.doesNotMatch(page, /data-exam-row|Ngữ văn 12|Công nghệ 12/);
  assert.equal(EXAMS.length, 28);

  const weekdays = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
  for (const exam of EXAMS) {
    assert.equal(
      weekdays[new Date(`${exam.date}T12:00:00Z`).getUTCDay()],
      exam.weekday,
    );
    assert.equal(toMinutes(exam.startTime) - toMinutes(exam.callTime), 15);
    assert.equal(toMinutes(exam.endTime) - toMinutes(exam.startTime), exam.duration);
  }
});

test("exam timeline has continuous 15-minute marks and spans each exam from call time to its end", () => {
  const ticks = generateTimeTicks("07:15", "11:15");
  assert.equal(ticks.length, 17);
  assert.deepEqual(ticks.slice(1, 14), [
    "07:30", "07:45", "08:00", "08:15", "08:30", "08:45",
    "09:00", "09:15", "09:30", "09:45", "10:00", "10:15", "10:30",
  ]);
  assert.throws(() => generateTimeTicks("07:30", "10:32"), /15 phút/);

  const timetable = renderExamSchedule(EXAMS);
  assert.equal((timetable.match(/role="tab"/g) || []).length, 3);
  assert.equal((timetable.match(/role="tabpanel"/g) || []).length, 3);
  assert.equal((timetable.match(/data-exam-date-picker/g) || []).length, 3);
  assert.equal((timetable.match(/<th scope="col" data-exam-date="[^"]+"><strong>Thứ/g) || []).length, 28);
  assert.equal((timetable.match(/class="exam-date-cell" data-exam-date=/g) || []).length, 28);
  assert.match(timetable, /grid-row:1\/8/);
  assert.match(timetable, /class="exam-prestart-band" aria-hidden="true"/);
  assert.match(timetable, /class="lesson exam-lesson exam-lesson--concurrent"/);
  assert.match(timetable, /07:30 - 09:00 \/ <span class="exam-duration">90 Phút<\/span>/);
  assert.doesNotMatch(timetable, /Bắt đầu|Kết thúc|Gọi vào phòng/);
  assert.match(styles, /\.exam-prestart-band \{\s*background: #fbbf24;/);
  assert.match(styles, /\.exam-schedule \{\s*width: min\(1320px, calc\(100% - 32px\)\);/);
  assert.match(styles, /\.exam-timeline-table thead th:first-child,\s*\.exam-timeline-table tbody td:first-child \{\s*width: 84px;\s*min-width: 84px;\s*max-width: 84px;/);
  assert.match(styles, /\.exam-lesson--concurrent \.exam-lesson-subject \+ \.exam-lesson-subject/);
  assert.match(styles, /@media \(max-width: 1200px\)[\s\S]*?\.exam-mobile-date-picker \{\s*display: grid;/);
  assert.match(styles, /\.exam-mobile-date-picker \{ display: none; \}/);
  assert.match(timetable, /Buổi chiều/);
});

test("exam entries split by grade while retaining shared and concurrent subjects", () => {
  const grades = groupExamsByGrade(EXAMS);
  assert.deepEqual(grades.map(({ entries }) => entries.length), [12, 12, 13]);
  assert.ok(grades[0].entries.some(({ subject }) => subject === "Môn chuyên 10, 11"));
  assert.ok(grades[1].entries.some(({ subject }) => subject === "Môn chuyên 10, 11"));
  assert.ok(!grades[0].entries.some(({ subject }) => subject === "Ngữ văn 12"));
  assert.ok(grades[2].entries.filter(({ date, startTime }) => (
    date === "2027-01-09" && startTime === "07:30"
  )).length === 3);
});
