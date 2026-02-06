
"use client";

import React, { useState, useEffect, useRef } from 'react';
import { MeetingSession, AnalysisResult } from '../types';
import { generateMeetingReport } from '../services/geminiService';

const ReportView: React.FC<{ session: MeetingSession; onBack: () => void }> = ({ session, onBack }) => {
  const [loading, setLoading] = useState(true);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const pdfRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    generateMeetingReport(session.transcripts.map(t => `${t.speaker}: ${t.text}`).join('\n'), 'auto', 'Burmese')
      .then(res => { 
        setAnalysis(res); 
        setLoading(false); 
      })
      .catch(err => {
        console.error("Report generation failed", err);
        setLoading(false);
      });
  }, [session]);

  const handleExportPDF = () => {
    if (typeof window !== 'undefined' && (window as any).html2pdf && pdfRef.current) {
      const options = {
        margin: 10,
        filename: `${session.title.replace(/\s+/g, '_')}_Meeting_Report.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2 },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
      };
      (window as any).html2pdf().set(options).from(pdfRef.current).save();
    } else {
      alert("PDF engine is still loading. Please try again in a moment.");
    }
  };

  if (loading) return (
    <div className="flex flex-col items-center justify-center h-[60vh] space-y-6">
      <div className="w-16 h-16 border-4 border-indigo-100 border-t-indigo-600 rounded-full animate-spin"></div>
      <div className="text-center">
        <h3 className="text-lg font-bold text-slate-800">Synthesizing Final Report</h3>
        <p className="text-sm text-slate-400">Our enterprise AI is organizing transcripts and notes...</p>
      </div>
    </div>
  );

  return (
    <div className="max-w-4xl mx-auto pb-12 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex items-center justify-between mb-8">
        <button onClick={onBack} className="flex items-center gap-2 text-sm font-bold text-slate-400 hover:text-indigo-600 transition-colors">
          <i className="fa-solid fa-arrow-left"></i> Back to Dashboard
        </button>
        <div className="flex gap-2">
           <button onClick={handleExportPDF} className="bg-indigo-600 text-white px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest flex items-center gap-2 shadow-lg shadow-indigo-100 hover:bg-indigo-700 transition-all">
             <i className="fa-solid fa-file-pdf"></i> Export Official Report
           </button>
        </div>
      </div>

      <div className="bg-white p-10 sm:p-16 rounded-3xl border border-slate-200 shadow-xl overflow-hidden relative" ref={pdfRef}>
        <div className="absolute top-0 left-0 w-full h-2 bg-indigo-600"></div>
        
        <div className="flex flex-col sm:flex-row justify-between items-start gap-6 mb-12">
          <div>
            <h1 className="text-4xl font-black text-slate-900 tracking-tighter mb-2">{session.title}</h1>
            <div className="flex flex-wrap gap-4">
               <div className="flex items-center gap-2 text-slate-400 text-xs font-bold uppercase tracking-wider">
                 <i className="fa-solid fa-calendar"></i> {session.date.toLocaleDateString()}
               </div>
               <div className="flex items-center gap-2 text-slate-400 text-xs font-bold uppercase tracking-wider">
                 <i className="fa-solid fa-clock"></i> {session.date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
               </div>
            </div>
          </div>
          <div className="px-4 py-2 bg-slate-50 border border-slate-100 rounded-xl text-center">
             <span className="block text-[10px] font-black text-slate-300 uppercase tracking-widest">Translator ID</span>
             <span className="text-[11px] font-bold text-indigo-600">ENTERPRISE-v2.5-NLP</span>
          </div>
        </div>

        <div className="grid gap-10">
          <section>
            <div className="flex items-center gap-3 mb-4 border-b border-slate-100 pb-2">
              <i className="fa-solid fa-clipboard-list text-indigo-600"></i>
              <h2 className="font-black text-slate-900 uppercase text-xs tracking-[0.2em]">Executive Summary</h2>
            </div>
            <p className="text-slate-700 leading-relaxed text-sm font-medium">{analysis?.summary}</p>
          </section>

          <section>
            <div className="flex items-center gap-3 mb-4 border-b border-slate-100 pb-2">
              <i className="fa-solid fa-bullseye text-indigo-600"></i>
              <h2 className="font-black text-slate-900 uppercase text-xs tracking-[0.2em]">Actionable Items</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {analysis?.actionItems.map((item, i) => (
                <div key={i} className="flex gap-3 p-4 bg-slate-50 rounded-2xl border border-slate-100">
                  <div className="w-6 h-6 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 text-[10px] font-black flex-shrink-0">
                    {i + 1}
                  </div>
                  <p className="text-xs text-slate-700 font-bold leading-normal">{item}</p>
                </div>
              ))}
            </div>
          </section>

          <section>
            <div className="flex items-center gap-3 mb-4 border-b border-slate-100 pb-2">
              <i className="fa-solid fa-file-contract text-indigo-600"></i>
              <h2 className="font-black text-slate-900 uppercase text-xs tracking-[0.2em]">Business & Contractual Insights</h2>
            </div>
            <div className="bg-indigo-50/50 p-6 rounded-3xl border border-indigo-100/50 text-slate-700 text-sm italic font-medium">
              {analysis?.contractInsights || "No specific contractual obligations detected in this session."}
            </div>
          </section>

          <section>
            <div className="flex items-center gap-3 mb-4 border-b border-slate-100 pb-2">
              <i className="fa-solid fa-newspaper text-indigo-600"></i>
              <h2 className="font-black text-slate-900 uppercase text-xs tracking-[0.2em]">Full Meeting Report</h2>
            </div>
            <div className="text-slate-700 text-sm whitespace-pre-wrap leading-loose font-medium bg-slate-50 p-6 rounded-3xl border border-slate-100">
              {analysis?.professionalReport}
            </div>
          </section>
        </div>

        <div className="mt-16 pt-8 border-t border-slate-100 flex justify-between items-center opacity-40">
           <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Generated by Smart Meeting Translator</div>
           <div className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Certified Enterprise Assistant</div>
        </div>
      </div>
    </div>
  );
};

export default ReportView;
