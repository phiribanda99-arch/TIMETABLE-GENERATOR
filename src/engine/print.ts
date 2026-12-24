import {
  Course,
  Lecturer,
  Classroom,
  StudentGroup,
  TimetableEntry,
  TimetableVersion,
  DayOfWeek,
  ExamDietEntry,
  ExamRule
} from '../types';
import { DAYS_OF_WEEK, TIME_SLOTS } from '../data/constants';
import { parseRuleSegments, sortExamRules } from './examRules';

export interface TimetablePrintOptions {
  timetable: TimetableVersion;
  entries: TimetableEntry[];
  courses: Course[];
  lecturers: Lecturer[];
  rooms: Classroom[];
  groups: StudentGroup[];
  filterLabel?: string;
  displayedDays?: DayOfWeek[];
}

export function escapeHtml(value: string | number | undefined | null): string {
  const str = String(value ?? '');
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function shortenLecturerName(name?: string): string {
  if (!name) return '';
  return name.replace(/^(Dr\.|Prof\.|Mr\.|Mrs\.|Ms\.)\s+/i, '');
}

const PRINT_CARD_PALETTES = [
  { bg: '#eff6ff', border: '#3b82f6', text: '#1e3a8a' },
  { bg: '#ecfdf5', border: '#10b981', text: '#064e3b' },
  { bg: '#eef2ff', border: '#6366f1', text: '#312e81' },
  { bg: '#fffbeb', border: '#f59e0b', text: '#78350f' },
  { bg: '#faf5ff', border: '#a855f7', text: '#581c87' },
  { bg: '#fff1f2', border: '#f43f5e', text: '#881337' },
  { bg: '#f0fdfa', border: '#14b8a6', text: '#134e4a' },
  { bg: '#ecfeff', border: '#06b6d4', text: '#164e63' },
];

function getPrintCardPalette(courseCode: string) {
  let hash = 0;
  for (let i = 0; i < courseCode.length; i++) {
    hash = courseCode.charCodeAt(i) + ((hash << 5) - hash);
  }
  return PRINT_CARD_PALETTES[Math.abs(hash) % PRINT_CARD_PALETTES.length];
}

export function buildTimetablePrintHtml(options: TimetablePrintOptions): string {
  const {
    timetable,
    entries,
    courses,
    lecturers,
    rooms,
    groups,
    filterLabel = 'University Master Grid',
    displayedDays = DAYS_OF_WEEK,
  } = options;

  const courseMap = new Map(courses.map((c) => [c.id, c]));
  const lecturerMap = new Map(lecturers.map((l) => [l.id, l]));
  const roomMap = new Map(rooms.map((r) => [r.id, r]));
  const groupMap = new Map(groups.map((g) => [g.id, g]));

  const headerSlotsHtml = TIME_SLOTS.map(
    (slot) => `
      <th>
        <div class="slot-time">${escapeHtml(slot.timeLabel)}</div>
        <div class="slot-num">Slot ${slot.slotIndex + 1}</div>
      </th>`
  ).join('');

  const bodyRowsHtml = displayedDays
    .map((day) => {
      const slotCells = TIME_SLOTS.map((slot) => {
        const starting = entries.filter(
          (e) => e.day === day && e.startSlotIndex === slot.slotIndex
        );
        const continuing = entries.filter(
          (e) =>
            e.day === day &&
            e.startSlotIndex < slot.slotIndex &&
            e.startSlotIndex + e.durationSlots > slot.slotIndex
        );

        const startCards = starting
          .map((session) => {
            const course = courseMap.get(session.courseId);
            const room = roomMap.get(session.roomId);
            const lecturer = lecturerMap.get(session.lecturerId);
            const group = groupMap.get(session.studentGroupId);
            const code = course?.code || session.courseId;
            const palette = getPrintCardPalette(code);
            const typeLabel = session.sessionType === 'LAB' ? 'LAB' : 'LEC';

            return `
              <div class="card" style="background:${palette.bg};border-color:${palette.border};color:${palette.text};">
                <div class="card-head">
                  <span class="card-code">${escapeHtml(code)}</span>
                  <span class="card-badge">${session.isLocked ? '&#128274; ' : ''}${typeLabel} ${session.durationSlots}h</span>
                </div>
                <div class="card-title">${escapeHtml(course?.title || '')}</div>
                <div class="card-meta">${escapeHtml(room?.code || session.roomId)} (${room?.capacity ?? '-'}s)</div>
                <div class="card-meta">${escapeHtml(shortenLecturerName(lecturer?.name))}</div>
                <div class="card-meta muted">${escapeHtml(group?.code || group?.name || session.studentGroupId)}</div>
              </div>`;
          })
          .join('');

        const contCards = continuing
          .map((session) => {
            const course = courseMap.get(session.courseId);
            const room = roomMap.get(session.roomId);
            const group = groupMap.get(session.studentGroupId);
            const code = course?.code || session.courseId;
            const palette = getPrintCardPalette(code);

            return `
              <div class="card cont" style="background:${palette.bg};border-color:${palette.border};color:${palette.text};">
                <div class="card-head">
                  <span class="card-code">${escapeHtml(code)}</span>
                  <span class="card-badge">Cont'd (${session.durationSlots}h)</span>
                </div>
                <div class="card-meta muted">${escapeHtml(room?.code || session.roomId)} · ${escapeHtml(group?.code || group?.name || session.studentGroupId)}</div>
              </div>`;
          })
          .join('');

        return `<td>${startCards}${contCards}</td>`;
      }).join('');

      return `
        <tr>
          <td class="day-cell">${escapeHtml(day)}</td>
          ${slotCells}
        </tr>`;
    })
    .join('');

  const dayOrder = new Map(DAYS_OF_WEEK.map((d, idx) => [d, idx]));
  const sortedEntries = [...entries].sort((a, b) => {
    const dayDiff = (dayOrder.get(a.day) ?? 99) - (dayOrder.get(b.day) ?? 99);
    if (dayDiff !== 0) return dayDiff;
    if (a.startSlotIndex !== b.startSlotIndex) return a.startSlotIndex - b.startSlotIndex;
    const codeA = courseMap.get(a.courseId)?.code || a.courseId;
    const codeB = courseMap.get(b.courseId)?.code || b.courseId;
    return codeA.localeCompare(codeB);
  });

  const detailRowsHtml = sortedEntries
    .map((entry, idx) => {
      const course = courseMap.get(entry.courseId);
      const lecturer = lecturerMap.get(entry.lecturerId);
      const room = roomMap.get(entry.roomId);
      const group = groupMap.get(entry.studentGroupId);
      const start = TIME_SLOTS[entry.startSlotIndex]?.startTime || '';
      const end =
        TIME_SLOTS[Math.min(TIME_SLOTS.length - 1, entry.startSlotIndex + entry.durationSlots - 1)]
          ?.endTime || '';

      return `
        <tr>
          <td style="text-align:center;">${idx + 1}</td>
          <td><strong>${escapeHtml(entry.day)}</strong></td>
          <td style="white-space:nowrap;">${escapeHtml(start)} - ${escapeHtml(end)}</td>
          <td style="text-align:center;">${entry.durationSlots}h</td>
          <td><strong>${escapeHtml(course?.code || entry.courseId)}</strong></td>
          <td>${escapeHtml(course?.title || 'N/A')}</td>
          <td>${escapeHtml(entry.sessionType)}</td>
          <td>${escapeHtml(group?.code || group?.name || entry.studentGroupId)}</td>
          <td>${escapeHtml(room?.code || entry.roomId)}${room?.building ? ` (${escapeHtml(room.building)})` : ''}</td>
          <td>${escapeHtml(lecturer?.name || entry.lecturerId)}</td>
          <td>${entry.isLocked ? 'Locked' : 'Scheduled'}</td>
        </tr>`;
    })
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>CHAU Timetable — ${escapeHtml(filterLabel)}</title>
  <style>
    @page {
      size: A3 landscape;
      margin: 8mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    body {
      margin: 0;
      padding: 12px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      font-size: 11px;
    }
    .header {
      background: #0f172a;
      color: #ffffff;
      padding: 14px 18px;
      border-radius: 8px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 12px;
    }
    .header h1 {
      margin: 0;
      font-size: 18px;
      letter-spacing: 0.03em;
    }
    .header p {
      margin: 3px 0 0;
      font-size: 11px;
      color: #cbd5e1;
    }
    .header .meta {
      text-align: right;
      font-size: 10.5px;
      color: #e2e8f0;
      line-height: 1.5;
    }
    table.grid {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
    }
    table.grid th,
    table.grid td {
      border: 1px solid #cbd5e1;
      vertical-align: top;
      padding: 4px;
    }
    table.grid thead th {
      background: #1e293b;
      color: #ffffff;
      text-align: center;
      vertical-align: middle;
      padding: 6px 3px;
    }
    table.grid thead th:first-child {
      width: 78px;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }
    .slot-time {
      font-size: 9.5px;
      font-weight: 700;
      white-space: nowrap;
    }
    .slot-num {
      font-size: 8.5px;
      color: #94a3b8;
      margin-top: 1px;
    }
    .day-cell {
      background: #f1f5f9;
      text-align: center;
      vertical-align: middle !important;
      font-weight: 800;
      font-size: 12px;
      color: #0f172a;
    }
    tr {
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .card {
      border: 1px solid #94a3b8;
      border-left-width: 3px;
      border-radius: 5px;
      padding: 4px 5px;
      margin-bottom: 4px;
      font-size: 8.5px;
      line-height: 1.25;
    }
    .card:last-child {
      margin-bottom: 0;
    }
    .card.cont {
      border-style: dashed;
      opacity: 0.9;
    }
    .card-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 2px;
      margin-bottom: 2px;
    }
    .card-code {
      font-weight: 800;
      font-size: 9px;
    }
    .card-badge {
      font-size: 7px;
      font-weight: 700;
      background: rgba(255, 255, 255, 0.8);
      padding: 1px 3px;
      border-radius: 3px;
      white-space: nowrap;
    }
    .card-title {
      font-weight: 600;
      color: #1e293b;
      margin-bottom: 2px;
    }
    .card-meta {
      color: #334155;
      font-size: 8px;
    }
    .card-meta.muted {
      color: #475569;
    }
    .empty-msg {
      padding: 18px;
      text-align: center;
      color: #64748b;
      border: 1px dashed #cbd5e1;
      border-radius: 6px;
      margin-top: 10px;
    }
    .signoff {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 28px;
      margin-top: 22px;
      padding-top: 12px;
      border-top: 1px solid #cbd5e1;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .sig-line {
      height: 28px;
      border-bottom: 1px dashed #64748b;
      margin-bottom: 5px;
    }
    .sig-title {
      font-weight: 700;
      font-size: 10px;
      color: #0f172a;
    }
    .sig-name {
      font-weight: 600;
      font-size: 10px;
      color: #1e293b;
    }
    .sig-role {
      font-size: 9px;
      color: #64748b;
    }
    .page-break {
      page-break-before: always;
      break-before: page;
    }
    .section-title {
      background: #0f172a;
      color: #ffffff;
      padding: 8px 14px;
      border-radius: 6px;
      font-size: 13px;
      font-weight: 700;
      margin-bottom: 10px;
      letter-spacing: 0.03em;
    }
    table.details {
      width: 100%;
      border-collapse: collapse;
      font-size: 9.5px;
    }
    table.details th,
    table.details td {
      border: 1px solid #cbd5e1;
      padding: 5px 6px;
      text-align: left;
    }
    table.details thead th {
      background: #1e293b;
      color: #ffffff;
      font-weight: 700;
    }
    table.details tbody tr:nth-child(even) {
      background: #f8fafc;
    }
    .footer-note {
      margin-top: 10px;
      font-size: 9px;
      color: #64748b;
      display: flex;
      justify-content: space-between;
    }
    @media print {
      body {
        padding: 0;
      }
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1>CHALIMBANA UNIVERSITY (CHAU)</h1>
      <p>DIRECTORATE OF ACADEMIC AFFAIRS &middot; OFFICIAL ACADEMIC TIMETABLE (07:00 &ndash; 18:00)</p>
      <p style="color:#c7d2fe;">Academic Year: ${escapeHtml(timetable.academicYear)} &middot; Semester ${timetable.semester} &middot; View: ${escapeHtml(filterLabel)}</p>
    </div>
    <div class="meta">
      <div><strong>Status:</strong> ${escapeHtml(timetable.status)}</div>
      <div><strong>Sessions:</strong> ${entries.length} &middot; <strong>Hard Clashes:</strong> ${timetable.stats.hardConflictsCount}</div>
      <div><strong>Printed:</strong> ${escapeHtml(new Date().toLocaleDateString())}</div>
    </div>
  </div>

  <table class="grid">
    <thead>
      <tr>
        <th>Day</th>
        ${headerSlotsHtml}
      </tr>
    </thead>
    <tbody>
      ${bodyRowsHtml}
    </tbody>
  </table>

  ${entries.length === 0 ? '<div class="empty-msg">No sessions match the selected timetable filter.</div>' : ''}

  <div class="signoff">
    <div>
      <div class="sig-title">Prepared by:</div>
      <div class="sig-line"></div>
      <div class="sig-name">Mrs. Ruth Kalumba</div>
      <div class="sig-role">Academic Registrar &amp; Timetable Coordinator</div>
    </div>
    <div>
      <div class="sig-title">Reviewed by:</div>
      <div class="sig-line"></div>
      <div class="sig-name">Prof. Donald Zulu</div>
      <div class="sig-role">Dean, School of Science, Tech &amp; Engineering</div>
    </div>
    <div>
      <div class="sig-title">Approved by Senate:</div>
      <div class="sig-line"></div>
      <div class="sig-name">Vice Chancellor / Senate Secretariat</div>
      <div class="sig-role">Chalimbana University</div>
    </div>
  </div>

  <div class="footer-note">
    <span>Version: ${escapeHtml(timetable.name)}</span>
    <span>Verified Against University Scheduling Constraints</span>
  </div>

  ${
    entries.length > 0
      ? `
  <div class="page-break"></div>
  <div class="section-title">DETAILED SESSION SCHEDULE &mdash; ${escapeHtml(filterLabel.toUpperCase())}</div>
  <table class="details">
    <thead>
      <tr>
        <th style="width:28px;text-align:center;">#</th>
        <th>Day</th>
        <th>Time Window</th>
        <th style="width:38px;text-align:center;">Dur.</th>
        <th>Code</th>
        <th>Course Title</th>
        <th>Type</th>
        <th>Cohort</th>
        <th>Venue (Building)</th>
        <th>Lecturer</th>
        <th>Status</th>
      </tr>
    </thead>
    <tbody>
      ${detailRowsHtml}
    </tbody>
  </table>`
      : ''
  }
</body>
</html>`;
}

export function buildExamDietPrintHtml(
  exams: ExamDietEntry[],
  filterLabel = 'All Scheduled Papers',
  examRules: ExamRule[] = []
): string {
  const orderedRules = sortExamRules(examRules);
  const rulesHtml =
    orderedRules.length > 0
      ? `
  <div class="rules-page">
    <h2 class="rules-heading">NOTE TO CANDIDATES</h2>
    <ol class="rules-list">
      ${orderedRules
        .map((rule, idx) => {
          const rendered = parseRuleSegments(rule.text, rule.underlinedTerms)
            .map((seg) =>
              seg.underlined
                ? `<span class="rule-underline">${escapeHtml(seg.text)}</span>`
                : escapeHtml(seg.text)
            )
            .join('');
          return `<li><span class="rule-num">${idx + 1}.</span><span class="rule-text">${rendered}</span></li>`;
        })
        .join('')}
    </ol>
  </div>`
      : '';
  const rowsHtml = exams
    .map(
      (paper, idx) => `
      <tr>
        <td style="text-align:center;">${idx + 1}</td>
        <td><strong>${escapeHtml(paper.date)}</strong><div class="sub">${escapeHtml(paper.day)}</div></td>
        <td><span class="pill ${paper.session.includes('MORNING') ? 'morning' : 'afternoon'}">${escapeHtml(paper.session)}</span></td>
        <td><strong class="code">${escapeHtml(paper.courseCode)}</strong><div>${escapeHtml(paper.courseTitle)}</div></td>
        <td><strong>${escapeHtml(paper.cohort)}</strong><div class="sub">${paper.candidateCount} Seated</div></td>
        <td><strong>${escapeHtml(paper.roomCode)}</strong><div class="sub">${escapeHtml(paper.building)}</div></td>
        <td>${escapeHtml(paper.chiefInvigilator)}</td>
      </tr>`
    )
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>CHAU Examination Timetable Diet</title>
  <style>
    @page {
      size: A4 landscape;
      margin: 10mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    body {
      margin: 0;
      padding: 12px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      font-size: 11px;
    }
    .header {
      background: #0f172a;
      color: #ffffff;
      padding: 14px 18px;
      border-radius: 8px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 12px;
    }
    .header h1 {
      margin: 0;
      font-size: 17px;
      letter-spacing: 0.03em;
    }
    .header p {
      margin: 3px 0 0;
      font-size: 10.5px;
      color: #cbd5e1;
    }
    .meta {
      text-align: right;
      font-size: 10.5px;
      color: #e2e8f0;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    th, td {
      border: 1px solid #cbd5e1;
      padding: 7px 9px;
      text-align: left;
      vertical-align: middle;
    }
    thead th {
      background: #1e293b;
      color: #ffffff;
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    tbody tr:nth-child(even) {
      background: #f8fafc;
    }
    .sub {
      font-size: 9.5px;
      color: #64748b;
      margin-top: 2px;
    }
    .code {
      color: #3730a3;
      display: block;
    }
    .pill {
      display: inline-block;
      padding: 2px 7px;
      border-radius: 999px;
      font-size: 9px;
      font-weight: 700;
    }
    .pill.morning {
      background: #fef3c7;
      color: #92400e;
      border: 1px solid #fde68a;
    }
    .pill.afternoon {
      background: #e0e7ff;
      color: #3730a3;
      border: 1px solid #c7d2fe;
    }
    .note {
      margin-top: 12px;
      font-size: 9.5px;
      color: #475569;
      font-style: italic;
    }
    .rules-page {
      page-break-before: always;
      break-before: page;
      margin-top: 22px;
      padding: 20px 26px;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      background: #ffffff;
      font-family: Georgia, "Times New Roman", Times, serif;
    }
    .rules-heading {
      margin: 0 0 14px;
      font-size: 16px;
      font-weight: 800;
      color: #0b1d3d;
      text-decoration: underline;
      text-underline-offset: 4px;
      letter-spacing: 0.02em;
    }
    .rules-list {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .rules-list li {
      display: flex;
      gap: 10px;
      margin-bottom: 10px;
      color: #dc0a0a;
      font-size: 12px;
      font-weight: 700;
      line-height: 1.5;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .rules-list li:last-child {
      margin-bottom: 0;
    }
    .rule-num {
      min-width: 18px;
      flex-shrink: 0;
    }
    .rule-text {
      flex: 1;
    }
    .rule-underline {
      text-decoration: underline;
      text-underline-offset: 3px;
    }
    @media print {
      body { padding: 0; }
      .rules-page {
        border: none;
        padding: 12px 18px;
        margin-top: 0;
      }
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1>CHALIMBANA UNIVERSITY (CHAU)</h1>
      <p>EXAMINATIONS COUNCIL &middot; 2026/2027 SEMESTER 1 EXAMINATION TIMETABLE DIET</p>
      <p style="color:#c7d2fe;">Scope: ${escapeHtml(filterLabel)}</p>
    </div>
    <div class="meta">
      <div><strong>Total Papers:</strong> ${exams.length}</div>
      <div><strong>Printed:</strong> ${escapeHtml(new Date().toLocaleDateString())}</div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th style="width:32px;text-align:center;">#</th>
        <th>Date &amp; Day</th>
        <th>Session Window</th>
        <th>Course Paper</th>
        <th>Cohort &amp; Candidates</th>
        <th>Examination Venue</th>
        <th>Chief Invigilator</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml || '<tr><td colspan="7" style="text-align:center;color:#64748b;padding:18px;">No examination papers match the current filter.</td></tr>'}
    </tbody>
  </table>

  <div class="note">
    Candidates must report to designated examination venues 30 minutes prior to session start.
  </div>
  ${rulesHtml}
</body>
</html>`;
}

export function triggerIframePrint(iframe: HTMLIFrameElement | null): boolean {
  try {
    const win = iframe?.contentWindow;
    if (!win || typeof win.print !== 'function') {
      return false;
    }
    win.focus();
    win.print();
    return true;
  } catch {
    return false;
  }
}
