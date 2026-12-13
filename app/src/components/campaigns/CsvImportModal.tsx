import React, { useState } from 'react';
import { Upload, X, CheckCircle, AlertTriangle, FileText, ArrowRight } from 'lucide-react';
import { TargetAccount } from '../../types/campaign';

interface CsvImportModalProps {
  isOpen: boolean;
  campaignId: string;
  onClose: () => void;
  onImport: (accounts: Array<{
    company_name: string;
    website: string;
    country: string;
    industry: string;
    company_size: string;
  }>) => Promise<void>;
}

interface ParsedRow {
  company_name: string;
  website: string;
  country: string;
  industry: string;
  company_size: string;
  valid: boolean;
  errors: string[];
}

export const CsvImportModal: React.FC<CsvImportModalProps> = ({
  isOpen,
  campaignId,
  onClose,
  onImport,
}) => {
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [isImporting, setIsImporting] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setParseError(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      if (!text) {
        setParseError('The uploaded file appears to be empty.');
        return;
      }
      parseCSV(text);
    };
    reader.readAsText(file);
  };

  const parseCSV = (csvText: string) => {
    try {
      const lines = csvText.split(/\r\n|\n/).filter((l) => l.trim().length > 0);
      if (lines.length < 2) {
        setParseError('CSV must include a header row and at least one data row.');
        return;
      }

      // Parse headers
      const headers = lines[0]
        .split(',')
        .map((h) => h.trim().toLowerCase().replace(/^["']|["']$/g, ''));

      const colIdx = {
        company_name: headers.findIndex((h) => h === 'company_name' || h === 'company' || h === 'name'),
        website: headers.findIndex((h) => h === 'website' || h === 'url' || h === 'domain'),
        country: headers.findIndex((h) => h === 'country' || h === 'geography' || h === 'region'),
        industry: headers.findIndex((h) => h === 'industry' || h === 'sector'),
        company_size: headers.findIndex((h) => h === 'company_size' || h === 'size' || h === 'headcount'),
      };

      if (colIdx.company_name === -1) {
        setParseError('Required column "company_name" was not found in CSV header.');
        return;
      }

      const parsed: ParsedRow[] = [];

      for (let i = 1; i < lines.length; i++) {
        // Simple comma split respecting quotes
        const rawCells = lines[i].split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/);
        const cells = rawCells.map((c) => c.trim().replace(/^["']|["']$/g, ''));

        const company_name = colIdx.company_name !== -1 ? cells[colIdx.company_name] || '' : '';
        const website = colIdx.website !== -1 ? cells[colIdx.website] || '' : '';
        const country = colIdx.country !== -1 ? cells[colIdx.country] || '' : '';
        const industry = colIdx.industry !== -1 ? cells[colIdx.industry] || '' : '';
        const company_size = colIdx.company_size !== -1 ? cells[colIdx.company_size] || '' : '';

        const errors: string[] = [];
        if (!company_name.trim()) {
          errors.push('Missing company_name');
        }

        parsed.push({
          company_name,
          website,
          country,
          industry,
          company_size,
          valid: errors.length === 0,
          errors,
        });
      }

      setRows(parsed);
    } catch (err: any) {
      setParseError(err.message || 'Failed to parse CSV');
    }
  };

  const validRows = rows.filter((r) => r.valid);
  const invalidRows = rows.filter((r) => !r.valid);

  const handleExecuteImport = async () => {
    if (validRows.length === 0) return;
    setIsImporting(true);
    try {
      await onImport(validRows.map(({ valid, errors, ...data }) => data));
      onClose();
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="csv-modal-title"
    >
      <div className="bg-white rounded-2xl border border-[#ECE4F3] shadow-xl max-w-3xl w-full p-6 sm:p-7 my-8 animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#ECE4F3] mb-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#530093]/10 text-[#530093] flex items-center justify-center">
              <Upload className="w-5 h-5 stroke-[2]" />
            </div>
            <div>
              <h2 id="csv-modal-title" className="text-base sm:text-lg font-semibold text-[#1C1726]">
                Import Target Accounts (CSV)
              </h2>
              <p className="text-xs text-[#5E5870]">
                Expected columns: <span className="font-mono text-[#530093]">company_name, website, country, industry, company_size</span>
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

        {/* Upload Zone */}
        {rows.length === 0 ? (
          <div className="space-y-4">
            <label className="flex flex-col items-center justify-center p-8 rounded-xl border-2 border-dashed border-[#ECE4F3] hover:border-[#530093]/50 bg-[#FAF8FC]/50 hover:bg-[#FAF8FC] transition-colors cursor-pointer text-center">
              <Upload className="w-8 h-8 text-[#530093] mb-2" />
              <span className="text-xs font-semibold text-[#1C1726]">
                Click to browse or drag and drop a .csv file
              </span>
              <span className="text-[11px] text-[#5E5870] mt-1">
                CSV with company_name header
              </span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            {parseError && (
              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                <span>{parseError}</span>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {/* Detection Summary Badges */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-lg bg-[#FAF8FC] border border-[#ECE4F3]">
                <span className="text-[10px] text-[#5E5870] block">CSV File</span>
                <span className="text-xs font-semibold text-[#1C1726] truncate block">{fileName}</span>
              </div>
              <div className="p-3 rounded-lg bg-[#FAF8FC] border border-[#ECE4F3]">
                <span className="text-[10px] text-[#5E5870] block">Rows Detected</span>
                <span className="text-sm font-bold font-mono text-[#1C1726]">{rows.length}</span>
              </div>
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
                <span className="text-[10px] text-emerald-800 block">Valid Rows</span>
                <span className="text-sm font-bold font-mono text-emerald-900">{validRows.length}</span>
              </div>
              <div className="p-3 rounded-lg bg-red-50 border border-red-200">
                <span className="text-[10px] text-red-800 block">Invalid Rows</span>
                <span className="text-sm font-bold font-mono text-red-900">{invalidRows.length}</span>
              </div>
            </div>

            {/* Preview Table */}
            <div className="rounded-xl border border-[#ECE4F3] max-h-60 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF8FC] sticky top-0 border-b border-[#ECE4F3] text-[#5E5870] font-medium">
                  <tr>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Company</th>
                    <th className="py-2.5 px-3">Website</th>
                    <th className="py-2.5 px-3">Country</th>
                    <th className="py-2.5 px-3">Industry</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECE4F3]">
                  {rows.slice(0, 15).map((row, idx) => (
                    <tr key={idx} className={row.valid ? 'hover:bg-[#FAF8FC]/50' : 'bg-red-50/40'}>
                      <td className="py-2 px-3 whitespace-nowrap">
                        {row.valid ? (
                          <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700">
                            <CheckCircle className="w-3.5 h-3.5" /> Valid
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] text-red-700" title={row.errors.join(', ')}>
                            <AlertTriangle className="w-3.5 h-3.5" /> {row.errors[0]}
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-3 font-medium text-[#1C1726]">{row.company_name || '—'}</td>
                      <td className="py-2 px-3 text-[#5E5870] font-mono text-[11px]">{row.website || '—'}</td>
                      <td className="py-2 px-3 text-[#5E5870]">{row.country || '—'}</td>
                      <td className="py-2 px-3 text-[#5E5870]">{row.industry || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {rows.length > 15 && (
              <p className="text-[11px] text-[#5E5870] text-center">
                Showing first 15 rows of {rows.length}. All {validRows.length} valid rows will be saved.
              </p>
            )}

            {/* Actions */}
            <div className="flex items-center justify-between pt-3 border-t border-[#ECE4F3]">
              <button
                type="button"
                onClick={() => setRows([])}
                className="text-xs text-[#5E5870] hover:text-[#1C1726] underline"
              >
                Choose different file
              </button>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium text-[#1C1726] bg-[#FAF8FC] hover:bg-[#ECE4F3] border border-[#ECE4F3] rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleExecuteImport}
                  disabled={validRows.length === 0 || isImporting}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#530093] hover:bg-[#3A0068] rounded-lg transition-colors whitespace-nowrap shadow-xs disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{isImporting ? 'Importing...' : `Import ${validRows.length} Accounts`}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
