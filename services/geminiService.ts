import { GoogleGenAI } from "@google/genai";

export const askInventoryAI = async (prompt: string, context: any) => {
  // Fix: Initializing with a named parameter as required by the latest SDK.
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  const systemInstruction = `
    Eres un asistente inteligente para una papelería en México llamada "PapelControl".
    Tienes acceso a los datos actuales del inventario y ventas.
    Tus respuestas deben ser cortas, directas y enfocadas en ayudar al dueño del negocio a tomar decisiones.
    Contexto actual: ${JSON.stringify(context)}
  `;

  try {
    const response = await ai.models.generateContent({
      // Fix: Using the recommended model for basic text tasks.
      model: 'gemini-3-flash-preview',
      contents: prompt,
      config: {
        systemInstruction,
        temperature: 0.7,
      },
    });
    // Fix: text is a property, ensuring we access it correctly without calling it as a method.
    return response.text;
  } catch (error) {
    console.error("AI Error:", error);
    return "Lo siento, no pude procesar tu consulta en este momento. Revisa la conexión local.";
  }
};