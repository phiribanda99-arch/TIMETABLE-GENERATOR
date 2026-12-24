import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  TimetableEntry,
  Course,
  Lecturer,
  Classroom,
  StudentGroup,
  TimetableVersion,
  DayOfWeek,
  ExamDietEntry,
  ExamRule
} from '../types';
import { DAYS_OF_WEEK, TIME_SLOTS } from '../data/constants';
import { parseRuleSegments, sortExamRules } from './examRules';

export function exportTimetableToExcel(
  timetable: TimetableVersion,
  courses: Course[],
  lecturers: Lecturer[],
  rooms: Classroom[],
  groups: StudentGroup[]
) {
  const courseMap = new Map(courses.map((c) => [c.id, c]));
  const lecturerMap = new Map(lecturers.map((l) => [l.id, l]));
  const roomMap = new Map(rooms.map((r) => [r.id, r]));
  const groupMap = new Map(groups.map((g) => [g.id, g]));

  const workbook = XLSX.utils.book_new();

  // 1. Master Schedule Table
  const masterRows = timetable.entries.map((entry, idx) => {
    const course = courseMap.get(entry.courseId);
    const lecturer = lecturerMap.get(entry.lecturerId);
    const room = roomMap.get(entry.roomId);
    const group = groupMap.get(entry.studentGroupId);
    const timeSlot = TIME_SLOTS[entry.startSlotIndex];
    const endSlot = TIME_SLOTS[Math.min(TIME_SLOTS.length - 1, entry.startSlotIndex + entry.durationSlots - 1)];

    return {
      'S/N': idx + 1,
      'Course Code': course?.code || entry.courseId,
      'Course Title': course?.title || 'N/A',
      'Session Type': entry.sessionType,
      'Student Cohort': group?.name || entry.studentGroupId,
      'Classroom': room?.code || entry.roomId,
      'Building': room?.building || 'N/A',
      'Lecturer': lecturer?.name || entry.lecturerId,
      'Day': entry.day,
      'Start Time': timeSlot?.startTime || 'N/A',
      'End Time': endSlot?.endTime || 'N/A',
      'Duration (Hrs)': entry.durationSlots,
      'Locked/Fixed': entry.isLocked ? 'YES' : 'NO',
    };
  });

  const masterSheet = XLSX.utils.json_to_sheet(masterRows);
  XLSX.utils.book_append_sheet(workbook, masterSheet, 'Master Timetable');

  // 2. Weekly Grid Matrix
  const gridRows: any[] = [];
  for (const day of DAYS_OF_WEEK) {
    for (const slot of TIME_SLOTS) {
      const entriesInSlot = timetable.entries.filter(
        (e) =>
          e.day === day &&
          e.startSlotIndex <= slot.slotIndex &&
          e.startSlotIndex + e.durationSlots > slot.slotIndex
      );

      const cellText = entriesInSlot
        .map((e) => {
          const c = courseMap.get(e.courseId);
          const r = roomMap.get(e.roomId);
          const l = lecturerMap.get(e.lecturerId);
          return `[${c?.code || e.courseId}] ${r?.code} (${l?.name?.split(' ')[0]})`;
        })
        .join('; ');

      gridRows.push({
        Day: day,
        'Time Slot': slot.timeLabel,
        'Active Sessions Count': entriesInSlot.length,
        'Allocations (Course - Room - Lecturer)': cellText || '— Free Slot —',
      });
    }
  }
  const gridSheet = XLSX.utils.json_to_sheet(gridRows);
  XLSX.utils.book_append_sheet(workbook, gridSheet, 'Weekly Grid Schedule');

  // 3. Lecturer Workload Sheet
  const lecturerRows = lecturers.map((lec) => {
    const lecEntries = timetable.entries.filter((e) => e.lecturerId === lec.id);
    const assignedHours = lecEntries.reduce((sum, e) => sum + e.durationSlots, 0);
    return {
      'Staff ID': lec.staffId,
      'Lecturer Name': lec.name,
      'Designation': lec.designation,
      'Max Weekly Hours': lec.maxWeeklyHours,
      'Scheduled Hours': assignedHours,
      'Utilization %': Math.round((assignedHours / (lec.maxWeeklyHours || 1)) * 100),
      'Status': assignedHours > lec.maxWeeklyHours ? 'OVERLOAD' : 'NORMAL',
    };
  });
  const lecturerSheet = XLSX.utils.json_to_sheet(lecturerRows);
  XLSX.utils.book_append_sheet(workbook, lecturerSheet, 'Lecturer Workloads');

  // 4. Room Utilization Sheet
  const roomRows = rooms.map((rm) => {
    const rmEntries = timetable.entries.filter((e) => e.roomId === rm.id);
    const bookedHours = rmEntries.reduce((sum, e) => sum + e.durationSlots, 0);
    const totalCapHours = DAYS_OF_WEEK.length * TIME_SLOTS.length; // 5 days * 11 slots (07:00 - 18:00) = 55 hrs
    return {
      'Room Code': rm.code,
      'Room Name': rm.name,
      'Type': rm.roomType,
      'Capacity': rm.capacity,
      'Building': rm.building,
      'Booked Hours': bookedHours,
      'Capacity (Weekly Hours)': totalCapHours,
      'Utilization %': Math.round((bookedHours / totalCapHours) * 100),
    };
  });
  const roomSheet = XLSX.utils.json_to_sheet(roomRows);
  XLSX.utils.book_append_sheet(workbook, roomSheet, 'Room Utilization');

  // Export binary
  const fileName = `CHAU_Timetable_${timetable.academicYear.replace('/', '-')}_Sem${timetable.semester}_v${timetable.id.slice(-4)}.xlsx`;
  XLSX.writeFile(workbook, fileName);
}

