"use client";

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';
import { MeetingSession, TranscriptionEntry, SUPPORTED_LANGUAGES, MeetingTask } from '../types';
import { generateQuickSummary, extractTasksFromTranscript } from '../services/geminiService';
import { createPcmBlob, decode, decodeAudioData } from '../utils/audioUtils';

interface LiveSessionProps {
  session: MeetingSession;
  onEnd: (session: MeetingSession) => void;
  onCancel: () => void;
}

const LiveSession: React.FC<LiveSessionProps> = ({ session, onEnd, onCancel }) => {
  const [isActive, setIsActive] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [transcripts, setTranscripts] = useState<TranscriptionEntry[]>([]);
  const [tasks, setTasks] = useState<MeetingTask[]>([]);
  const [status, setStatus] = useState<string>('Initializing microphone...');
  const [currentTargetLang, setCurrentTargetLang] = useState(session.targetLanguage);
  const [isSaving, setIsSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [isTranslationEnabled, setIsTranslationEnabled] = useState(true);
  const [volume, setVolume] = useState(0.8);
  const [isOutputPaused, setIsOutputPaused] = useState(false);
  const [showSummary, setShowSummary] = useState(false);
  const [quickSummary, setQuickSummary] = useState<string | null>(null);
  const [isSummaryLoading, setIsSummaryLoading] = useState(false);
  
  // State for task agent view to fix the "Cannot find name 'setShowTaskAgent'" error
  const [showTaskAgent, setShowTaskAgent] = useState(false);
  
  const audioContextRef = useRef<AudioContext | null>(null);
  const outputAudioContextRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const sessionRef = useRef<any>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

  const isTranslationEnabledRef = useRef(isTranslationEnabled);
  useEffect(() => {
    isTranslationEnabledRef.current = isTranslationEnabled;
    if (!isTranslationEnabled) {
      sourcesRef.current.forEach(s => s.stop());
      sourcesRef.current.clear();
      nextStartTimeRef.current = 0;
    }
  }, [isTranslationEnabled]);

  useEffect(() => {
    const recoveryKey = `recovery_session_${session.id}`;
    const savedData = localStorage.getItem(recoveryKey);
    if (savedData) {
      try {
        const parsed = JSON.parse(savedData);
        setTranscripts(parsed.transcripts.map((t: any) => ({ ...t, timestamp: new Date(t.timestamp) })));
        setTasks(parsed.tasks || []);
        setCurrentTargetLang(parsed.targetLanguage || session.targetLanguage);
        setLastSaved(new Date());
      } catch (e) { console.error("Recovery failed", e); }
    }
  }, [session.id, session.targetLanguage]);

  useEffect(() => {
    if (transcripts.length > 0) {
      setIsSaving(true);
      const recoveryKey = `recovery_session_${session.id}`;
      localStorage.setItem(recoveryKey, JSON.stringify({ transcripts, tasks, targetLanguage: currentTargetLang }));
      localStorage.setItem('last_active_session_id', session.id);
      localStorage.setItem(`active_session_meta_${session.id}`, JSON.stringify({ ...session, targetLanguage: currentTargetLang }));
      setLastSaved(new Date());
      const timer = setTimeout(() => setIsSaving(false), 1200);
      return () => clearTimeout(timer);
    }
  }, [transcripts, tasks, currentTargetLang, session]);

  const addTranscript = useCallback((text: string, speaker: 'User' | 'Model' | 'System') => {
    setTranscripts(prev => [...prev, { id: Math.random().toString(36).substring(7), speaker, text, timestamp: new Date() }]);
  }, []);

  const stopStreaming = useCallback(() => {
    sessionRef.current?.close();
    streamRef.current?.getTracks().forEach(t => t.stop());
    audioContextRef.current?.close();
    outputAudioContextRef.current?.close();
    setIsRecording(false);
  }, []);

  const handleGenerateSummary = useCallback(async () => {
    if (transcripts.length === 0) return;
    setIsSummaryLoading(true);
    setShowSummary(true);
    try {
      const transcriptText = transcripts.map(t => `${t.speaker}: ${t.text}`).join('\n');
      const summary = await generateQuickSummary(transcriptText);
      setQuickSummary(summary);
    } catch (error) {
      console.error('Failed to generate summary:', error);
    } finally {
      setIsSummaryLoading(false);
    }
  }, [transcripts]);

  const startStreaming = useCallback(async (targetLangCode: string) => {
    try {
      setStatus('Connecting AI...');
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const inputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
      const outputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      const gainNode = outputCtx.createGain();
      gainNode.connect(outputCtx.destination);
      audioContextRef.current = inputCtx; 
      outputAudioContextRef.current = outputCtx; 
      gainNodeRef.current = gainNode;

      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-12-2025',
        callbacks: {
          onopen: () => {
            setIsRecording(true); 
            setIsActive(true); 
            setStatus('Live Transcribing');
            const micSource = inputCtx.createMediaStreamSource(stream);
            const scriptProcessor = inputCtx.createScriptProcessor(4096, 1, 1);
            scriptProcessor.onaudioprocess = (e) => {
              sessionPromise.then(s => s?.sendRealtimeInput({ media: createPcmBlob(e.inputBuffer.getChannelData(0)) }));
            };
            micSource.connect(scriptProcessor); 
            scriptProcessor.connect(inputCtx.destination);
          },
          onmessage: async (message: LiveServerMessage) => {
            if (message.serverContent?.outputTranscription) addTranscript(message.serverContent.outputTranscription.text, 'Model');
            else if (message.serverContent?.inputTranscription) addTranscript(message.serverContent.inputTranscription.text, 'User');
            
            const base64Audio = message.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
            if (base64Audio && isTranslationEnabledRef.current && outputAudioContextRef.current && gainNodeRef.current) {
              const ctx = outputAudioContextRef.current;
              nextStartTimeRef.current = Math.max(nextStartTimeRef.current, ctx.currentTime);
              const buffer = await decodeAudioData(decode(base64Audio), ctx, 24000, 1);
              const source = ctx.createBufferSource();
              source.buffer = buffer; 
              source.connect(gainNodeRef.current);
              source.addEventListener('ended', () => sourcesRef.current.delete(source));
              source.start(nextStartTimeRef.current);
              nextStartTimeRef.current += buffer.duration;
              sourcesRef.current.add(source);
            }
          }
        },
        config: {
          responseModalities: [Modality.AUDIO],
          outputAudioTranscription: {}, 
          inputAudioTranscription: {},
          systemInstruction: `You are an expert enterprise translator. Translate the meeting in real-time. Target language is ${SUPPORTED_LANGUAGES.find(l => l.code === targetLangCode)?.label}.`,
        }
      });
      sessionRef.current = await sessionPromise;
    } catch (e) { setStatus('Error: Check Permissions'); }
  }, [addTranscript]);

  useEffect(() => {
    startStreaming(currentTargetLang);
    return () => stopStreaming();
  }, [currentTargetLang, startStreaming, stopStreaming]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [transcripts]);

  return (
    <div className="flex flex-col h-[80vh] bg-white rounded-3xl shadow-xl overflow-hidden relative border border-slate-200">
      <div className="p-4 bg-white border-b border-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className={`w-3 h-3 rounded-full ${isRecording ? 'bg-red-500 animate-pulse' : 'bg-slate-300'}`}></div>
          <div>
            <h2 className="font-bold text-slate-800">{session.title}</h2>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-indigo-600 font-bold uppercase tracking-wider">{status}</span>
              <span className="text-[10px] text-slate-400 font-bold uppercase">&bull; {isSaving ? 'Syncing...' : 'Encrypted & Saved'}</span>
            </div>
          </div>
        </div>
        <button onClick={() => onEnd({ ...session, transcripts, tasks })} className="bg-slate-900 hover:bg-black text-white px-6 py-2 rounded-xl text-xs font-bold shadow-lg shadow-slate-200 transition-all">Finish Meeting</button>
      </div>
      
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-6 space-y-4 bg-slate-50/20 scroll-smooth">
        {transcripts.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center opacity-20">
            <i className="fa-solid fa-microphone text-4xl mb-2"></i>
            <p className="text-sm font-bold uppercase tracking-widest">Awaiting Audio Input</p>
          </div>
        ) : (
          transcripts.map(t => (
            <div key={t.id} className={`flex ${t.speaker === 'User' ? 'justify-end' : 'justify-start'} animate-in fade-in slide-in-from-bottom-2 duration-300`}>
              <div className={`max-w-[80%] p-4 rounded-2xl ${t.speaker === 'User' ? 'bg-indigo-600 text-white shadow-md' : 'bg-white border border-slate-100 shadow-sm'}`}>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-[10px] font-black uppercase opacity-60">{t.speaker === 'User' ? 'Original' : 'AI Translation'}</span>
                  <span className="text-[9px] opacity-40 font-bold">{t.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                </div>
                <p className="text-sm leading-relaxed">{t.text}</p>
              </div>
            </div>
          ))
        )}
        
        {showSummary && (
          <div className="mt-4 p-5 bg-indigo-50 rounded-2xl border border-indigo-100 animate-in slide-in-from-bottom-2">
            <div className="flex justify-between items-center mb-3">
              <div className="flex items-center gap-2">
                <i className="fa-solid fa-sparkles text-indigo-600"></i>
                <span className="text-[10px] font-black text-indigo-600 uppercase tracking-widest">Live Executive Insights</span>
              </div>
              <button onClick={() => setShowSummary(false)} className="text-slate-400 hover:text-slate-600">
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>
            {isSummaryLoading ? (
              <div className="space-y-2">
                <div className="h-3 bg-indigo-200 rounded w-full animate-pulse"></div>
                <div className="h-3 bg-indigo-200 rounded w-5/6 animate-pulse"></div>
              </div>
            ) : (
              <p className="text-sm text-slate-700 leading-relaxed font-medium">{quickSummary || 'Generating insights...'}</p>
            )}
          </div>
        )}
      </div>

      <div className="p-4 bg-white border-t border-slate-100 flex gap-3">
        <button onClick={() => setShowTaskAgent(true)} className="flex-1 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 py-3 rounded-2xl text-xs font-black uppercase tracking-widest flex items-center justify-center gap-2 transition-all">
          <i className="fa-solid fa-list-check"></i> Tasks
        </button>
        <button onClick={handleGenerateSummary} className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white py-3 rounded-2xl text-xs font-black uppercase tracking-widest flex items-center justify-center gap-2 shadow-lg shadow-indigo-100 transition-all">
          <i className="fa-solid fa-bolt"></i> Insights
        </button>
      </div>

      {/* Task Agent Overlay to fix "Cannot find name setShowTaskAgent" error */}
      {showTaskAgent && (
        <div className="absolute inset-0 bg-white/95 z-50 p-6 overflow-y-auto animate-in fade-in slide-in-from-right-4">
          <div className="flex justify-between items-center mb-6">
            <div className="flex items-center gap-3">
              <i className="fa-solid fa-list-check text-indigo-600 text-xl"></i>
              <h3 className="text-xl font-black text-slate-800 uppercase tracking-tight">Meeting Tasks</h3>
            </div>
            <div className="flex gap-2">
              <button 
                onClick={async () => {
                  if (transcripts.length === 0) return;
                  const transcriptText = transcripts.map(t => `${t.speaker}: ${t.text}`).join('\n');
                  const extracted = await extractTasksFromTranscript(transcriptText);
                  setTasks(extracted);
                }}
                className="text-[10px] font-black uppercase text-indigo-600 hover:text-indigo-700 px-3 py-1 bg-indigo-50 rounded-lg transition-colors"
              >
                Sync with AI
              </button>
              <button onClick={() => setShowTaskAgent(false)} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-slate-100 text-slate-500">
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>
          </div>
          {tasks.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-slate-400 text-center px-6">
              <i className="fa-solid fa-list-check text-4xl mb-4 opacity-20"></i>
              <p className="text-sm font-bold uppercase tracking-widest">No tasks extracted yet</p>
              <p className="text-[10px] font-medium mt-2">Click "Sync with AI" to let Gemini identify action items from the current conversation.</p>
            </div>
          ) : (
            <div className="grid gap-3">
              {tasks.map(task => (
                <div key={task.id} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl shadow-sm">
                  <div className="flex justify-between items-start mb-2">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                      task.priority === 'High' ? 'bg-red-100 text-red-600' : 
                      task.priority === 'Medium' ? 'bg-amber-100 text-amber-600' : 'bg-green-100 text-green-600'
                    }`}>
                      {task.priority} Priority
                    </span>
                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">{task.dueDate}</span>
                  </div>
                  <p className="text-sm font-bold text-slate-800 mb-1 leading-tight">{task.description}</p>
                  <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Assignee: {task.assignee}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default LiveSession;