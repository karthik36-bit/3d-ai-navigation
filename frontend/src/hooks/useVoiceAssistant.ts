import { useCallback, useRef } from "react";
import { speakText } from "@/hooks/useNavigation";
import { useNavStore } from "@/stores/useNavStore";

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
}

export function useVoiceAssistant(onTranscript: (text: string) => void) {
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const isListening = useNavStore((s) => s.isListening);
  const language = useNavStore((s) => s.language);
  const voiceMuted = useNavStore((s) => s.voiceMuted);
  const setIsListening = useNavStore((s) => s.setIsListening);

  const speechSupported =
    typeof window !== "undefined" &&
    ("SpeechRecognition" in window || "webkitSpeechRecognition" in window);

  const startListening = useCallback(() => {
    if (!speechSupported) return;
    const SpeechRec =
      (window as unknown as Record<string, new () => SpeechRecognitionInstance>).SpeechRecognition ||
      (window as unknown as Record<string, new () => SpeechRecognitionInstance>).webkitSpeechRecognition;

    const recognition = new SpeechRec();
    recognition.lang = language === "ta" ? "ta-IN" : "en-US";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) {
        onTranscript(transcript);
      }
    };
    recognition.onerror = () => {
      setIsListening(false);
    };
    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  }, [language, onTranscript, setIsListening, speechSupported]);

  const stopListening = useCallback(() => {
    recognitionRef.current?.stop();
    setIsListening(false);
  }, [setIsListening]);

  const speakResponse = useCallback(
    (text: string, langOverride?: "en" | "ta") => {
      speakText(text, langOverride ?? language, voiceMuted);
    },
    [language, voiceMuted]
  );

  return {
    speechSupported,
    isListening,
    startListening,
    stopListening,
    speakResponse,
  };
}
