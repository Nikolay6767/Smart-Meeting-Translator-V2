
export enum AppView {
  DASHBOARD = 'DASHBOARD',
  SESSION = 'SESSION',
  REPORT = 'REPORT',
  PROCESSING = 'PROCESSING'
}

export interface TranscriptionEntry {
  id: string;
  speaker: 'User' | 'Model' | 'System';
  text: string;
  translatedText?: string;
  timestamp: Date;
}

export interface MeetingTask {
  id: string;
  description: string;
  assignee: string;
  dueDate: string;
  priority: 'Low' | 'Medium' | 'High';
}

export interface MeetingSession {
  id: string;
  title: string;
  date: Date;
  sourceLanguage: string;
  targetLanguage: string;
  transcripts: TranscriptionEntry[];
  tasks?: MeetingTask[];
  summary?: string;
  notes?: string[];
  contractAnalysis?: string;
}

export type LanguageOption = {
  code: string;
  label: string;
  flag: string;
};

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'auto', label: 'Auto Detect', flag: '🔍' },
  { code: 'en', label: 'English', flag: '🇺🇸' },
  { code: 'my', label: 'Burmese', flag: '🇲🇲' },
  { code: 'ru', label: 'Russian', flag: '🇷🇺' },
  { code: 'zh', label: 'Chinese', flag: '🇨🇳' }
];

export interface AnalysisResult {
  summary: string;
  actionItems: string[];
  contractInsights?: string;
  professionalReport: string;
  transcripts?: TranscriptionEntry[];
}