export function exportTimetableToCSV(
  entries: TimetableEntry[],
  courses: Course[],
  lecturers: Lecturer[],
  rooms: Classroom[],
  groups: StudentGroup[],
  filename = 'timetable_export.csv'
) {
  const courseMap = new Map(courses.map((c) => [c.id, c]));
  const lecturerMap = new Map(lecturers.map((l) => [l.id, l]));
  const roomMap = new Map(rooms.map((r) => [r.id, r]));
  const groupMap = new Map(groups.map((g) => [g.id, g]));

  const headers = [
    'Course Code',
    'Course Title',
    'Session Type',
    'Cohort',
    'Lecturer',
    'Room',
    'Building',
    'Day',
    'Time Window',
    'Duration (Hours)',
  ];

  const rows = entries.map((e) => {
    const c = courseMap.get(e.courseId);
    const l = lecturerMap.get(e.lecturerId);
    const r = roomMap.get(e.roomId);
    const g = groupMap.get(e.studentGroupId);
    const start = TIME_SLOTS[e.startSlotIndex]?.startTime || '';
    const end = TIME_SLOTS[Math.min(TIME_SLOTS.length - 1, e.startSlotIndex + e.durationSlots - 1)]?.endTime || '';

    return [
      `"${c?.code || ''}"`,
      `"${c?.title || ''}"`,
      `"${e.sessionType}"`,
      `"${g?.name || ''}"`,
      `"${l?.name || ''}"`,
      `"${r?.code || ''}"`,
      `"${r?.building || ''}"`,
      `"${e.day}"`,
      `"${start} - ${end}"`,
      e.durationSlots,
    ].join(',');
  });

  const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n');
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export interface TimetablePdfOptions {
  timetable: TimetableVersion;
  entries: TimetableEntry[];
  courses: Course[];
  lecturers: Lecturer[];
  rooms: Classroom[];
  groups: StudentGroup[];
  filterLabel?: string;
  displayedDays?: DayOfWeek[];
  filename?: string;
}

export function sanitizePdfFilename(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/\.pdf$/i, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_');
  return `${cleaned || 'CHAU_Timetable'}.pdf`;
}

function shortenLecturerName(name?: string): string {
  if (!name) return '';
  return name.replace(/^(Dr\.|Prof\.|Mr\.|Mrs\.|Ms\.)\s+/i, '');
}

function triggerPdfBlobDownload(doc: jsPDF, filename: string): void {
  const blob = doc.output('blob');
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildTimetablePdfRows(
  entries: TimetableEntry[],
  courses: Course[],
  lecturers: Lecturer[],
  rooms: Classroom[],
  groups: StudentGroup[],
  displayedDays: DayOfWeek[] = DAYS_OF_WEEK
): string[][] {
  const courseMap = new Map(courses.map((c) => [c.id, c]));
  const lecturerMap = new Map(lecturers.map((l) => [l.id, l]));
  const roomMap = new Map(rooms.map((r) => [r.id, r]));
  const groupMap = new Map(groups.map((g) => [g.id, g]));

  return displayedDays.map((day) => {
    const row: string[] = [day];

    for (const slot of TIME_SLOTS) {
      const starting = entries.filter(
        (e) => e.day === day && e.startSlotIndex === slot.slotIndex
      );
      const continuing = entries.filter(
        (e) =>
          e.day === day &&
          e.startSlotIndex < slot.slotIndex &&
          e.startSlotIndex + e.durationSlots > slot.slotIndex
      );

      const cellBlocks: string[] = [];

      for (const s of starting) {
        const course = courseMap.get(s.courseId);
        const room = roomMap.get(s.roomId);
        const lecturer = lecturerMap.get(s.lecturerId);
        const group = groupMap.get(s.studentGroupId);
        const typeTag = s.sessionType === 'LAB' ? 'Lab' : 'Lec';
        const lockTag = s.isLocked ? ' [P]' : '';

        cellBlocks.push(
          [
            `${course?.code || s.courseId} (${typeTag} ${s.durationSlots}h)${lockTag}`,
            `${room?.code || s.roomId} | ${group?.code || group?.name || s.studentGroupId}`,
            shortenLecturerName(lecturer?.name),
          ]
            .filter(Boolean)
            .join('\n')
        );
      }

      for (const c of continuing) {
        const course = courseMap.get(c.courseId);
        const room = roomMap.get(c.roomId);
        const group = groupMap.get(c.studentGroupId);
        cellBlocks.push(
          `${course?.code || c.courseId} (Cont'd ${c.durationSlots}h)\n${room?.code || c.roomId} | ${group?.code || group?.name || c.studentGroupId}`
        );
      }

      row.push(cellBlocks.join('\n---\n'));
    }

    return row;
  });
}

function drawFooter(doc: jsPDF, label: string): void {
  const pageCount = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(label, 12, pageHeight - 7);
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - 12, pageHeight - 7, { align: 'right' });
  }
}

