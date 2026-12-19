import { NextRequest, NextResponse } from "next/server";
import { AuthError, requireStaff } from "@/lib/rbac";

interface GeminiCandidatePart {
  text?: string;
}

interface GeminiResponsePayload {
  candidates?: Array<{
    content?: {
      parts?: GeminiCandidatePart[];
    };
  }>;
}

export async function POST(req: NextRequest) {
  try {
    await requireStaff(req.headers);

    const formData = await req.formData();
    const fileEntry = formData.get("file");
    if (!(fileEntry instanceof File)) {
      return NextResponse.json({ error: "No audio file uploaded" }, { status: 400 });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === "your_gemini_api_key_here") {
      return NextResponse.json(
        { error: "GEMINI_API_KEY is not configured in the server environment." },
        { status: 503 }
      );
    }

    const buffer = Buffer.from(await fileEntry.arrayBuffer());
    const base64Data = buffer.toString("base64");
    const mimeType = fileEntry.type || "audio/webm";

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: "Transcribe the audio exactly. If there is no speech, output nothing. Do not add any introductory or concluding comments.",
                },
                {
                  inlineData: {
                    mimeType,
                    data: base64Data,
                  },
                },
              ],
            },
          ],
        }),
      }
    );

    if (!response.ok) {
      const errorBody = await response.text().catch(() => "");
      console.error("Gemini Transcription Error:", response.status, errorBody);
      return NextResponse.json({ error: "Transcription failed" }, { status: 502 });
    }

    const data = (await response.json()) as GeminiResponsePayload;
    const candidateText = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";

    return NextResponse.json({ text: candidateText.trim() });
  } catch (err: unknown) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("POST /api/transcribe error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
