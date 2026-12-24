import test from 'node:test';
import assert from 'node:assert/strict';
import {
  shouldShowExamRules,
  canManageExamRules,
  validateExamRuleInput,
  parseUnderlinedTermsInput,
  parseRuleSegments,
  reorderExamRules
} from './examRules';
import { SEED_EXAM_RULES } from '../data/seedData';

test('shouldShowExamRules returns true exclusively for STUDENT', () => {
  assert.equal(shouldShowExamRules('STUDENT'), true);
  assert.equal(shouldShowExamRules('ADMIN'), false);
  assert.equal(shouldShowExamRules('HOD'), false);
  assert.equal(shouldShowExamRules('LECTURER'), false);
});

test('canManageExamRules returns true exclusively for ADMIN', () => {
  assert.equal(canManageExamRules('ADMIN'), true);
  assert.equal(canManageExamRules('STUDENT'), false);
  assert.equal(canManageExamRules('HOD'), false);
  assert.equal(canManageExamRules('LECTURER'), false);
});

test('validateExamRuleInput enforces non-empty and length bounds', () => {
  assert.equal(validateExamRuleInput('   ').valid, false);
  assert.equal(validateExamRuleInput('abc').valid, false);
  assert.equal(validateExamRuleInput('A'.repeat(601)).valid, false);
  assert.equal(validateExamRuleInput('NO PHONES ALLOWED IN EXAM ROOM.').valid, true);
});

test('parseUnderlinedTermsInput trims and drops empty terms', () => {
  assert.deepEqual(
    parseUnderlinedTermsInput(' EXAMINATION SLIP , , STUDENT IDENTITY CARD '),
    ['EXAMINATION SLIP', 'STUDENT IDENTITY CARD']
  );
  assert.deepEqual(parseUnderlinedTermsInput('   '), []);
});

test('parseRuleSegments marks specified key phrases as underlined safely', () => {
  const segments = parseRuleSegments(
    'EVERY CANDIDATE MUST CARRY AN EXAMINATION SLIP AND THE STUDENT IDENTITY CARD.',
    ['EXAMINATION SLIP', 'STUDENT IDENTITY CARD']
  );

  assert.deepEqual(segments, [
    { text: 'EVERY CANDIDATE MUST CARRY AN ', underlined: false },
    { text: 'EXAMINATION SLIP', underlined: true },
    { text: ' AND THE ', underlined: false },
    { text: 'STUDENT IDENTITY CARD', underlined: true },
    { text: '.', underlined: false },
  ]);
});

test('reorderExamRules moves items and re-normalizes order numbering', () => {
  const reordered = reorderExamRules(SEED_EXAM_RULES.slice(0, 3), 2, 0);
  assert.equal(reordered[0].id, 'rule-3');
  assert.equal(reordered[0].order, 1);
  assert.equal(reordered[1].id, 'rule-1');
  assert.equal(reordered[1].order, 2);
  assert.equal(reordered[2].id, 'rule-2');
  assert.equal(reordered[2].order, 3);
});

test('SEED_EXAM_RULES includes all 9 official NOTE TO CANDIDATES rules', () => {
  assert.equal(SEED_EXAM_RULES.length, 9);
  assert.ok(SEED_EXAM_RULES[0].text.includes('EXAMINATION ORIENTATION'));
  assert.ok(SEED_EXAM_RULES[1].text.includes('EXAMINATION SLIP'));
  assert.ok(SEED_EXAM_RULES[1].text.includes('STUDENT IDENTITY CARD'));
  assert.ok(SEED_EXAM_RULES[8].text.includes('09:00 TO 12:00'));
});
