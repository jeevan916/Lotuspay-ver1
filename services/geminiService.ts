import { GoogleGenAI } from "@google/genai";
import { BankData, SearchResponse } from "../types";

const API_KEY = process.env.API_KEY || '';

export const searchBankInfo = async (query: string): Promise<SearchResponse> => {
  if (!API_KEY) throw new Error("API Key missing");

  const ai = new GoogleGenAI({ apiKey: API_KEY });

  // Use flash for fast lookup
  const model = "gemini-2.5-flash";

  try {
    const response = await ai.models.generateContent({
      model,
      contents: `Find the official Bank Branch IFSC code and address for "${query}". 
      Return the IFSC code, Bank Name, and Branch location.
      Output the answer strictly as a valid JSON object with the following keys: "bankName", "ifsc", "branch".
      Do not use markdown formatting or code blocks.
      Example: {"bankName": "HDFC Bank", "ifsc": "HDFC0000123", "branch": "Indiranagar"}`,
      config: {
        tools: [{ googleSearch: {} }],
        // responseMimeType and responseSchema are intentionally omitted as they are incompatible with search tools
      }
    });

    let text = response.text;
    if (!text) return { data: {}, sources: [] };

    // Clean up markdown if present (e.g. ```json ... ```)
    text = text.replace(/```json/g, '').replace(/```/g, '').trim();

    let data: Partial<BankData> = {};
    try {
        // Robust parsing: find the first { and last }
        const start = text.indexOf('{');
        const end = text.lastIndexOf('}');
        if (start !== -1 && end !== -1) {
            const jsonStr = text.substring(start, end + 1);
            data = JSON.parse(jsonStr) as Partial<BankData>;
        }
    } catch (e) {
        console.warn("Failed to parse JSON from search result", text);
    }

    // Extract sources if available
    const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    const sources = chunks
      .map((c: any) => c.web ? { title: c.web.title, uri: c.web.uri } : null)
      .filter((s: any) => s !== null);

    return { data, sources };

  } catch (error) {
    console.error("Search Grounding Error:", error);
    return { data: {}, sources: [] };
  }
};