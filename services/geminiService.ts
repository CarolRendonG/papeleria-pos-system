import { GoogleGenAI } from "@google/genai";

export const askInventoryAI = async (prompt: string, context: any) => {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
  if (!apiKey) {
    console.error("AI Error: Missing VITE_GEMINI_API_KEY");
    return "Configura tu clave de Gemini antes de usar el asistente.";
  }

  const ai = new GoogleGenAI({ apiKey });
  const model = ai.getGenerativeModel({ model: "gemini-2.0-flash" });

  const systemInstruction = `
Eres un asistente inteligente para una papelería en México llamada "Papelería Yair".
Tienes acceso a los datos actuales del inventario y ventas.
Responde de forma breve, directa y accionable para el dueño del negocio.
Contexto actual: ${JSON.stringify(context)}
`;

  try {
    const result = await model.generateContent({
      systemInstruction,
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.7 },
    });
    return result.response?.text() ?? "";
  } catch (error) {
    console.error("AI Error:", error);
    return "Lo siento, no pude procesar tu consulta en este momento. Revisa la conexión local.";
  }
};
