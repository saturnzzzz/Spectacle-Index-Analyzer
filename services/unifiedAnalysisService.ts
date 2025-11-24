import { SpectacleData } from "../types";
import { analyzeSpectacle as analyzeGemini } from "./geminiService";
import { analyzeSpectacleDoubao } from "./doubaoService";

const averageSpectacleData = (d1: SpectacleData, d2: SpectacleData): SpectacleData => {
  const result = { ...d1 };
  
  // Iterate over keys to find numeric scores to average
  (Object.keys(d1) as (keyof SpectacleData)[]).forEach((key) => {
    const v1 = d1[key];
    const v2 = d2[key];
    
    // Check if both values are numbers (this covers scores and raw numeric values)
    if (typeof v1 === 'number' && typeof v2 === 'number') {
      // Average the values
      // @ts-ignore
      result[key] = (v1 + v2) / 2;
    }
  });

  return result;
};

export const analyzeSpectacleUnified = async (inputText: string): Promise<SpectacleData> => {
  console.log("Starting Unified Analysis (Gemini + Doubao)...");

  // Run both analysis requests in parallel
  const results = await Promise.allSettled([
    analyzeGemini(inputText),
    analyzeSpectacleDoubao(inputText)
  ]);

  const geminiResult = results[0];
  const doubaoResult = results[1];

  // Log status
  if (geminiResult.status === 'rejected') {
    console.warn("Gemini Analysis Failed:", geminiResult.reason);
  }
  if (doubaoResult.status === 'rejected') {
    console.warn("Doubao Analysis Failed:", doubaoResult.reason);
  }

  // Logic: 
  // 1. Both Succeed -> Average & Attach Sources
  // 2. Only Gemini Succeeds -> Use Gemini
  // 3. Only Doubao Succeeds -> Use Doubao
  // 4. Both Fail -> Throw Error

  if (geminiResult.status === 'fulfilled' && doubaoResult.status === 'fulfilled') {
    console.log("Both APIs succeeded. Averaging results.");
    const averaged = averageSpectacleData(geminiResult.value, doubaoResult.value);
    
    // Attach sources for UI comparison
    return averaged;
  } else if (geminiResult.status === 'fulfilled') {
    return geminiResult.value;
  } else if (doubaoResult.status === 'fulfilled') {
    return doubaoResult.value;
  } else {
    throw new Error(`Both services failed. Gemini: ${geminiResult.status === 'rejected' ? geminiResult.reason : 'N/A'}, Doubao: ${doubaoResult.status === 'rejected' ? doubaoResult.reason : 'N/A'}`);
  }
};