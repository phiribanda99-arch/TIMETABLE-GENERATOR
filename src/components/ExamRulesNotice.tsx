import React from 'react';
import { ExamRule } from '../types';
import { parseRuleSegments, sortExamRules } from '../engine/examRules';

interface ExamRulesNoticeProps {
  rules: ExamRule[];
}

export const ExamRulesNotice: React.FC<ExamRulesNoticeProps> = ({ rules }) => {
  const orderedRules = sortExamRules(rules);

  if (orderedRules.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Note to Candidates — Examination Rules"
      className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 sm:p-8 print:border-0 print:shadow-none print:break-before-page"
    >
      <div className="max-w-4xl mx-auto font-serif">
        <div className="flex items-center justify-between gap-4 mb-5">
          <h3 className="text-base sm:text-lg font-extrabold tracking-wide text-[#0b1d3d] underline underline-offset-4 decoration-2">
            NOTE TO CANDIDATES
          </h3>
          <img
            src="/assets/aistudio/unitime-badge_19717ed6.png"
            alt="Chalimbana University Crest"
            className="w-10 h-10 object-contain shrink-0 opacity-90"
            onError={(e) => {
              (e.target as HTMLElement).style.display = 'none';
            }}
          />
        </div>

        <ol className="space-y-3.5 list-none m-0 p-0">
          {orderedRules.map((rule, idx) => {
            const segments = parseRuleSegments(rule.text, rule.underlinedTerms);
            return (
              <li
                key={rule.id}
                className="flex items-start gap-3 text-[#dc0a0a] font-bold text-sm sm:text-[15px] leading-relaxed"
              >
                <span className="shrink-0 min-w-[1.5rem]">{idx + 1}.</span>
                <span className="flex-1">
                  {segments.map((segment, segIdx) =>
                    segment.underlined ? (
                      <span
                        key={segIdx}
                        className="underline underline-offset-3 decoration-2"
                      >
                        {segment.text}
                      </span>
                    ) : (
                      <React.Fragment key={segIdx}>{segment.text}</React.Fragment>
                    )
                  )}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
};
