import React from 'react';
import { Mail, Edit3, RotateCcw, Send, CheckCircle2, AlertCircle, Sparkles } from 'lucide-react';
import { EmailDraft } from '../../types/outreach';

interface EmailDraftPreviewProps {
  draft: EmailDraft;
  onEdit?: () => void;
  onRegenerate?: () => void;
  onApproveAndSend?: () => void;
  readOnly?: boolean;
}

export const EmailDraftPreview: React.FC<EmailDraftPreviewProps> = ({
  draft,
  onEdit,
  onRegenerate,
  onApproveAndSend,
  readOnly = false,
}) => {
  return (
    <div className="rounded-xl border border-[#ECE4F3] bg-white p-5 sm:p-6 space-y-4">
      {/* Header Info */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#ECE4F3]">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-semibold text-[#1C1726]">
              {draft.people?.full_name || 'Recipient'}
            </span>
            <span className="text-[11px] text-[#5E5870]">
              ({draft.people?.current_job_title || 'Lead'} at {draft.target_accounts?.company_name || 'Target Account'})
            </span>
          </div>
          <span className="text-xs font-mono text-[#530093]">
            {draft.email_intelligence?.email || 'No verified email'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded font-bold bg-amber-50 text-amber-700 border border-amber-200">
            {draft.status}
          </span>
        </div>
      </div>

      {/* Subject Line */}
      <div>
        <span className="block text-[11px] font-semibold text-[#5E5870] uppercase tracking-wider mb-1">
          Subject Line
        </span>
        <div className="p-2.5 rounded-lg bg-[#FAF8FC] border border-[#ECE4F3] text-xs font-medium text-[#1C1726]">
          {draft.subject}
        </div>
      </div>

      {/* Email Body */}
      <div>
        <span className="block text-[11px] font-semibold text-[#5E5870] uppercase tracking-wider mb-1">
          Email Body
        </span>
        <div className="p-4 rounded-lg bg-[#FAF8FC] border border-[#ECE4F3] text-xs text-[#1C1726] whitespace-pre-line leading-relaxed font-sans">
          {draft.body}
          {(draft as any).deck_url && <div className="mt-3 text-xs rounded bg-[#F3ECFA] p-2">📎 Deck from Google Drive: <a href={(draft as any).deck_url} target="_blank" rel="noreferrer" className="underline">{(draft as any).deck_title || 'View deck'}</a>{(draft as any).deck_public === false && <div className="text-amber-800">⚠ Prospects can't open it yet — in Drive set Share → General access → "Anyone with the link".</div>}</div>}
          <div className="mt-4 font-semibold text-[#530093]">{draft.cta}</div>
        </div>
      </div>

      {/* AI Personalization Reason */}
      <div className="p-3.5 rounded-lg bg-[#530093]/5 border border-[#530093]/15">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#530093] mb-1">
          <Sparkles className="w-3.5 h-3.5 text-[#A21094]" />
          <span>AI Personalization Reason</span>
        </div>
        <p className="text-xs text-[#5E5870] leading-relaxed">
          {draft.personalization_reason}
        </p>
      </div>

      {/* Research Sources */}
      {draft.email_draft_sources && draft.email_draft_sources.length > 0 && (
        <div>
          <span className="block text-[11px] font-semibold text-[#5E5870] uppercase tracking-wider mb-1.5">
            Research Sources Grounding
          </span>
          <div className="flex flex-wrap gap-1.5">
            {draft.email_draft_sources.map((source: any, idx: number) => (
              <span
                key={idx}
                className="text-[10px] font-mono text-[#5E5870] bg-[#FAF8FC] border border-[#ECE4F3] px-2 py-0.5 rounded-md"
              >
                {source.source_title || source.source_domain}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Action Buttons */}
      {!readOnly && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#ECE4F3]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onEdit}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1C1726] bg-[#FAF8FC] hover:bg-[#ECE4F3] border border-[#ECE4F3] rounded-lg transition-colors"
            >
              <Edit3 className="w-3.5 h-3.5 text-[#5E5870]" />
              <span>Edit</span>
            </button>
            <button
              type="button"
              onClick={onRegenerate}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1C1726] bg-[#FAF8FC] hover:bg-[#ECE4F3] border border-[#ECE4F3] rounded-lg transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#5E5870]" />
              <span>Regenerate</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onApproveAndSend}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-[#530093] hover:bg-[#3A0068] rounded-lg transition-colors whitespace-nowrap shadow-xs"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Approve & Send</span>
          </button>
        </div>
      )}
    </div>
  );
};
