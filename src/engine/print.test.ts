import test from 'node:test';
import assert from 'node:assert/strict';
import {
  escapeHtml,
  buildTimetablePrintHtml,
  buildExamDietPrintHtml
} from './print';
import {
  SEED_COURSES,
  SEED_LECTURERS,
  SEED_ROOMS,
  SEED_STUDENT_GROUPS,
  SEED_EXAMS
} from '../data/seedData';
import { generateOptimizedTimetable } from './scheduler';
import { TimetableVersion } from '../types';

test('escapeHtml neutralizes HTML special characters to prevent XSS in srcdoc', () => {
  assert.equal(
    escapeHtml('<script>alert("x")</script> & \'y\''),
    '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;y&#39;'
  );
});

test('buildTimetablePrintHtml renders standalone A3 landscape HTML with day-only labels, 07:00-18:00 slots, and escaped values', () => {
  const run = generateOptimizedTimetable(
    SEED_COURSES,
    SEED_LECTURERS,
    SEED_ROOMS,
    SEED_STUDENT_GROUPS,
    []
  );

  const timetable: TimetableVersion = {
    id: 'tt-print-1',
    name: 'Master Baseline <v1>',
    academicYear: '2026/2027',
    semester: 1,
    status: 'PUBLISHED',
    solverStatus: run.status,
    createdAt: new Date().toISOString(),
    createdBy: 'Registrar',
    stats: run.stats,
    entries: run.entries,
    diagnostics: run.diagnostics,
  };

  const html = buildTimetablePrintHtml({
    timetable,
    entries: run.entries,
    courses: SEED_COURSES,
    lecturers: SEED_LECTURERS,
    rooms: SEED_ROOMS,
    groups: SEED_STUDENT_GROUPS,
    filterLabel: 'CS <Year 2>',
  });

  assert.ok(html.startsWith('<!doctype html>'), 'Must be a standalone HTML document');
  assert.ok(html.includes('size: A3 landscape'), 'Must specify A3 landscape print page size');
  assert.ok(html.includes('07:00 - 08:00') && html.includes('17:00 - 18:00'), 'Must include 07:00 to 18:00 time slots');
  assert.ok(html.includes('class="day-cell">Monday</td>'), 'Day cells must show day name only');
  assert.ok(html.includes("Cont'd"), 'Must include multi-hour continuation cards');
  assert.ok(html.includes('DETAILED SESSION SCHEDULE'), 'Must include detailed session listing page');
  assert.ok(html.includes('Master Baseline &lt;v1&gt;'), 'Must HTML-escape timetable name');
  assert.ok(html.includes('CS &lt;Year 2&gt;'), 'Must HTML-escape filter label');
  assert.ok(!html.includes('<Year 2>'), 'Must not leave raw unescaped angle brackets');
});

test('buildExamDietPrintHtml renders standalone A4 landscape HTML with escaped scope', () => {
  const html = buildExamDietPrintHtml(SEED_EXAMS, 'Filtered: <CS210>');

  assert.ok(html.startsWith('<!doctype html>'), 'Must be a standalone HTML document');
  assert.ok(html.includes('size: A4 landscape'), 'Must specify A4 landscape print page size');
  assert.ok(html.includes('CS210'), 'Must contain exam course code');
  assert.ok(html.includes('Filtered: &lt;CS210&gt;'), 'Must HTML-escape filter scope');
  assert.ok(!html.includes('<CS210>'), 'Must not leave raw unescaped HTML');
  assert.ok(!html.includes('NOTE TO CANDIDATES'), 'Must omit rules when none are passed');
});

test('buildExamDietPrintHtml includes escaped NOTE TO CANDIDATES rules when passed for students', () => {
  const html = buildExamDietPrintHtml(SEED_EXAMS, 'All Scheduled Papers', [
    {
      id: 'r-test',
      order: 1,
      text: 'CARRY YOUR <EXAM SLIP> & ID CARD.',
      underlinedTerms: ['<EXAM SLIP>'],
      updatedAt: '2026-12-01T08:00:00.000Z',
    },
  ]);

  assert.ok(html.includes('NOTE TO CANDIDATES'), 'Must include NOTE TO CANDIDATES heading');
  assert.ok(html.includes('rule-underline'), 'Must underline specified key phrase');
  assert.ok(html.includes('&lt;EXAM SLIP&gt;'), 'Must HTML-escape rule text');
  assert.ok(!html.includes('<EXAM SLIP>'), 'Must not inject raw HTML from rule text');
});

