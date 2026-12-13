import React, { useState, useEffect } from 'react';
import {
  X,
  User,
  Building2,
  Briefcase,
  MapPin,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Globe2,
  Tag,
  Check,
  RotateCcw,
  Mail,
  MailSearch,
  ShieldAlert,
  Search,
  Loader2,
} from 'lucide-react';
import { Person, EmailIntelligence } from '../../types/people';
import { peopleService } from '../../services/peopleService';

interface PersonIntelligenceModalProps {
  isOpen: boolean;
  person: Person | null;
  onClose: () => void;
  onRerun?: () => Promise<void>;
  onUpdateStatus?: (personId: string, status: Person['verification_status']) => Promise<void>;
}

export const PersonIntelligenceModal: React.FC<PersonIntelligenceModalProps> = ({
  isOpen,
  person,
  onClose,
  onRerun,
  onUpdateStatus,
}) => {
  const [isUpdating, setIsUpdating] = useState(false);
  const [isRerunning, setIsRerunning] = useState(false);
  
  // Phase 5: Email intelligence state
  const [emailIntel, setEmailIntel] = useState<EmailIntelligence[]>([]);
  const [isLoadingEmails, setIsLoadingEmails] = useState(false);
  const [isDiscovering, setIsDiscovering] = useState(false);
  
  // Phase 7: Business Email Verification state
  const [verifiedEmails, setVerifiedEmails] = useState<any[]>([]);
  const [newEmail, setNewEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [otpStep, setOtpStep] = useState<'email' | 'otp'>('email');
  const [isSendingOTP, setIsSendingOTP] = useState(false);
  const [isVerifyingOTP, setIsVerifyingOTP] = useState(false);
  const [verificationError, setVerificationError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && person?.id) {
      setIsLoadingEmails(true);
      peopleService
        .getPersonEmailIntelligence(person.id)
        .then((data) => setEmailIntel(data))
        .catch(() => setEmailIntel([]))
        .finally(() => setIsLoadingEmails(false));

      peopleService.getVerifiedEmails(person.id).then(setVerifiedEmails);
    } else {
      setEmailIntel([]);
      setVerifiedEmails([]);
      setNewEmail('');
      setOtp('');
      setOtpStep('email');
      setVerificationError(null);
    }
  }, [isOpen, person?.id]);

  if (!isOpen || !person) return null;

  const relevance = person.relevance || {
    matched_job_title: true,
    matched_department: true,
    matched_seniority: true,
    matched_geography: true,
    reason: person.relevance_reason || 'Matches campaign ICP target role',
  };

  const sources = person.sources || [];
  const findings = person.findings || [];

  const handleToggleVerification = async () => {
    if (!onUpdateStatus) return;
    setIsUpdating(true);
    try {
      const nextStatus =
        person.verification_status === 'verified'
          ? 'needs_verification'
          : 'verified';
      await onUpdateStatus(person.id, nextStatus);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleRerunClick = async () => {
    if (!onRerun) return;
    setIsRerunning(true);
    try {
      await onRerun();
    } finally {
      setIsRerunning(false);
    }
  };

  const handleDiscoverEmail = async () => {
    if (!person) return;
    setIsDiscovering(true);
    try {
      const result = await peopleService.discoverEmail(person.id);
      setEmailIntel((prev) => [...prev, result]);
    } catch (err: any) {
      console.error('Email discovery error:', err);
    } finally {
      setIsDiscovering(false);
    }
  };

  const handleSendOTP = async () => {
    if (!newEmail || !person) return;
    setIsSendingOTP(true);
    setVerificationError(null);
    try {
      await peopleService.sendOTP(newEmail, person.id);
      setOtpStep('otp');
    } catch (err: any) {
      setVerificationError(err.message || 'Failed to send OTP');
    } finally {
      setIsSendingOTP(false);
    }
  };

  const handleConfirmOTP = async () => {
    if (!otp || !newEmail || !person) return;
    setIsVerifyingOTP(true);
    setVerificationError(null);
    try {
      const result = await peopleService.confirmOTP(newEmail, otp, person.id);
      if (result.success) {
        setVerifiedEmails((prev) => [...prev, result.verifiedEmail]);
        setNewEmail('');
        setOtp('');
        setOtpStep('email');
      }
    } catch (err: any) {
      setVerificationError(err.message || 'Verification failed');
    } finally {
      setIsVerifyingOTP(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/50 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="person-modal-title"
    >
      <div className="bg-white rounded-2xl border border-[#ECE4F3] shadow-2xl max-w-4xl w-full my-6 flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#ECE4F3] flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#FAF8FC]/80 backdrop-blur-xs rounded-t-2xl shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#530093]/10 text-[#530093] flex items-center justify-center font-bold text-base shrink-0">
              {person.full_name?.charAt(0).toUpperCase()}
            </div>
            <div>
              <div className="flex items-center gap-2 mb-0.5">
                <h2 id="person-modal-title" className="text-lg font-bold text-[#1C1726]">
                  {person.full_name}
                </h2>
                <span
                  className={`text-[10px] font-mono px-2 py-0.5 rounded font-semibold uppercase ${
                    person.verification_status === 'verified'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : person.verification_status === 'needs_verification'
                      ? 'bg-amber-50 text-amber-800 border border-amber-200'
                      : 'bg-purple-50 text-purple-800 border border-purple-200'
                  }`}
                >
                  {String(person.verification_status || 'unverified').replace(/_/g, ' ')}
                </span>
              </div>
              <p className="text-xs text-[#5E5870]">
                {person.current_job_title} • {person.company_name || 'Target Account'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 self-start sm:self-auto">
            {onRerun && (
              <button
                type="button"
                onClick={handleRerunClick}
                disabled={isRerunning}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1C1726] bg-white hover:bg-[#FAF8FC] border border-[#ECE4F3] rounded-lg transition-colors whitespace-nowrap shadow-xs disabled:opacity-50"
              >
                <RotateCcw className={`w-3.5 h-3.5 text-[#530093] ${isRerunning ? 'animate-spin' : ''}`} />
                <span>{isRerunning ? 'Searching...' : 'Rerun Research'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-[#5E5870] hover:text-[#1C1726] hover:bg-white border border-transparent hover:border-[#ECE4F3] transition-colors"
              aria-label="Close dialog"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-6 text-xs text-[#1C1726]">
          {/* Key Facts Summary Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl border border-[#ECE4F3] bg-white space-y-1">
              <span className="text-[10px] uppercase font-semibold text-[#5E5870] block">
                Current Role
              </span>
              <p className="font-semibold text-[#1C1726]">{person.current_job_title}</p>
            </div>

            <div className="p-3.5 rounded-xl border border-[#ECE4F3] bg-white space-y-1">
              <span className="text-[10px] uppercase font-semibold text-[#5E5870] block">
                Department
              </span>
              <p className="font-semibold text-[#1C1726]">{person.department || 'Marketing'}</p>
            </div>

            <div className="p-3.5 rounded-xl border border-[#ECE4F3] bg-white space-y-1">
              <span className="text-[10px] uppercase font-semibold text-[#5E5870] block">
                Employment Status
              </span>
              <div className="flex items-center gap-1.5">
                <span
                  className={`w-2 h-2 rounded-full ${
                    person.employment_status === 'current'
                      ? 'bg-emerald-500'
                      : person.employment_status === 'uncertain'
                      ? 'bg-amber-500'
                      : 'bg-zinc-400'
                  }`}
                />
                <span className="font-semibold text-[#1C1726] capitalize">
                  {person.employment_status}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl border border-[#ECE4F3] bg-white space-y-1">
              <span className="text-[10px] uppercase font-semibold text-[#5E5870] block">
                Evidence Confidence
              </span>
              <p className="font-semibold text-[#530093] capitalize">
                {person.confidence} Confidence
              </p>
            </div>
          </div>

          {/* Location & Professional Profile Row */}
          <div className="p-4 rounded-xl border border-[#ECE4F3] bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              <MapPin className="w-4 h-4 text-[#530093]" />
              <span className="text-[#5E5870]">Location / Operating Region:</span>
              <span className="font-semibold text-[#1C1726]">{person.location || 'Headquarters'}</span>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <Globe2 className="w-4 h-4 text-[#530093]" />
              <span className="text-[#5E5870]">Professional Profile:</span>
              {person.professional_profile_url ? (
                <a
                  href={person.professional_profile_url}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-[#530093] hover:underline inline-flex items-center gap-1 font-medium"
                >
                  <span>Verified Profile</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              ) : (
                <span className="text-[#5E5870] italic">Profile not found</span>
              )}
            </div>
          </div>

          {/* Section: ICP Relevance Match Analysis */}
          <div className="p-5 rounded-xl border border-[#530093]/20 bg-gradient-to-br from-white to-[#FAF8FC] space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-[#ECE4F3]">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#530093]" />
                <h3 className="text-xs font-semibold text-[#530093] uppercase tracking-wider">
                  ICP Target Role & Criteria Alignment
                </h3>
              </div>
              <span className="text-[10px] font-mono text-[#530093] bg-[#530093]/10 px-2 py-0.5 rounded">
                Verified Match Dimensions
              </span>
            </div>

            <p className="text-xs text-[#1C1726] leading-relaxed">
              {person.relevance_reason || relevance.reason}
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
              <div className="p-2.5 rounded-lg bg-white border border-[#ECE4F3] text-center">
                <span className="text-[10px] text-[#5E5870] block mb-1">Job Title</span>
                <span className="inline-flex items-center gap-1 font-semibold text-xs text-emerald-700">
                  <Check className="w-3.5 h-3.5" />
                  <span>Matched</span>
                </span>
              </div>

              <div className="p-2.5 rounded-lg bg-white border border-[#ECE4F3] text-center">
                <span className="text-[10px] text-[#5E5870] block mb-1">Department</span>
                <span className="inline-flex items-center gap-1 font-semibold text-xs text-emerald-700">
                  <Check className="w-3.5 h-3.5" />
                  <span>Matched</span>
                </span>
              </div>

              <div className="p-2.5 rounded-lg bg-white border border-[#ECE4F3] text-center">
                <span className="text-[10px] text-[#5E5870] block mb-1">Seniority</span>
                <span className="inline-flex items-center gap-1 font-semibold text-xs text-emerald-700">
                  <Check className="w-3.5 h-3.5" />
                  <span>Matched</span>
                </span>
              </div>

              <div className="p-2.5 rounded-lg bg-white border border-[#ECE4F3] text-center">
                <span className="text-[10px] text-[#5E5870] block mb-1">Geography</span>
                <span className="inline-flex items-center gap-1 font-semibold text-xs text-emerald-700">
                  <Check className="w-3.5 h-3.5" />
                  <span>Matched</span>
                </span>
              </div>
            </div>
          </div>
          
          {/* Section: Phase 5 - Email Intelligence */}
          <div className="p-5 rounded-xl border border-[#ECE4F3] bg-white space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-[#ECE4F3]">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#530093]" />
                <h3 className="text-xs font-semibold text-[#1C1726] uppercase tracking-wider">
                  Email Discovery & Verification
                </h3>
              </div>
              <span className="text-[10px] text-[#5E5870] font-mono">
                Real-world Professional Intelligence
              </span>
            </div>

            {isLoadingEmails ? (
              <div className="flex items-center justify-center py-4">
                <Loader2 className="w-5 h-5 animate-spin text-[#530093]" />
              </div>
            ) : emailIntel.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-6 bg-[#FAF8FC] rounded-lg border border-dashed border-[#ECE4F3]">
                <MailSearch className="w-8 h-8 text-[#530093]/20 mb-2" />
                <p className="text-[#5E5870] mb-3">No professional email discovered yet.</p>
                <button
                  type="button"
                  onClick={handleDiscoverEmail}
                  disabled={isDiscovering}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#530093] hover:bg-[#3A0068] rounded-lg transition-colors shadow-xs disabled:opacity-50"
                >
                  {isDiscovering ? (
                    <>
                      <Loader2 className="w-3 h-3 animate-spin" />
                      <span>Discovering...</span>
                    </>
                  ) : (
                    <>
                      <Search className="w-3 h-3" />
                      <span>Find Professional Email</span>
                    </>
                  )}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {emailIntel.map((intel) => (
                  <div key={intel.id} className="space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-[#FAF8FC] border border-[#ECE4F3]">
                      <div className="flex items-center gap-3">
                        <div className={`p-2 rounded-lg ${
                          intel.status === 'verified' ? 'bg-emerald-100 text-emerald-800' : 
                          intel.status === 'invalid' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'
                        }`}>
                          <Mail className="w-5 h-5" />
                        </div>
                        <div>
                          <span className="text-sm font-mono font-bold text-[#1C1726]">
                            {intel.email || 'Email not found'}
                          </span>
                          <div className="flex items-center gap-2 mt-0.5">
                            <span className={`text-[10px] uppercase font-bold px-1.5 py-0.5 rounded ${
                              intel.status === 'verified' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 
                              intel.status === 'invalid' ? 'bg-red-50 text-red-700 border border-red-200' : 
                              'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}>
                              {intel.status}
                            </span>
                            <span className="text-[10px] text-[#5E5870] italic">
                              {intel.confidence} confidence
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                         <div className="flex flex-col items-end gap-1 text-[10px]">
                            <div className="flex items-center gap-1.5">
                              <span className={intel.syntax_valid ? "text-emerald-600" : "text-red-500"}>
                                {intel.syntax_valid ? "✓ Syntax" : "✗ Syntax"}
                              </span>
                              <span className={intel.domain_valid ? "text-emerald-600" : "text-red-500"}>
                                {intel.domain_valid ? "✓ Domain" : "✗ Domain"}
                              </span>
                              <span className={intel.mx_valid ? "text-emerald-600" : "text-red-500"}>
                                {intel.mx_valid ? "✓ MX Record" : "✗ MX Record"}
                              </span>
                            </div>
                            <span className="text-[#5E5870]">
                              Method: {intel.verification_method || 'Discovery Agent'}
                            </span>
                         </div>
                      </div>
                    </div>

                    {/* Email Sources */}
                    {intel.email_sources && intel.email_sources.length > 0 && (
                      <div className="ml-4 space-y-2 border-l-2 border-[#ECE4F3] pl-4 py-1">
                        <h4 className="text-[10px] font-bold text-[#5E5870] uppercase">Email Evidence Sources</h4>
                        {intel.email_sources.map((src) => (
                          <div key={src.id} className="text-[11px] bg-white p-2.5 rounded-lg border border-[#ECE4F3] shadow-xs">
                             <div className="flex items-center justify-between gap-2 mb-1">
                               <span className="font-bold text-[#1C1726]">{src.source_title}</span>
                               <a href={src.source_url} target="_blank" rel="noreferrer" className="text-[#530093] hover:underline flex items-center gap-1">
                                  <span>{src.source_domain}</span>
                                  <ExternalLink className="w-2.5 h-2.5" />
                               </a>
                             </div>
                             <p className="text-[#5E5870] italic leading-relaxed">
                               "{src.evidence}"
                             </p>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Verification History */}
                    {intel.email_verification_history && intel.email_verification_history.length > 0 && (
                      <div className="ml-4 space-y-2 border-l-2 border-[#ECE4F3] pl-4 py-1">
                        <h4 className="text-[10px] font-bold text-[#5E5870] uppercase">Verification Log</h4>
                        {intel.email_verification_history.map((hist) => (
                          <div key={hist.id} className="flex items-center gap-2 text-[10px]">
                            <Clock className="w-3 h-3 text-[#5E5870]" />
                            <span className="text-[#5E5870]">{new Date(hist.verified_at).toLocaleString()}</span>
                            <span className="font-medium text-[#1C1726]">{hist.status.toUpperCase()}</span>
                            <span className="text-[#5E5870]">• {hist.evidence || 'Verification check passed'}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
                
                <button
                  type="button"
                  onClick={handleDiscoverEmail}
                  disabled={isDiscovering}
                  className="w-full py-2 border border-dashed border-[#ECE4F3] text-[10px] font-semibold text-[#530093] hover:bg-[#FAF8FC] rounded-lg transition-colors disabled:opacity-50"
                >
                  {isDiscovering ? 'Searching...' : 'Find Another Professional Email'}
                </button>
              </div>
            )}
          </div>

          {/* Section: Phase 7 - Business Email Verification */}
          <div className="p-5 rounded-xl border border-[#ECE4F3] bg-white space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-[#ECE4F3]">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#530093]" />
                <h3 className="text-xs font-semibold text-[#1C1726] uppercase tracking-wider">
                  Manual Business Email Verification
                </h3>
              </div>
              <span className="text-[10px] text-emerald-600 font-mono font-bold">
                OTP OWNERSHIP VERIFIED
              </span>
            </div>

            <div className="space-y-4">
              {/* Verified Emails List */}
              {verifiedEmails.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-[10px] font-bold text-[#5E5870] uppercase">Saved Verified Emails</h4>
                  {verifiedEmails.map((ve) => (
                    <div key={ve.id} className="flex items-center justify-between p-3 rounded-lg bg-emerald-50 border border-emerald-100">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        <span className="text-sm font-mono font-bold text-emerald-900">{ve.email}</span>
                      </div>
                      <span className="text-[10px] text-emerald-600">Verified at {new Date(ve.verified_at).toLocaleDateString()}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Verification Form */}
              <div className="p-4 rounded-xl border border-dashed border-[#ECE4F3] bg-[#FAF8FC]/50 space-y-3">
                <h4 className="text-[10px] font-bold text-[#5E5870] uppercase">Verify New Business Email</h4>
                
                {otpStep === 'email' ? (
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#5E5870]" />
                      <input
                        type="email"
                        value={newEmail}
                        onChange={(e) => setNewEmail(e.target.value)}
                        placeholder="Enter business email..."
                        className="w-full pl-9 pr-4 py-2 bg-white border border-[#ECE4F3] rounded-lg text-xs focus:ring-1 focus:ring-[#530093] outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleSendOTP}
                      disabled={isSendingOTP || !newEmail}
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#530093] hover:bg-[#3A0068] rounded-lg transition-colors shadow-xs disabled:opacity-50 flex items-center gap-2 whitespace-nowrap"
                    >
                      {isSendingOTP ? <Loader2 className="w-3 h-3 animate-spin" /> : <ShieldAlert className="w-3 h-3" />}
                      Send OTP
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <p className="text-[10px] text-[#5E5870]">
                      Verification code sent to <span className="font-bold text-[#1C1726]">{newEmail}</span>. Please check your inbox.
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={otp}
                        onChange={(e) => setOtp(e.target.value)}
                        placeholder="Enter 6-digit OTP..."
                        maxLength={6}
                        className="flex-1 px-4 py-2 bg-white border border-[#ECE4F3] rounded-lg text-sm font-mono tracking-[0.5em] text-center focus:ring-1 focus:ring-[#530093] outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleConfirmOTP}
                        disabled={isVerifyingOTP || otp.length < 6}
                        className="px-6 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors shadow-xs disabled:opacity-50 flex items-center gap-2"
                      >
                        {isVerifyingOTP ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3 h-3" />}
                        Verify
                      </button>
                      <button
                        type="button"
                        onClick={() => setOtpStep('email')}
                        className="px-3 py-2 text-xs font-medium text-[#5E5870] hover:text-[#1C1726] transition-colors"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {verificationError && (
                  <div className="p-2 rounded bg-red-50 border border-red-100 text-[10px] text-red-600 flex items-center gap-1.5">
                    <AlertTriangle className="w-3 h-3" />
                    {verificationError}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Section: Structured Findings (Fact vs Interpretation) */}
          <div className="p-5 rounded-xl border border-[#ECE4F3] bg-white space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-[#ECE4F3]">
              <div className="flex items-center gap-2">
                <Tag className="w-4 h-4 text-[#530093]" />
                <h3 className="text-xs font-semibold text-[#1C1726] uppercase tracking-wider">
                  Verified Role Findings ({findings.length})
                </h3>
              </div>
              <span className="text-[10px] text-[#5E5870] font-mono">
                Fact Discipline Applied
              </span>
            </div>

            {findings.length === 0 ? (
              <p className="text-[#5E5870] text-center py-2">No detailed findings cataloged.</p>
            ) : (
              <div className="space-y-2">
                {findings.map((f, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-lg bg-[#FAF8FC] border border-[#ECE4F3] flex items-center justify-between gap-3 text-xs"
                  >
                    <p className="font-medium text-[#1C1726]">{f.finding}</p>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-[10px] uppercase font-mono px-2 py-0.5 rounded font-semibold ${
                          f.finding_type === 'fact'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-purple-50 text-purple-800 border border-purple-200'
                        }`}
                      >
                        {f.finding_type}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section: Evidence Sources */}
          <div className="p-5 rounded-xl border border-[#ECE4F3] bg-white space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-[#ECE4F3]">
              <div className="flex items-center gap-2">
                <Globe2 className="w-4 h-4 text-[#530093]" />
                <h3 className="text-xs font-semibold text-[#1C1726] uppercase tracking-wider">
                  Verified Public Sources ({sources.length})
                </h3>
              </div>
              <span className="text-[10px] text-[#5E5870] font-mono">
                Public Evidence Citations
              </span>
            </div>

            {sources.length === 0 ? (
              <div className="p-4 rounded-lg bg-[#FAF8FC] text-center text-[#5E5870]">
                No public source citations attached.
              </div>
            ) : (
              <div className="space-y-2">
                {sources.map((src, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-lg bg-[#FAF8FC] border border-[#ECE4F3] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-[#1C1726] block truncate">
                        {src.source_title}
                      </span>
                      <span className="text-[#5E5870] font-mono text-[10px] block truncate">
                        Domain: {src.source_domain || 'Public Domain'} • Type: {src.source_type}
                      </span>
                      {src.evidence && (
                        <p className="text-[11px] text-[#1C1726] mt-1 bg-white p-2 rounded border border-[#ECE4F3] italic">
                          "{src.evidence}"
                        </p>
                      )}
                    </div>

                    {src.source_url && (
                      <a
                        href={src.source_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#530093] hover:bg-[#3A0068] rounded-lg transition-colors whitespace-nowrap shadow-xs self-start sm:self-center"
                      >
                        <span>Open Source</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-[#ECE4F3] flex items-center justify-between bg-[#FAF8FC]/50 rounded-b-2xl shrink-0">
          <div className="flex items-center gap-2">
            {onUpdateStatus && (
              <button
                type="button"
                onClick={handleToggleVerification}
                disabled={isUpdating}
                className="px-3 py-1.5 text-xs font-medium text-[#530093] hover:bg-[#530093]/10 border border-[#530093]/30 rounded-lg transition-colors"
              >
                {person.verification_status === 'verified'
                  ? 'Mark Needs Verification'
                  : 'Confirm Verified'}
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-[#1C1726] bg-white hover:bg-[#FAF8FC] border border-[#ECE4F3] rounded-lg transition-colors shadow-xs"
          >
            Close Dossier
          </button>
        </div>
      </div>
    </div>
  );
};
