"use client";

import { useCallback, useRef, useState } from "react";

interface UploadedAudioResult {
  id: string;
  url: string;
}

interface UseAudioRecorderReturn {
  isRecording: boolean;
  audioBlob: Blob | null;
  startRecording: () => Promise<void>;
  stopRecording: () => void;
  uploadAudio: (noteId: string, blobOverride?: Blob) => Promise<UploadedAudioResult | null>;
  setAudioBlob: (blob: Blob | null) => void;
}

export function useAudioRecorder(): UseAudioRecorderReturn {
  const [isRecording, setIsRecording] = useState(false);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const startRecording = useCallback(async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mediaRecorder = new MediaRecorder(stream, { mimeType: "audio/webm" });

    mediaRecorderRef.current = mediaRecorder;
    chunksRef.current = [];

    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };

    mediaRecorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: "audio/webm" });
      setAudioBlob(blob);
      stream.getTracks().forEach((track) => track.stop());
    };

    mediaRecorder.start();
    setIsRecording(true);
  }, []);

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  }, [isRecording]);

  const uploadAudio = useCallback(
    async (noteId: string, blobOverride?: Blob): Promise<UploadedAudioResult | null> => {
      const blobToUpload = blobOverride ?? audioBlob;
      if (!blobToUpload) return null;

      try {
        const fd = new FormData();
        fd.append("file", blobToUpload, `voice-note-${Date.now()}.webm`);
        fd.append("scope", "NOTE_ASSET");
        fd.append("entityId", noteId);

        const res = await fetch("/api/files/upload", {
          method: "POST",
          body: fd,
        });

        const data = (await res.json().catch(() => ({}))) as {
          id?: string;
          url?: string;
        };

        if (!res.ok || !data.id || !data.url) {
          return null;
        }
        return { id: data.id, url: data.url };
      } catch (err: unknown) {
        console.error("Voice note upload failed:", err);
        return null;
      }
    },
    [audioBlob]
  );

  return {
    isRecording,
    audioBlob,
    startRecording,
    stopRecording,
    uploadAudio,
    setAudioBlob,
  };
}
