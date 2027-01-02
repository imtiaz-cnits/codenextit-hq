import { NextRequest, NextResponse } from "next/server";
import { AuthError, requireModule } from "@/lib/rbac";

const MAX_AUDIO_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB

const ALLOWED_AUDIO_MIMES = new Set<string>([
  "audio/webm",
  "audio/mp4",
  "audio/mpeg",
  "audio/ogg",
  "audio/wav",
]);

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
    await requireModule("notes", req.headers);

    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      return NextResponse.json({ error: "Invalid multipart/form-data body" }, { status: 400 });
    }

    const fileEntry = formData.get("file");
    if (!(fileEntry instanceof File)) {
      return NextResponse.json({ error: "No audio file uploaded" }, { status: 400 });
    }

    if (fileEntry.size <= 0) {
      return NextResponse.json({ error: "Uploaded audio file is empty" }, { status: 400 });
    }

    if (fileEntry.size > MAX_AUDIO_SIZE_BYTES) {
      return NextResponse.json(
        { error: "Audio file exceeds maximum allowed size of 15 MB" },
        { status: 413 }
      );
    }

    const normalizedMime = (fileEntry.type || "").split(";")[0].trim().toLowerCase();
    if (!ALLOWED_AUDIO_MIMES.has(normalizedMime)) {
      return NextResponse.json(
        {
          error: `Unsupported audio format "${normalizedMime || "unknown"}". Allowed: webm, mp4, mpeg, ogg, wav.`,
        },
        { status: 400 }
      );
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === "your_gemini_api_key_here") {
      return NextResponse.json(
        { error: "GEMINI_API_KEY is not configured in the server environment." },
        { status: 503 }
      );
    }

    const buffer = Buffer.from(await fileEntry.arrayBuffer());
    if (buffer.byteLength > MAX_AUDIO_SIZE_BYTES) {
      return NextResponse.json(
        { error: "Audio file exceeds maximum allowed size of 15 MB" },
        { status: 413 }
      );
    }
    const base64Data = buffer.toString("base64");

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: "Transcribe the audio exactly. If there is no speech, output nothing. Do not add any introductory or concluding comments.",
                },
                {
                  inlineData: {
                    mimeType: normalizedMime,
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
