import React, { useEffect, useRef, useState } from 'react';
import { Printer, FileDown, X, Info } from 'lucide-react';
import { triggerIframePrint } from '../engine/print';

interface PrintPreviewModalProps {
  title: string;
  subtitle?: string;
  htmlContent: string;
  onClose: () => void;
  onDownloadPdf?: () => void;
}

export const PrintPreviewModal: React.FC<PrintPreviewModalProps> = ({
  title,
  subtitle,
  htmlContent,
  onClose,
  onDownloadPdf,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const autoPrintedRef = useRef(false);
  const [statusMessage, setStatusMessage] = useState<string>(
    'Preview ready in landscape layout. Click Print Now to send to your printer.'
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handlePrintNow = () => {
    const iframeTriggered = triggerIframePrint(iframeRef.current);
    if (iframeTriggered) {
      setStatusMessage(
        'Print command sent. If your browser restricts print dialogs in an embedded view, use Download PDF to print directly.'
      );
      return;
    }
    try {
      window.print();
      setStatusMessage(
        'Browser print dialog requested. If nothing opened, use Download PDF to print directly.'
      );
    } catch {
      setStatusMessage(
        'Direct printing is blocked by this browser view. Click Download PDF to open and print the file.'
      );
    }
  };

  const handleIframeLoad = () => {
    if (autoPrintedRef.current) return;
    autoPrintedRef.current = true;
    // Slight delay so the iframe layout settles cleanly before triggering print
    setTimeout(() => {
      handlePrintNow();
    }, 150);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Print preview: ${title}`}
      className="fixed inset-0 z-50 flex flex-col bg-slate-900/75 backdrop-blur-xs p-3 sm:p-5 no-print"
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col flex-1 min-h-0 overflow-hidden max-w-[1400px] w-full mx-auto">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 bg-slate-50 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 truncate">
              Print Preview — {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-slate-500 truncate mt-0.5">{subtitle}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePrintNow}
              className="inline-flex items-center space-x-1.5 px-3.5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Now</span>
            </button>

            {onDownloadPdf && (
              <button
                type="button"
                onClick={onDownloadPdf}
                className="inline-flex items-center space-x-1.5 px-3.5 py-2 text-xs font-semibold text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-300 rounded-lg transition-colors cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5 text-rose-600" />
                <span>Download PDF</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close print preview"
              className="inline-flex items-center space-x-1 px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Close</span>
            </button>
          </div>
        </div>

        {/* Helpful inline notice for online/iframe environments */}
        <div className="flex items-center space-x-2 px-5 py-2 bg-indigo-50/70 border-b border-indigo-100 text-xs text-indigo-900 shrink-0">
          <Info className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
          <span>{statusMessage}</span>
        </div>

        {/* Printable Document Frame */}
        <div className="flex-1 min-h-0 bg-slate-200/80 p-3 sm:p-4 overflow-hidden">
          <iframe
            ref={iframeRef}
            title={`Printable document preview: ${title}`}
            srcDoc={htmlContent}
            onLoad={handleIframeLoad}
            className="w-full h-full bg-white rounded-lg shadow-md border border-slate-300"
          />
        </div>
      </div>
    </div>
  );
};
