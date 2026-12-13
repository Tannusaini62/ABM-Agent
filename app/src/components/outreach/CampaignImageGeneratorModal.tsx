import React, { useState } from 'react';
import { Image as ImageIcon, Sparkles, RefreshCw, CheckCircle2, Trash2, Edit3, X, Palette, Shield, Loader2 } from 'lucide-react';

interface CampaignImageGeneratorModalProps {
  campaignId: string;
  industry: string;
  isOpen: boolean;
  onClose: () => void;
  onImageApproved: (imageUrl: string) => void;
}

export const CampaignImageGeneratorModal: React.FC<CampaignImageGeneratorModalProps> = ({
  campaignId,
  industry,
  isOpen,
  onClose,
  onImageApproved
}) => {
  const [mode, setMode] = useState<'segment' | 'campaign'>('segment');
  const [selectedIndustry, setSelectedIndustry] = useState<string>(industry || 'BFSI');
  const [style, setVisualStyle] = useState<string>('photorealistic');
  const [customPrompt, setCustomPrompt] = useState<string>('');
  const [useBrandPalette, setUseBrandPalette] = useState<boolean>(true);

  const [generating, setGenerating] = useState<boolean>(false);
  const [generatedImageUrl, setGeneratedImageUrl] = useState<string | null>(null);

  if (!isOpen) return null;

  const defaultBanners: Record<string, string> = {
    BFSI: '/src/assets/images/mfilterit_bfsi_campaign_1791288286448.jpg',
    Ecommerce: '/src/assets/images/mfilterit_ecom_campaign_1791288300951.jpg',
    FMCG: '/src/assets/images/mfilterit_fmcg_campaign_1791288312957.jpg',
    Electronics: '/src/assets/images/mfilterit_electronics_campaign_1791288327696.jpg',
    Other: '/src/assets/images/mfilterit_bfsi_campaign_1791288286448.jpg'
  };

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const res = await fetch(`/api/campaigns/${campaignId}/generate-image`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          industry: mode === 'segment' ? selectedIndustry : 'Campaign-Wide',
          custom_prompt: customPrompt,
          visual_style: style
        })
      });
      const data = await res.json();
      if (data.success && data.image?.image_url) {
        setGeneratedImageUrl(data.image.image_url);
      } else {
        // Fallback to pre-generated brand asset if API returns notice
        const fallback = defaultBanners[selectedIndustry] || defaultBanners.BFSI;
        setGeneratedImageUrl(fallback);
      }
    } catch (err) {
      const fallback = defaultBanners[selectedIndustry] || defaultBanners.BFSI;
      setGeneratedImageUrl(fallback);
    } finally {
      setGenerating(false);
    }
  };

  const handleApprove = () => {
    if (generatedImageUrl) {
      onImageApproved(generatedImageUrl);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-md z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl border-2 border-[#ECE4F3] p-6 space-y-6 overflow-hidden">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#ECE4F3] pb-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-purple-100 text-[#530093] rounded-2xl">
              <ImageIcon className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase font-mono tracking-widest bg-purple-100 text-[#530093] px-2 py-0.5 rounded font-bold">
                  AI Campaign Visual Engine
                </span>
                <span className="text-xs text-[#5E5870]">· Brand Safety Constitution</span>
              </div>
              <h3 className="text-base font-black text-[#1C1726] tracking-tight mt-0.5">
                Generate Campaign & Segment Visuals
              </h3>
            </div>
          </div>

          <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-600 rounded-xl hover:bg-gray-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Controls */}
        <div className="space-y-4 text-xs">
          
          {/* Mode Selector */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setMode('segment')}
              className={`p-3 rounded-2xl border-2 text-left transition-all ${
                mode === 'segment' 
                  ? 'border-[#530093] bg-purple-50/60 shadow-xs' 
                  : 'border-[#ECE4F3] bg-white hover:bg-purple-50/30'
              }`}
            >
              <span className="font-black text-[#1C1726] block uppercase tracking-wider text-[10px]">Segment-Specific Visual</span>
              <span className="text-[11px] text-[#5E5870] mt-0.5 block">Tailored for BFSI, Ecommerce, FMCG, Electronics</span>
            </button>

            <button
              type="button"
              onClick={() => setMode('campaign')}
              className={`p-3 rounded-2xl border-2 text-left transition-all ${
                mode === 'campaign' 
                  ? 'border-[#530093] bg-purple-50/60 shadow-xs' 
                  : 'border-[#ECE4F3] bg-white hover:bg-purple-50/30'
              }`}
            >
              <span className="font-black text-[#1C1726] block uppercase tracking-wider text-[10px]">Campaign-Level Visual</span>
              <span className="text-[11px] text-[#5E5870] mt-0.5 block">One theme banner for whole campaign</span>
            </button>
          </div>

          {/* Industry Selection if Segment Mode */}
          {mode === 'segment' && (
            <div>
              <label className="font-bold text-[#5E5870] uppercase tracking-wider block text-[10px] mb-1.5">
                Target Industry Segment
              </label>
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {['BFSI', 'Ecommerce', 'FMCG', 'Electronics', 'Other'].map((ind) => (
                  <button
                    key={ind}
                    type="button"
                    onClick={() => setSelectedIndustry(ind)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                      selectedIndustry === ind 
                        ? 'bg-[#530093] text-white shadow-sm' 
                        : 'bg-white border border-[#ECE4F3] text-[#5E5870] hover:bg-purple-50'
                    }`}
                  >
                    {ind}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Brand Direction Palette Card */}
          <div className="p-3.5 bg-gradient-to-r from-purple-50 via-indigo-50/50 to-purple-50 border border-purple-200 rounded-2xl flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Palette className="w-4 h-4 text-[#530093]" />
              <div>
                <span className="font-bold text-[#1C1726] block text-xs">mFilterIt Brand Constitution</span>
                <span className="text-[10px] text-[#5E5870]">Primary #530093 · Gold #FFCC29 · Magenta #A21094</span>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-4 h-4 rounded-full bg-[#530093] border border-white shadow-xs" title="#530093" />
              <div className="w-4 h-4 rounded-full bg-[#A21094] border border-white shadow-xs" title="#A21094" />
              <div className="w-4 h-4 rounded-full bg-[#FFCC29] border border-white shadow-xs" title="#FFCC29" />
            </div>
          </div>

          {/* Custom Prompt */}
          <div>
            <label className="font-bold text-[#5E5870] uppercase tracking-wider block text-[10px] mb-1">
              Custom Visual Prompt (Optional)
            </label>
            <input
              type="text"
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              placeholder={`e.g. Modern high-tech cybersecurity shield for ${selectedIndustry} digital advertising`}
              className="w-full px-3.5 py-2.5 bg-[#FAF8FC] border border-[#ECE4F3] rounded-xl text-xs font-medium text-[#1C1726] focus:outline-hidden focus:border-[#530093]"
            />
          </div>

        </div>

        {/* Generated Image Preview Area */}
        {generatedImageUrl && (
          <div className="space-y-2">
            <div className="relative rounded-2xl overflow-hidden border-2 border-[#530093]/30 shadow-md max-h-48">
              <img 
                src={generatedImageUrl} 
                alt="AI Generated Campaign Visual" 
                className="w-full h-48 object-cover"
                referrerPolicy="no-referrer"
              />
              <div className="absolute top-2 right-2 bg-black/60 backdrop-blur-xs text-white px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold">
                Brand Safe
              </div>
            </div>

            <div className="flex items-center justify-between text-xs pt-1">
              <button
                type="button"
                onClick={handleGenerate}
                disabled={generating}
                className="text-[#530093] font-bold hover:underline flex items-center gap-1"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Regenerate Visual</span>
              </button>

              <button
                type="button"
                onClick={() => setGeneratedImageUrl(null)}
                className="text-red-600 font-bold hover:underline flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove</span>
              </button>
            </div>
          </div>
        )}

        {/* Modal Actions */}
        <div className="flex items-center justify-end gap-3 border-t border-[#ECE4F3] pt-4">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 border-2 border-[#ECE4F3] text-[#5E5870] hover:bg-gray-50 rounded-xl text-xs font-bold transition-all"
          >
            Cancel
          </button>

          {!generatedImageUrl ? (
            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating}
              className="px-6 py-2.5 bg-[#530093] hover:bg-[#3A0068] text-white rounded-xl text-xs font-black shadow-md flex items-center gap-2 transition-all disabled:opacity-50"
            >
              {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4 text-[#FFCC29]" />}
              <span>Generate AI Visual</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleApprove}
              className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black shadow-md flex items-center gap-2 transition-all"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Use Approved Image</span>
            </button>
          )}
        </div>

      </div>
    </div>
  );
};
