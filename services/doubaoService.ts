
import { SpectacleData } from "../types";
import { SYSTEM_INSTRUCTION } from "../constants";

export const analyzeSpectacleDoubao = async (inputText: string): Promise<SpectacleData> => {
  // Prioritize LocalStorage (User Input), fallback to Env Var
  const apiKey = localStorage.getItem('doubao_api_key') || process.env.DOUBAO_API_KEY; 
  const model = localStorage.getItem('doubao_model') || process.env.DOUBAO_MODEL || "doubao-seed-1-6-lite-251015"; 
  
  if (!apiKey) {
    console.warn("Doubao API Key is missing in localStorage or env");
    // We throw specific error so the Unified Service knows this specific service failed due to auth
    throw new Error("Doubao API Key is missing. Please set it in Settings.");
  }

  try {
    const response = await fetch("https://ark.cn-beijing.volces.com/api/v3/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: model,
        messages: [
          {
            role: "system",
            content: SYSTEM_INSTRUCTION + "\nIMPORTANT: You must return ONLY valid JSON matching the schema. Do not wrap in markdown code blocks."
          },
          {
            role: "user",
            content: `Input Data: ${inputText}`
          }
        ],
        temperature: 0.2,
        thinking: {
          type: "disabled"
        }
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Doubao API Error: ${response.status} - ${errText}`);
    }

    const json = await response.json();
    const content = json.choices?.[0]?.message?.content;

    if (!content) {
      throw new Error("Doubao API returned empty content");
    }

    // Sanitize content (remove markdown code blocks if present)
    const cleanedContent = content.replace(/^```json\s*/, "").replace(/\s*```$/, "");

    try {
      const data = JSON.parse(cleanedContent) as SpectacleData;
      return data;
    } catch (parseError) {
      console.error("Doubao JSON Parse Error. Content:", cleanedContent);
      throw new Error("Failed to parse Doubao response as JSON");
    }

  } catch (error) {
    console.error("Error analyzing with Doubao:", error);
    throw error;
  }
};