export function createTimetablePdfDocument(options: TimetablePdfOptions): jsPDF {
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

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a3',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const courseMap = new Map(courses.map((c) => [c.id, c]));
  const lecturerMap = new Map(lecturers.map((l) => [l.id, l]));
  const roomMap = new Map(rooms.map((r) => [r.id, r]));
  const groupMap = new Map(groups.map((g) => [g.id, g]));

  // Official university header band
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 29, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('CHALIMBANA UNIVERSITY (CHAU)', 12, 11);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(203, 213, 225);
  doc.text('DIRECTORATE OF ACADEMIC AFFAIRS  |  OFFICIAL ACADEMIC TIMETABLE (07:00 - 18:00)', 12, 18);

  doc.setFontSize(9);
  doc.setTextColor(199, 210, 254);
  doc.text(
    `Academic Year: ${timetable.academicYear}  |  Semester ${timetable.semester}  |  View: ${filterLabel}`,
    12,
    24
  );

  doc.setTextColor(226, 232, 240);
  doc.text(
    `Status: ${timetable.status}  |  Sessions: ${entries.length}  |  Conflicts: ${timetable.stats.hardConflictsCount}`,
    pageWidth - 12,
    14,
    { align: 'right' }
  );
  doc.text(
    `Generated: ${new Date().toLocaleDateString()}`,
    pageWidth - 12,
    21,
    { align: 'right' }
  );

  // Page 1: Weekly Matrix Table (Day-only labels, 11 hourly slots 07:00-18:00)
  const head = [
    [
      'DAY',
      ...TIME_SLOTS.map((slot) => `${slot.startTime}-${slot.endTime}\nSlot ${slot.slotIndex + 1}`),
    ],
  ];
  const body = buildTimetablePdfRows(entries, courses, lecturers, rooms, groups, displayedDays);

  autoTable(doc, {
    startY: 34,
    head,
    body,
    theme: 'grid',
    margin: { left: 10, right: 10, bottom: 26 },
    styles: {
      fontSize: 6.5,
      cellPadding: 1.8,
      valign: 'top',
      overflow: 'linebreak',
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      textColor: [30, 41, 59],
    },
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7,
      halign: 'center',
      valign: 'middle',
      cellPadding: 2.2,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: {
        cellWidth: 24,
        fontStyle: 'bold',
        fontSize: 8.5,
        halign: 'center',
        valign: 'middle',
        fillColor: [241, 245, 249],
        textColor: [15, 23, 42],
      },
    },
  });

  // Official sign-off strip below the grid when space allows
  const finalY = (doc as any).lastAutoTable?.finalY ?? 180;
  const pageHeight = doc.internal.pageSize.getHeight();
  const signY = Math.min(finalY + 14, pageHeight - 22);
  if (finalY + 24 < pageHeight - 10) {
    const colW = (pageWidth - 40) / 3;
    const labels = [
      ['Prepared by:', 'Mrs. Ruth Kalumba — Academic Registrar'],
      ['Reviewed by:', 'Prof. Donald Zulu — Dean, FSTE'],
      ['Approved by Senate:', 'Vice Chancellor / Senate Secretariat'],
    ];
    doc.setDrawColor(148, 163, 184);
    labels.forEach(([title, person], idx) => {
      const x = 14 + idx * (colW + 6);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      doc.text(title, x, signY);
      doc.line(x, signY + 8, x + colW - 8, signY + 8);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(71, 85, 105);
      doc.text(person, x, signY + 12);
    });
  }

  // Page 2: Detailed Session Listing for unambiguous full titles & venue lookup
  if (entries.length > 0) {
    doc.addPage('a3', 'landscape');
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, pageWidth, 18, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(`DETAILED SESSION SCHEDULE — ${filterLabel.toUpperCase()}`, 12, 11.5);

    const dayOrder = new Map(DAYS_OF_WEEK.map((d, idx) => [d, idx]));
    const sortedEntries = [...entries].sort((a, b) => {
      const dayDiff = (dayOrder.get(a.day) ?? 99) - (dayOrder.get(b.day) ?? 99);
      if (dayDiff !== 0) return dayDiff;
      if (a.startSlotIndex !== b.startSlotIndex) return a.startSlotIndex - b.startSlotIndex;
      const codeA = courseMap.get(a.courseId)?.code || a.courseId;
      const codeB = courseMap.get(b.courseId)?.code || b.courseId;
      return codeA.localeCompare(codeB);
    });

    const detailRows = sortedEntries.map((entry, idx) => {
      const course = courseMap.get(entry.courseId);
      const lecturer = lecturerMap.get(entry.lecturerId);
      const room = roomMap.get(entry.roomId);
      const group = groupMap.get(entry.studentGroupId);
      const start = TIME_SLOTS[entry.startSlotIndex]?.startTime || '';
      const end =
        TIME_SLOTS[Math.min(TIME_SLOTS.length - 1, entry.startSlotIndex + entry.durationSlots - 1)]
          ?.endTime || '';

      return [
        String(idx + 1),
        entry.day,
        `${start} - ${end}`,
        `${entry.durationSlots}h`,
        course?.code || entry.courseId,
        course?.title || 'N/A',
        entry.sessionType,
        group?.code || group?.name || entry.studentGroupId,
        `${room?.code || entry.roomId}${room?.building ? ` (${room.building})` : ''}`,
        lecturer?.name || entry.lecturerId,
        entry.isLocked ? 'Locked' : 'Scheduled',
      ];
    });

    autoTable(doc, {
      startY: 24,
      head: [[
        '#',
        'Day',
        'Time Window',
        'Dur.',
        'Code',
        'Course Title',
        'Type',
        'Cohort',
        'Venue (Building)',
        'Lecturer',
        'Status',
      ]],
      body: detailRows,
      theme: 'striped',
      margin: { left: 10, right: 10, bottom: 16 },
      styles: {
        fontSize: 7.5,
        cellPadding: 2,
        textColor: [30, 41, 59],
      },
      headStyles: {
        fillColor: [30, 41, 59],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
    });
  }

  drawFooter(
    doc,
    `Chalimbana University · ${timetable.name} · Official PDF Export`
  );

  return doc;
}

