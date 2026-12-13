import React, { useState } from 'react';
import { KnowledgeBaseView } from './KnowledgeBaseView';
import { ProductKnowledgeView } from './ProductKnowledgeView';
import { EmailListsView } from './EmailListsView';

// Knowledge Base page: documents (uploads, Drive, mfilterit.com) and the structured product knowledge.
export function KnowledgeHub() {
  const [tab, setTab] = useState<'product' | 'documents' | 'email-lists'>('product');
  return (
    <div className="space-y-2">
      <div className="px-6 pt-6 flex gap-2">
        {([['product', 'Product knowledge'], ['documents', 'Documents and website'], ['email-lists', 'Email numbers and live clients']] as const).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`text-xs font-semibold rounded-full px-4 py-1.5 ${tab === k ? 'bg-[#530093] text-white' : 'bg-white border border-[#ECE4F3] text-[#1C1726]'}`}>{l}</button>
        ))}
      </div>
      {tab === 'product' ? <div className="p-6 pt-2"><ProductKnowledgeView /></div> : tab === 'email-lists' ? <div className="p-6 pt-2"><EmailListsView /></div> : <KnowledgeBaseView />}
    </div>
  );
}
