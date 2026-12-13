import React, { useState } from 'react';
import { X, Building2, Globe2, MapPin, Briefcase, Users, AlertCircle } from 'lucide-react';

interface AddAccountModalProps {
  isOpen: boolean;
  campaignId: string;
  onClose: () => void;
  onSave: (data: {
    company_name: string;
    website: string;
    country: string;
    industry: string;
    company_size: string;
  }) => Promise<void>;
}

export const AddAccountModal: React.FC<AddAccountModalProps> = ({
  isOpen,
  campaignId,
  onClose,
  onSave,
}) => {
  const [companyName, setCompanyName] = useState('');
  const [website, setWebsite] = useState('');
  const [country, setCountry] = useState('');
  const [industry, setIndustry] = useState('');
  const [companySize, setCompanySize] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim()) {
      setError('Company Name is required.');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      await onSave({
        company_name: companyName.trim(),
        website: website.trim(),
        country: country.trim(),
        industry: industry.trim(),
        company_size: companySize.trim(),
      });
      setCompanyName('');
      setWebsite('');
      setCountry('');
      setIndustry('');
      setCompanySize('');
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to add target account');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-account-title"
    >
      <div className="bg-white rounded-2xl border border-[#ECE4F3] shadow-xl max-w-lg w-full p-6 sm:p-7 my-8 animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#ECE4F3] mb-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#530093]/10 text-[#530093] flex items-center justify-center">
              <Building2 className="w-5 h-5 stroke-[2]" />
            </div>
            <div>
              <h2 id="add-account-title" className="text-base sm:text-lg font-semibold text-[#1C1726]">
                Add Target Account
              </h2>
              <p className="text-xs text-[#5E5870]">
                Register a new company for ABM intelligence and targeting
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#5E5870] hover:text-[#1C1726] hover:bg-[#FAF8FC] transition-colors"
            aria-label="Close dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#1C1726] mb-1.5">
              Company Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="e.g. Acme Corp"
              className="w-full px-3.5 py-2 text-xs rounded-lg border border-[#ECE4F3] bg-white text-[#1C1726] placeholder-[#5E5870]/60 focus:border-[#530093] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#1C1726] mb-1.5">
              Website URL
            </label>
            <input
              type="text"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              placeholder="https://www.example.com"
              className="w-full px-3.5 py-2 text-xs rounded-lg border border-[#ECE4F3] bg-white text-[#1C1726] placeholder-[#5E5870]/60 focus:border-[#530093] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#1C1726] mb-1.5">
                Country
              </label>
              <input
                type="text"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="e.g. India, US"
                className="w-full px-3.5 py-2 text-xs rounded-lg border border-[#ECE4F3] bg-white text-[#1C1726] placeholder-[#5E5870]/60 focus:border-[#530093] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1C1726] mb-1.5">
                Industry
              </label>
              <input
                type="text"
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                placeholder="e.g. FinTech, E-commerce"
                className="w-full px-3.5 py-2 text-xs rounded-lg border border-[#ECE4F3] bg-white text-[#1C1726] placeholder-[#5E5870]/60 focus:border-[#530093] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#1C1726] mb-1.5">
              Company Size
            </label>
            <input
              type="text"
              value={companySize}
              onChange={(e) => setCompanySize(e.target.value)}
              placeholder="e.g. 501-1,000 employees"
              className="w-full px-3.5 py-2 text-xs rounded-lg border border-[#ECE4F3] bg-white text-[#1C1726] placeholder-[#5E5870]/60 focus:border-[#530093] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#ECE4F3]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-[#1C1726] bg-[#FAF8FC] hover:bg-[#ECE4F3] border border-[#ECE4F3] rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-medium text-white bg-[#530093] hover:bg-[#3A0068] rounded-lg transition-colors whitespace-nowrap shadow-xs disabled:opacity-50"
            >
              {isSubmitting ? 'Saving...' : 'Save Account'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