export function exportTimetableToPDF(options: TimetablePdfOptions): string {
  const defaultName = `CHAU_Timetable_${options.timetable.academicYear.replace('/', '-')}_Sem${options.timetable.semester}_${options.filterLabel || 'Master'}`;
  const filename = sanitizePdfFilename(options.filename || defaultName);
  const doc = createTimetablePdfDocument({ ...options, filename });
  triggerPdfBlobDownload(doc, filename);
  return filename;
}

export function createExamDietPdfDocument(
  exams: ExamDietEntry[],
  filterLabel = 'All Scheduled Papers',
  examRules: ExamRule[] = []
): jsPDF {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 26, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('CHALIMBANA UNIVERSITY (CHAU)', 12, 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(203, 213, 225);
  doc.text('EXAMINATIONS COUNCIL  |  2026/2027 SEMESTER 1 EXAMINATION TIMETABLE DIET', 12, 16.5);

  doc.setFontSize(8.5);
  doc.setTextColor(199, 210, 254);
  doc.text(`Scope: ${filterLabel}  |  Total Papers: ${exams.length}`, 12, 22);
  doc.setTextColor(226, 232, 240);
  doc.text(`Generated: ${new Date().toLocaleDateString()}`, pageWidth - 12, 22, { align: 'right' });

  const body = exams.map((paper, idx) => [
    String(idx + 1),
    `${paper.date}\n${paper.day}`,
    paper.session,
    `${paper.courseCode}\n${paper.courseTitle}`,
    `${paper.cohort}\n(${paper.candidateCount} Seated)`,
    `${paper.roomCode}\n${paper.building}`,
    paper.chiefInvigilator,
  ]);

  autoTable(doc, {
    startY: 31,
    head: [['#', 'Date & Day', 'Session Window', 'Course Paper', 'Cohort & Candidates', 'Venue', 'Chief Invigilator']],
    body,
    theme: 'grid',
    margin: { left: 10, right: 10, bottom: 16 },
    styles: {
      fontSize: 8,
      cellPadding: 2.5,
      valign: 'middle',
      textColor: [30, 41, 59],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
  });

  const orderedRules = sortExamRules(examRules);
  if (orderedRules.length > 0) {
    doc.addPage('a4', 'landscape');
    const marginX = 16;
    const maxWidth = pageWidth - marginX * 2 - 8;
    const pageHeight = doc.internal.pageSize.getHeight();
    let y = 20;

    // Dark navy underlined heading matching reference NOTE TO CANDIDATES
    doc.setFont('times', 'bold');
    doc.setFontSize(15);
    doc.setTextColor(11, 29, 61);
    const headingText = 'NOTE TO CANDIDATES';
    doc.text(headingText, marginX, y);
    const headingWidth = doc.getTextWidth(headingText);
    doc.setDrawColor(11, 29, 61);
    doc.setLineWidth(0.5);
    doc.line(marginX, y + 1.2, marginX + headingWidth, y + 1.2);
    y += 11;

    doc.setFont('times', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(220, 10, 10);

    orderedRules.forEach((rule, idx) => {
      const plainText = parseRuleSegments(rule.text, rule.underlinedTerms)
        .map((seg) => seg.text)
        .join('');
      const wrapped = doc.splitTextToSize(plainText, maxWidth) as string[];
      const blockHeight = wrapped.length * 5.8 + 4;

      if (y + blockHeight > pageHeight - 16) {
        doc.addPage('a4', 'landscape');
        y = 20;
        doc.setFont('times', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(220, 10, 10);
      }

      doc.text(`${idx + 1}.`, marginX, y);
      doc.text(wrapped, marginX + 8, y);
      y += blockHeight;
    });
  }

  drawFooter(
    doc,
    'Candidates must report to designated examination venues 30 minutes prior to session start.'
  );

  return doc;
}

export function exportExamDietToPDF(
  exams: ExamDietEntry[],
  filterLabel = 'All Scheduled Papers',
  filename = 'CHAU_Examination_Diet_2026_2027_Sem1.pdf',
  examRules: ExamRule[] = []
): string {
  const safeName = sanitizePdfFilename(filename);
  const doc = createExamDietPdfDocument(exams, filterLabel, examRules);
  triggerPdfBlobDownload(doc, safeName);
  return safeName;
}

