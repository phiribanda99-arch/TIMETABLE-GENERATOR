import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizePdfFilename,
  buildTimetablePdfRows,
  createTimetablePdfDocument,
  createExamDietPdfDocument
} from './export';
import {
  SEED_COURSES,
  SEED_LECTURERS,
  SEED_ROOMS,
  SEED_STUDENT_GROUPS,
  SEED_EXAMS,
  SEED_EXAM_RULES
} from '../data/seedData';
import { generateOptimizedTimetable } from './scheduler';
import { TimetableVersion } from '../types';

test('sanitizePdfFilename creates safe .pdf filenames', () => {
  assert.equal(sanitizePdfFilename('BSc Computer Science / Year 2'), 'BSc_Computer_Science_Year_2.pdf');
  assert.equal(sanitizePdfFilename('My Schedule.pdf'), 'My_Schedule.pdf');
  assert.equal(sanitizePdfFilename('   '), 'CHAU_Timetable.pdf');
});

test('buildTimetablePdfRows builds day-only rows across all 11 slots (07:00-18:00) with continuations', () => {
  const sampleEntries = [
    {
      id: 'e1',
      sessionId: 's1',
      courseId: 'crs-cs201',
      lecturerId: 'lec-mutale',
      studentGroupId: 'grp-cs2',
      roomId: 'rm-selab',
      day: 'Monday' as const,
      startSlotIndex: 5, // 12:00 - 13:00
      durationSlots: 2,  // continues into 13:00 - 14:00 (slot 6)
      isLocked: true,
      sessionType: 'LAB' as const,
    },
  ];

  const rows = buildTimetablePdfRows(
    sampleEntries,
    SEED_COURSES,
    SEED_LECTURERS,
    SEED_ROOMS,
    SEED_STUDENT_GROUPS
  );

  assert.equal(rows.length, 5, 'Should contain 5 days (Monday-Friday)');
  assert.equal(rows[0].length, 12, 'Should have Day column + 11 hourly slots (07:00-18:00)');
  assert.equal(rows[0][0], 'Monday', 'Day label should be day name only');
  assert.ok(rows[0][6].includes('CS210'), 'Slot index 5 (column 6) should contain starting session CS210');
  assert.ok(rows[0][6].includes('Lab 2h'), 'Starting slot should show Lab 2h');
  assert.ok(rows[0][6].includes('[P]'), 'Locked session should show [P] marker');
  assert.ok(rows[0][7].includes("Cont'd 2h"), 'Slot index 6 (column 7) should show continuation');
});

test('createTimetablePdfDocument produces valid multi-page PDF bytes with %PDF- header', () => {
  const run = generateOptimizedTimetable(
    SEED_COURSES,
    SEED_LECTURERS,
    SEED_ROOMS,
    SEED_STUDENT_GROUPS,
    []
  );

  const timetable: TimetableVersion = {
    id: 'tt-test-1',
    name: '2026/2027 Semester 1 - Test Baseline',
    academicYear: '2026/2027',
    semester: 1,
    status: 'PUBLISHED',
    solverStatus: run.status,
    createdAt: new Date().toISOString(),
    createdBy: 'Test Suite',
    stats: run.stats,
    entries: run.entries,
    diagnostics: run.diagnostics,
  };

  const doc = createTimetablePdfDocument({
    timetable,
    entries: timetable.entries,
    courses: SEED_COURSES,
    lecturers: SEED_LECTURERS,
    rooms: SEED_ROOMS,
    groups: SEED_STUDENT_GROUPS,
    filterLabel: 'University Master Grid',
  });

  const buffer = new Uint8Array(doc.output('arraybuffer'));
  const header = new TextDecoder().decode(buffer.slice(0, 5));

  assert.equal(header, '%PDF-', 'Generated file must start with %PDF- magic bytes');
  assert.ok(buffer.byteLength > 5000, `Expected substantial PDF size, got ${buffer.byteLength} bytes`);
  assert.ok(doc.getNumberOfPages() >= 2, 'Should include grid page plus detailed schedule page');
});

test('createExamDietPdfDocument produces valid PDF bytes with %PDF- header', () => {
  const doc = createExamDietPdfDocument(SEED_EXAMS, 'All Scheduled Papers');
  const buffer = new Uint8Array(doc.output('arraybuffer'));
  const header = new TextDecoder().decode(buffer.slice(0, 5));

  assert.equal(header, '%PDF-', 'Exam diet PDF must start with %PDF- magic bytes');
  assert.ok(buffer.byteLength > 2000, `Expected substantial exam PDF size, got ${buffer.byteLength} bytes`);
  assert.equal(doc.getNumberOfPages(), 1, 'Non-student exam PDF must omit rules page');
});

test('createExamDietPdfDocument appends NOTE TO CANDIDATES page when student rules are provided', () => {
  const doc = createExamDietPdfDocument(SEED_EXAMS, 'All Scheduled Papers', SEED_EXAM_RULES);
  const buffer = new Uint8Array(doc.output('arraybuffer'));
  const header = new TextDecoder().decode(buffer.slice(0, 5));

  assert.equal(header, '%PDF-', 'Student exam diet PDF must start with %PDF- magic bytes');
  assert.ok(doc.getNumberOfPages() >= 2, 'Student exam diet PDF must include NOTE TO CANDIDATES page');
});

