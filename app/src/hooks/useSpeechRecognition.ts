import { useState, useRef, useEffect, useCallback } from 'react';

export interface UseSpeechRecognitionReturn {
  isListening: boolean;
  transcript: string;
  interimTranscript: string;
  speechStatus: 'idle' | 'listening' | 'transcribing' | 'ready' | 'error';
  error: string | null;
  startListening: () => void;
  stopListening: () => void;
  cancelListening: () => void;
  resetTranscript: () => void;
  isSupported: boolean;
}

export function useSpeechRecognition(options?: { lang?: string }): UseSpeechRecognitionReturn {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [speechStatus, setSpeechStatus] = useState<'idle' | 'listening' | 'transcribing' | 'ready' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<any>(null);
  const isSupported = typeof window !== 'undefined' && !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch (e) {}
      }
    };
  }, []);

  const startListening = useCallback(() => {
    if (!isSupported) {
      setError('Speech recognition is not supported in this browser. Please use typed input.');
      setSpeechStatus('error');
      return;
    }

    try {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = options?.lang || 'en-IN';

      recognition.onstart = () => {
        setIsListening(true);
        setSpeechStatus('listening');
        setError(null);
        setInterimTranscript('');
      };

      recognition.onresult = (event: any) => {
        let interim = '';
        let final = '';
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            final += event.results[i][0].transcript;
          } else {
            interim += event.results[i][0].transcript;
          }
        }

        if (final) {
          setTranscript(prev => (prev ? prev + ' ' + final : final));
          setInterimTranscript('');
          setSpeechStatus('ready');
          setIsListening(false);
        } else if (interim) {
          setInterimTranscript(interim);
          setSpeechStatus('transcribing');
        }
      };

      recognition.onerror = (event: any) => {
        const errType = event.error;
        if (errType === 'not-allowed' || errType === 'security') {
          setError('Microphone access blocked: Browser security / iframe sandbox restricts microphone access. Please use typed input below, or open the application in a top-level HTTPS tab.');
        } else {
          setError(`Speech recognition error (${errType}). Please use typed input.`);
        }
        setSpeechStatus('error');
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (err: any) {
      setError('Could not start microphone. Please use typed input.');
      setSpeechStatus('error');
      setIsListening(false);
    }
  }, [isSupported, options?.lang]);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (e) {}
    }
    setIsListening(false);
    setSpeechStatus('ready');
  }, []);

  const cancelListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch (e) {}
    }
    setIsListening(false);
    setSpeechStatus('idle');
    setInterimTranscript('');
  }, []);

  const resetTranscript = useCallback(() => {
    setTranscript('');
    setInterimTranscript('');
  }, []);

  return {
    isListening,
    transcript,
    interimTranscript,
    speechStatus,
    error,
    startListening,
    stopListening,
    cancelListening,
    resetTranscript,
    isSupported
  };
}
