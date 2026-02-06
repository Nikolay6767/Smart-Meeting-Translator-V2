
import { GoogleGenAI, Modality, Type } from "@google/genai";
import { AnalysisResult, TranscriptionEntry, MeetingTask } from "../types";

const MODEL_TEXT = 'gemini-3-pro-preview';

export const getGeminiClient = () => {
  return new GoogleGenAI({ apiKey: process.env.API_KEY });
};

export const processAudioFile = async (
  base64Data: string,
  mimeType: string,
  sourceLang: string,
  targetLang: string
): Promise<AnalysisResult> => {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  const sourceLangInstruction = sourceLang === 'auto' 
    ? "Automatically detect the source language (English, Russian, Chinese, or Burmese)." 
    : `The source language is ${sourceLang}.`;

  const prompt = `
    You are an expert meeting minute taker. 
    1. Listen to the audio.
    2. ${sourceLangInstruction}
    3. Transcribe dialogue accurately.
    4. Translate the summary and reports into ${targetLang}.
    5. Return JSON matching the schema.
  `;

  const response = await ai.models.generateContent({
    model: MODEL_TEXT,
    contents: {
      parts: [
        { inlineData: { data: base64Data, mimeType: mimeType } },
        { text: prompt }
      ]
    },
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING },
          actionItems: { type: Type.ARRAY, items: { type: Type.STRING } },
          contractInsights: { type: Type.STRING },
          professionalReport: { type: Type.STRING },
          transcripts: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                speaker: { type: Type.STRING },
                text: { type: Type.STRING }
              }
            }
          }
        },
        required: ["summary", "actionItems", "professionalReport", "transcripts"]
      }
    }
  });

  const rawJson = JSON.parse(response.text || '{}');
  const processedTranscripts: TranscriptionEntry[] = (rawJson.transcripts || []).map((t: any) => ({
    id: t.id || Math.random().toString(36).substring(7),
    speaker: 'Model',
    text: t.text,
    timestamp: new Date()
  }));

  return { ...rawJson, transcripts: processedTranscripts };
};

export const generateMeetingReport = async (
  transcript: string,
  sourceLang: string,
  targetLang: string
): Promise<AnalysisResult> => {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  const prompt = `Analyze meeting transcript. Source: ${sourceLang === 'auto' ? 'detect' : sourceLang}, Target: ${targetLang}.`;
  const response = await ai.models.generateContent({
    model: MODEL_TEXT,
    contents: `${prompt}\n\nTranscript:\n${transcript}`,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING },
          actionItems: { type: Type.ARRAY, items: { type: Type.STRING } },
          contractInsights: { type: Type.STRING },
          professionalReport: { type: Type.STRING }
        },
        required: ["summary", "actionItems", "professionalReport"]
      }
    }
  });
  return JSON.parse(response.text || '{}') as AnalysisResult;
};

export const generateQuickSummary = async (transcript: string): Promise<string> => {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  const response = await ai.models.generateContent({
    model: MODEL_TEXT,
    contents: `Real-time executive summary for transcript:\n${transcript}`,
  });
  return response.text || 'No summary available.';
};

export const extractTasksFromTranscript = async (transcript: string): Promise<MeetingTask[]> => {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  const response = await ai.models.generateContent({
    model: MODEL_TEXT,
    contents: `Extract tasks from transcript:\n${transcript}`,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            description: { type: Type.STRING },
            assignee: { type: Type.STRING },
            priority: { type: Type.STRING, enum: ["Low", "Medium", "High"] },
            dueDate: { type: Type.STRING }
          },
          required: ["description", "assignee", "priority", "dueDate"]
        }
      }
    }
  });
  const tasks = JSON.parse(response.text || '[]');
  return tasks.map((t: any) => ({ ...t, id: t.id || Math.random().toString(36).substring(7) }));
};
