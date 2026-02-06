
import React, { useState, useCallback, useEffect } from 'react';
import { AppView, MeetingSession, SUPPORTED_LANGUAGES } from './types';
import Dashboard from './components/Dashboard';
import LiveSession from './components/LiveSession';
import ReportView from './components/ReportView';
import { processAudioFile } from './services/geminiService';

const App: React.FC = () => {
  const [view, setView] = useState<AppView>(AppView.DASHBOARD);
  const [currentSession, setCurrentSession] = useState<MeetingSession | null>(null);
  const [history, setHistory] = useState<MeetingSession[]>([]);
  const [processingStatus, setProcessingStatus] = useState('Initializing AI...');

  useEffect(() => {
    const saved = localStorage.getItem('meeting_history');
    if (saved) {
      try {
        setHistory(JSON.parse(saved).map((s: any) => ({ ...s, date: new Date(s.date) })));
      } catch (e) {
        console.error("Failed to load history", e);
      }
    }
  }, []);

  useEffect(() => {
    localStorage.setItem('meeting_history', JSON.stringify(history));
  }, [history]);

  const startSession = useCallback((source: string, target: string, title: string) => {
    const newSession: MeetingSession = {
      id: Math.random().toString(36).substring(7),
      title: title || `Meeting ${new Date().toLocaleDateString()}`,
      date: new Date(),
      sourceLanguage: source,
      targetLanguage: target,
      transcripts: []
    };
    setCurrentSession(newSession);
    setView(AppView.SESSION);
  }, []);

  const handleFileUpload = async (file: File, source: string, target: string, title: string) => {
    setView(AppView.PROCESSING);
    setProcessingStatus('Reading Audio Data...');
    
    try {
      const reader = new FileReader();
      reader.onload = async (e) => {
        const base64 = (e.target?.result as string).split(',')[1];
        setProcessingStatus('AI is listening to your recording...');
        
        try {
          const result = await processAudioFile(base64, file.type, source, target);
          
          const newSession: MeetingSession = {
            id: Math.random().toString(36).substring(7),
            title: title || file.name,
            date: new Date(),
            sourceLanguage: source,
            targetLanguage: target,
            transcripts: result.transcripts || []
          };
          
          setHistory(prev => [newSession, ...prev]);
          setCurrentSession(newSession);
          setView(AppView.REPORT);
        } catch (err) {
          console.error("Processing failed", err);
          alert("AI processing failed. Please check your file format.");
          setView(AppView.DASHBOARD);
        }
      };
      reader.readAsDataURL(file);
    } catch (err) {
      console.error("File read failed", err);
      setView(AppView.DASHBOARD);
    }
  };

  const resumeSession = useCallback((session: MeetingSession) => {
    setCurrentSession(session);
    setView(AppView.SESSION);
  }, []);

  const endSession = useCallback((session: MeetingSession) => {
    setHistory(prev => [session, ...prev]);
    setCurrentSession(session);
    setView(AppView.REPORT);
  }, []);

  const viewReport = useCallback((session: MeetingSession) => {
    setCurrentSession(session);
    setView(AppView.REPORT);
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2 cursor-pointer" onClick={() => setView(AppView.DASHBOARD)}>
            <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center text-white shadow-lg shadow-indigo-200">
              <i className="fa-solid fa-language"></i>
            </div>
            <div>
              <h1 className="font-bold text-slate-800 text-lg leading-none">Smart Translator</h1>
              <p className="text-[10px] text-slate-500 font-medium tracking-wider uppercase">By Mr Naing Lin Oo</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <button onClick={() => setView(AppView.DASHBOARD)} className={`text-sm font-medium px-3 py-2 rounded-md transition-colors ${view === AppView.DASHBOARD ? 'bg-slate-100 text-indigo-600' : 'text-slate-600 hover:text-slate-900'}`}>
              Dashboard
            </button>
            <div className="h-4 w-[1px] bg-slate-200"></div>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-slate-200 border border-slate-300 overflow-hidden">
                <img src="https://picsum.photos/32/32" alt="Avatar" />
              </div>
              <span className="text-sm font-semibold text-slate-700 hidden sm:inline">Admin User</span>
            </div>
          </div>
        </div>
      </header>
      <main className="flex-1 max-w-7xl mx-auto w-full p-4 sm:p-6 lg:p-8">
        {view === AppView.DASHBOARD && (
          <Dashboard history={history} onStartSession={startSession} onViewReport={viewReport} onResumeSession={resumeSession} onFileUpload={handleFileUpload} />
        )}
        {view === AppView.SESSION && currentSession && (
          <LiveSession session={currentSession} onEnd={endSession} onCancel={() => setView(AppView.DASHBOARD)} />
        )}
        {view === AppView.REPORT && currentSession && (
          <ReportView session={currentSession} onBack={() => setView(AppView.DASHBOARD)} />
        )}
        {view === AppView.PROCESSING && (
          <div className="h-[60vh] flex flex-col items-center justify-center space-y-8 animate-in fade-in duration-700">
            <div className="relative">
              <div className="w-32 h-32 bg-indigo-100 rounded-full flex items-center justify-center animate-pulse">
                <div className="w-24 h-24 bg-indigo-600 rounded-full flex items-center justify-center shadow-2xl shadow-indigo-200">
                  <i className="fa-solid fa-microchip-ai text-white text-4xl"></i>
                </div>
              </div>
              <div className="absolute -inset-4 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin"></div>
            </div>
            <div className="text-center space-y-4">
              <h2 className="text-2xl font-black text-slate-800 uppercase tracking-tighter">AI Processing Engine</h2>
              <div className="flex items-center justify-center gap-3">
                <div className="flex gap-1">
                  {[1,2,3,4,5].map(i => (
                    <div key={i} className="w-1.5 h-6 bg-indigo-500 rounded-full animate-bounce" style={{ animationDelay: `${i * 0.1}s` }}></div>
                  ))}
                </div>
                <p className="text-lg font-bold text-indigo-600 min-w-[300px]">{processingStatus}</p>
              </div>
              <p className="text-sm text-slate-400 font-medium max-w-md mx-auto">
                Our multimodal enterprise AI is transcribing, translating, and analyzing your meeting.
              </p>
            </div>
          </div>
        )}
      </main>
      <footer className="bg-white border-t border-slate-200 py-6 mt-auto">
        <div className="max-w-7xl mx-auto px-4 text-center">
          <p className="text-sm text-slate-500">
            &copy; {new Date().getFullYear()} Smart Meeting Translator by Mr Naing Lin Oo. Enterprise Solutions.
          </p>
        </div>
      </footer>
    </div>
  );
};

export default App;
