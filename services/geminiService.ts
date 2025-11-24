
import { GoogleGenAI, Type, Schema } from "@google/genai";
import { SpectacleData } from "../types";
import { SYSTEM_INSTRUCTION } from "../constants";

// Define the expected response schema for strict JSON generation
const spectacleSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    video_title: { type: Type.STRING },
    
    // Dim 1: Resource
    s1_1_money_raw: { type: Type.NUMBER },
    s1_1_score: { type: Type.NUMBER },
    s1_2_participants_raw: { type: Type.NUMBER },
    s1_2_score: { type: Type.NUMBER },
    s1_3_machinery_score: { type: Type.NUMBER },

    // Dim 2: Physical
    s2_1_venue_score: { type: Type.NUMBER },
    s2_2_set_score: { type: Type.NUMBER },
    s2_3_object_scale_score: { type: Type.NUMBER },

    // Dim 3: Risk
    s3_1_danger_score: { type: Type.NUMBER },
    s3_2_duration_raw_str: { type: Type.STRING },
    s3_2_score: { type: Type.NUMBER },
    s3_3_rarity_score: { type: Type.NUMBER },

    // Dim 4: Narrative
    s4_1_gamification_score: { type: Type.NUMBER },
    s4_2_drama_score: { type: Type.NUMBER },
    s4_3_impact_score: { type: Type.NUMBER },

    // Total
    total_ssi: { type: Type.NUMBER },
  },
  required: [
    "video_title",
    "s1_1_money_raw", "s1_1_score", "s1_2_participants_raw", "s1_2_score", "s1_3_machinery_score",
    "s2_1_venue_score", "s2_2_set_score", "s2_3_object_scale_score",
    "s3_1_danger_score", "s3_2_duration_raw_str", "s3_2_score", "s3_3_rarity_score",
    "s4_1_gamification_score", "s4_2_drama_score", "s4_3_impact_score",
    "total_ssi"
  ],
};

export const analyzeSpectacle = async (inputText: string): Promise<SpectacleData> => {
  if (!process.env.API_KEY) {
    throw new Error("API Key is missing");
  }

  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: `Input Data: ${inputText}`,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        responseMimeType: "application/json",
        responseSchema: spectacleSchema,
        temperature: 0.2,
      },
    });

    const text = response.text;
    if (!text) {
      const finishReason = response.candidates?.[0]?.finishReason;
      console.error("AI response empty. Finish reason:", finishReason);
      throw new Error(`No response from AI (Finish Reason: ${finishReason || 'Unknown'})`);
    }

    const data = JSON.parse(text) as SpectacleData;
    return data;
  } catch (error) {
    console.error("Error analyzing spectacle:", error);
    throw error;
  }
};
