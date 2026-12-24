import React, { useEffect, useState } from 'react';
import {
  X,
  Plus,
  Pencil,
  Trash2,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  Eye,
  ListChecks,
  Check
} from 'lucide-react';
import { ExamRule } from '../types';
import {
  parseUnderlinedTermsInput,
  sortExamRules,
  validateExamRuleInput
} from '../engine/examRules';
import { ExamRulesNotice } from './ExamRulesNotice';

interface ExamRulesManagerModalProps {
  rules: ExamRule[];
  onAdd: (text: string, underlinedTerms: string[]) => boolean;
  onUpdate: (id: string, text: string, underlinedTerms: string[]) => boolean;
  onDelete: (id: string) => boolean;
  onMove: (id: string, direction: 'up' | 'down') => boolean;
  onReset: () => boolean;
  onClose: () => void;
}

export const ExamRulesManagerModal: React.FC<ExamRulesManagerModalProps> = ({
  rules,
  onAdd,
  onUpdate,
  onDelete,
  onMove,
  onReset,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'manage' | 'preview'>('manage');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [ruleText, setRuleText] = useState('');
  const [underlinedInput, setUnderlinedInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const orderedRules = sortExamRules(rules);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const showTempStatus = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage((prev) => (prev === msg ? null : prev)), 2500);
  };

  const resetForm = () => {
    setEditingId(null);
    setRuleText('');
    setUnderlinedInput('');
    setError(null);
  };

  const handleStartEdit = (rule: ExamRule) => {
    setEditingId(rule.id);
    setRuleText(rule.text);
    setUnderlinedInput((rule.underlinedTerms || []).join(', '));
    setError(null);
    setConfirmDeleteId(null);
    setActiveTab('manage');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateExamRuleInput(ruleText);
    if (!validation.valid) {
      setError(validation.error || 'Please enter a valid rule.');
      return;
    }

    const terms = parseUnderlinedTermsInput(underlinedInput);
    const ok = editingId
      ? onUpdate(editingId, ruleText, terms)
      : onAdd(ruleText, terms);

    if (!ok) {
      setError('Only administrators can create or edit examination rules.');
      return;
    }

    showTempStatus(editingId ? 'Rule updated for student exam timetables.' : 'New rule added for student exam timetables.');
    resetForm();
  };

  const handleConfirmDelete = (id: string) => {
    const ok = onDelete(id);
    if (ok) {
      if (editingId === id) {
        resetForm();
      }
      setConfirmDeleteId(null);
      showTempStatus('Rule removed.');
    }
  };

  const handleConfirmReset = () => {
    const ok = onReset();
    if (ok) {
      resetForm();
      setConfirmReset(false);
      showTempStatus('Default examination rules restored.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="exam-rules-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white w-full max-w-4xl max-h-[90vh] rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 py-4 bg-slate-900 text-white shrink-0">
          <div>
            <h2 id="exam-rules-modal-title" className="text-base font-bold">
              Manage Student Examination Rules
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              These rules appear strictly on the Student Exam Timetable view, printouts, and PDF exports.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close rules manager"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Tabs & Reset Action */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 bg-slate-50 border-b border-slate-200 shrink-0">
          <div className="flex items-center gap-2" role="tablist" aria-label="Exam rules manager tabs">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'manage'}
              onClick={() => setActiveTab('manage')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'manage'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              <ListChecks className="w-3.5 h-3.5" />
              <span>Edit Rules ({orderedRules.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'preview'}
              onClick={() => setActiveTab('preview')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'preview'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Preview Student View</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {confirmReset ? (
              <>
                <span className="text-xs text-rose-700 font-medium">Restore 9 default rules?</span>
                <button
                  type="button"
                  onClick={handleConfirmReset}
                  className="px-2.5 py-1 text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700 rounded-lg cursor-pointer"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-2.5 py-1 text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Defaults</span>
              </button>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {statusMessage && (
            <div
              role="status"
              className="flex items-center gap-2 px-3 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg"
            >
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{statusMessage}</span>
            </div>
          )}

          {activeTab === 'preview' ? (
            <div className="space-y-3">
              <p className="text-xs text-slate-500">
                Preview of the notice displayed exclusively on the Student Examination Timetable Diet.
              </p>
              {orderedRules.length > 0 ? (
                <ExamRulesNotice rules={orderedRules} />
              ) : (
                <div className="p-8 text-center text-sm text-slate-500 border border-dashed border-slate-300 rounded-xl">
                  No examination rules configured yet. Switch to Edit Rules to add one.
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Add / Edit Rule Form */}
              <form
                onSubmit={handleSubmit}
                className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    {editingId ? 'Edit Examination Rule' : 'Add New Examination Rule'}
                  </h3>
                  {editingId && (
                    <button
                      type="button"
                      onClick={resetForm}
                      className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline cursor-pointer"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="exam-rule-text"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Rule Text
                  </label>
                  <textarea
                    id="exam-rule-text"
                    rows={3}
                    value={ruleText}
                    onChange={(e) => {
                      setRuleText(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="e.g. NO MOBILE PHONES OR SMARTWATCHES ARE ALLOWED IN THE EXAMINATION ROOM."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label
                    htmlFor="exam-rule-underline"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Underlined Key Phrases (optional, comma-separated)
                  </label>
                  <input
                    id="exam-rule-underline"
                    type="text"
                    value={underlinedInput}
                    onChange={(e) => setUnderlinedInput(e.target.value)}
                    placeholder="e.g. EXAMINATION SLIP, STUDENT IDENTITY CARD"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                  />
                </div>

                {error && (
                  <p role="alert" className="text-xs font-semibold text-rose-700">
                    {error}
                  </p>
                )}

                <div className="flex justify-end gap-2">
                  {editingId && (
                    <button
                      type="button"
                      onClick={resetForm}
                      className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors cursor-pointer"
                  >
                    {editingId ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                    <span>{editingId ? 'Save Changes' : 'Add Rule'}</span>
                  </button>
                </div>
              </form>

              {/* Existing Rules List */}
              <div className="space-y-2">
                {orderedRules.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-300 rounded-xl">
                    No rules yet. Add a rule above or click Reset Defaults to restore the standard 9 rules.
                  </div>
                ) : (
                  orderedRules.map((rule, idx) => (
                    <div
                      key={rule.id}
                      className={`p-3.5 rounded-xl border transition-colors flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${
                        editingId === rule.id
                          ? 'bg-indigo-50/70 border-indigo-300'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start gap-3 flex-1 min-w-0">
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-rose-50 text-[#dc0a0a] border border-rose-200 text-xs font-bold shrink-0 mt-0.5">
                          {idx + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs sm:text-sm font-semibold text-slate-900 leading-relaxed break-words">
                            {rule.text}
                          </p>
                          {rule.underlinedTerms && rule.underlinedTerms.length > 0 && (
                            <p className="text-[11px] text-slate-500 mt-1">
                              Underlined: {rule.underlinedTerms.join(', ')}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0 self-end sm:self-start">
                        <button
                          type="button"
                          onClick={() => onMove(rule.id, 'up')}
                          disabled={idx === 0}
                          aria-label={`Move rule ${idx + 1} up`}
                          title="Move up"
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onMove(rule.id, 'down')}
                          disabled={idx === orderedRules.length - 1}
                          aria-label={`Move rule ${idx + 1} down`}
                          title="Move down"
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStartEdit(rule)}
                          aria-label={`Edit rule ${idx + 1}`}
                          title="Edit rule"
                          className="p-1.5 rounded-lg border border-slate-200 text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>

                        {confirmDeleteId === rule.id ? (
                          <div className="flex items-center gap-1 ml-1">
                            <button
                              type="button"
                              onClick={() => handleConfirmDelete(rule.id)}
                              className="px-2 py-1 text-[11px] font-semibold bg-rose-600 text-white hover:bg-rose-700 rounded-md cursor-pointer"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 text-[11px] font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 rounded-md cursor-pointer"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(rule.id)}
                            aria-label={`Delete rule ${idx + 1}`}
                            title="Delete rule"
                            className="p-1.5 rounded-lg border border-slate-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end px-5 py-3 bg-slate-50 border-t border-slate-200 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
