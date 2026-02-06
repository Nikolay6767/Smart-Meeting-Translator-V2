
"use client";

import React, { useState, useEffect, useRef } from 'react';
import { MeetingSession, SUPPORTED_LANGUAGES } from '../types';

interface DashboardProps {
  history: MeetingSession[];
  onStartSession: (source: string, target: string, title: string) => void;
  onViewReport: (session: MeetingSession) => void;
  onResumeSession?: (session: MeetingSession) => void;
  onFileUpload: (file: File, source: string, target: string, title: string) => void;
}

const Dashboard: React.FC<DashboardProps> = ({ history, onStartSession, onViewReport, onResumeSession, onFileUpload }) => {
  const [sourceLang, setSourceLang] = useState('auto');
  const [targetLang, setTargetLang] = useState('my');
  const [title, setTitle] = useState('');
  const [unfinishedSession, setUnfinishedSession] = useState<MeetingSession | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const lastId = localStorage.getItem('last_active_session_id');
    if (lastId) {
      const meta = localStorage.getItem(`active_session_meta_${lastId}`);
      if (meta) {
        try {
          const parsed = JSON.parse(meta);
          setUnfinishedSession({ ...parsed, date: new Date(parsed.date) });
        } catch (e) { console.error("Error parsing meta", e); }
      }
    }
  }, []);

  const handleDiscardUnfinished = () => {
    if (unfinishedSession) {
      localStorage.removeItem(`recovery_session_${unfinishedSession.id}`);
      localStorage.removeItem(`active_session_meta_${unfinishedSession.id}`);
      localStorage.removeItem('last_active_session_id');
      setUnfinishedSession(null);
    }
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.type === "dragenter" || e.type === "dragover") setDragActive(true);
    else if (e.type === "dragleave") setDragActive(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer.files?.[0]) {
      const file = e.dataTransfer.files[0];
      onFileUpload(file, sourceLang, targetLang, title || file.name);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
      <div className="lg:col-span-1 space-y-6">
        {unfinishedSession && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 shadow-lg">
            <h3 className="font-bold text-amber-900 text-sm mb-4">Unfinished Session</h3>
            <div className="flex flex-col gap-2">
              <button onClick={() => onResumeSession?.(unfinishedSession)} className="w-full bg-amber-600 text-white py-2 rounded-xl text-xs font-black uppercase">Resume</button>
              <button onClick={handleDiscardUnfinished} className="w-full bg-white text-amber-800 border border-amber-200 py-2 rounded-xl text-xs font-bold">Discard</button>
            </div>
          </div>
        )}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
          <h2 className="text-xl font-bold text-slate-800 mb-6">New Meeting</h2>
          <div className="space-y-4">
            <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Meeting Title" className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500" />
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase">Source</label>
                <select value={sourceLang} onChange={(e) => setSourceLang(e.target.value)} className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl">
                  {SUPPORTED_LANGUAGES.map(lang => ( <option key={lang.code} value={lang.code}>{lang.flag} {lang.label}</option> ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase">Target</label>
                <select value={targetLang} onChange={(e) => setTargetLang(e.target.value)} className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl">
                  {SUPPORTED_LANGUAGES.filter(l => l.code !== 'auto').map(lang => ( <option key={lang.code} value={lang.code}>{lang.flag} {lang.label}</option> ))}
                </select>
              </div>
            </div>
            <button onClick={() => onStartSession(sourceLang, targetLang, title)} className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 rounded-xl shadow-lg transition-all">Start Live Meeting</button>
            <div className="text-center text-[10px] text-slate-400 font-bold uppercase my-2">OR</div>
            <div 
              className={`border-2 border-dashed rounded-2xl p-6 text-center transition-all cursor-pointer ${dragActive ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 hover:border-indigo-300'}`}
              onDragEnter={handleDrag} onDragLeave={handleDrag} onDragOver={handleDrag} onDrop={handleDrop} onClick={() => fileInputRef.current?.click()}
            >
              <input ref={fileInputRef} type="file" className="hidden" accept="audio/*,video/*" onChange={(e) => e.target.files?.[0] && onFileUpload(e.target.files[0], sourceLang, targetLang, title || e.target.files[0].name)} />
              <i className="fa-solid fa-cloud-arrow-up text-2xl text-slate-300 mb-2"></i>
              <p className="text-xs font-bold text-slate-600">Drag Recording File</p>
            </div>
          </div>
        </div>
      </div>
      <div className="lg:col-span-2 space-y-4">
        <h2 className="text-xl font-bold text-slate-800">Recent Activity</h2>
        {history.length === 0 ? (
          <div className="bg-white p-12 rounded-2xl border border-dashed border-slate-200 text-center text-slate-500">No meetings found. Start your first session!</div>
        ) : (
          <div className="grid gap-4">
            {history.map(session => (
              <div key={session.id} onClick={() => onViewReport(session)} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm hover:shadow-md cursor-pointer flex items-center justify-between group transition-all">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 bg-slate-50 rounded-lg flex items-center justify-center text-slate-400 group-hover:text-indigo-600 group-hover:bg-indigo-50 transition-colors">
                    <i className="fa-solid fa-file-lines"></i>
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-800 group-hover:text-indigo-600">{session.title}</h3>
                    <p className="text-xs text-slate-500">{session.date.toLocaleDateString()} &bull; {SUPPORTED_LANGUAGES.find(l => l.code === session.targetLanguage)?.label}</p>
                  </div>
                </div>
                <i className="fa-solid fa-chevron-right text-slate-300 group-hover:text-indigo-400 transition-colors"></i>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default Dashboard;
