
import React from 'react';
import { 
  Mail, 
  ExternalLink,
  ShieldCheck,
  Globe,
  Info
} from 'lucide-react';

export const SenderAccountsSettings: React.FC = () => {
  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center border-b border-[#ECE4F3] pb-5">
        <div>
          <h2 className="text-xl font-bold text-[#1C1726]">Outreach Integration</h2>
          <p className="text-sm text-[#5E5870]">Direct Microsoft Outlook sending is disabled. Outreach is managed via Mailchimp.</p>
        </div>
      </div>

      <div className="bg-white border border-[#ECE4F3] rounded-2xl p-8 text-center space-y-6">
        <div className="w-20 h-20 bg-[#FAF8FC] rounded-full flex items-center justify-center mx-auto">
          <Mail className="w-10 h-10 text-[#530093] opacity-20" />
        </div>
        <div className="max-w-md mx-auto space-y-2">
          <h3 className="text-lg font-bold text-[#1C1726]">Mailchimp Workflow Active</h3>
          <p className="text-sm text-[#5E5870] leading-relaxed">
            Direct email sending from individual Microsoft 365 mailboxes has been removed from the product architecture. 
            All marketing outreach and automated campaigns are now synchronized directly to your connected <strong>Mailchimp</strong> audiences.
          </p>
        </div>
        <div className="flex justify-center gap-4">
          <div className="px-4 py-2 bg-emerald-50 text-emerald-700 rounded-lg text-xs font-bold border border-emerald-200 flex items-center gap-2">
            <Globe className="w-3.5 h-3.5" />
            Mailchimp Sync: READY
          </div>
          <div className="px-4 py-2 bg-amber-50 text-amber-700 rounded-lg text-xs font-bold border border-amber-200 flex items-center gap-2">
            <ShieldCheck className="w-3.5 h-3.5" />
            Direct Sending: DISABLED
          </div>
        </div>
      </div>

      <div className="bg-[#FAF8FC] border border-[#ECE4F3] rounded-xl p-6">
        <div className="flex gap-4">
          <div className="w-10 h-10 bg-white rounded-lg flex items-center justify-center text-[#530093] flex-shrink-0 shadow-sm border border-[#ECE4F3]">
            <Info className="w-6 h-6" />
          </div>
          <div>
            <h4 className="font-semibold text-[#1C1726]">Why the change?</h4>
            <p className="text-xs text-[#5E5870] mt-1 leading-relaxed">
              To ensure better campaign deliverability and centralize audience management, we've moved to a Mailchimp-first outreach model. 
              The AI Agent continues to research accounts and generate personalized drafts, which are then synchronized to your CRM or Mailchimp account for final transmission.
            </p>
            <a 
              href="/#integrations" 
              className="text-[10px] text-[#530093] font-bold flex items-center gap-1 mt-3 hover:underline"
            >
              Manage Mailchimp Connection <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
