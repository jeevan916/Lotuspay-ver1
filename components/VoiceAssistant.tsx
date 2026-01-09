import React, { useEffect, useState, useRef } from 'react';
import { Mic, MicOff, Volume2, Sparkles, X } from 'lucide-react';
import { LiveClient } from '../services/liveClient';
import { useOnboarding } from '../contexts/OnboardingContext';
import { FormSection } from '../types';

export const VoiceAssistant: React.FC = () => {
  const { updateField, nextStep } = useOnboarding();
  const [isActive, setIsActive] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [transcript, setTranscript] = useState<string>('');
  const liveClientRef = useRef<LiveClient | null>(null);
  
  // Audio playback queue
  const nextStartTimeRef = useRef<number>(0);
  const audioContextRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    // Initialize audio context for playback
    audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    
    return () => {
      liveClientRef.current?.disconnect();
      audioContextRef.current?.close();
    };
  }, []);

  const toggleSession = async () => {
    if (isActive) {
      await liveClientRef.current?.disconnect();
      setIsActive(false);
      setTranscript('');
    } else {
      if (!process.env.API_KEY) {
        alert("API Key not found!");
        return;
      }

      setIsActive(true);
      const client = new LiveClient({
        apiKey: process.env.API_KEY,
        onAudioData: (buffer) => {
          setIsSpeaking(true);
          playAudio(buffer);
        },
        onTranscript: (text, isUser) => {
           // Only showing user transcript for brevity in UI, but you could show both
           if(isUser) setTranscript(text);
        },
        onToolCall: async (calls) => {
          const results = [];
          for (const call of calls) {
            console.log("Processing Tool:", call.name, call.args);
            
            if (call.name === 'updateForm') {
              const { section, field, value } = call.args;
              updateField(section as FormSection, field, value);
              results.push("Field updated successfully.");
            } else if (call.name === 'nextStep') {
              nextStep();
              results.push("Moved to next step.");
            } else if (call.name === 'getHelp') {
              results.push("Provided help to user.");
            } else {
              results.push("Unknown tool");
            }
          }
          return results;
        },
        onClose: () => setIsActive(false),
        onError: (err) => {
            setIsActive(false);
            console.error("Voice Assistant Error:", err);
            
            let message = "An unexpected error occurred with the Voice Assistant.";
            if (err instanceof Error || (typeof err === 'object' && err !== null)) {
                 const msg = (err as any).message || (err as any).name || String(err);
                 if (msg.includes('NotAllowedError') || msg.includes('Permission denied')) {
                     message = "Microphone access was denied. Please allow microphone permissions in your browser settings to use the Voice Assistant.";
                 } else {
                     message = `Connection failed: ${msg}`;
                 }
            }
            alert(message);
        }
      });
      
      liveClientRef.current = client;
      await client.connect();
    }
  };

  const playAudio = (buffer: AudioBuffer) => {
    if (!audioContextRef.current) return;
    
    const ctx = audioContextRef.current;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    
    // Schedule
    const currentTime = ctx.currentTime;
    // If next start time is in the past, reset it to now
    if (nextStartTimeRef.current < currentTime) {
        nextStartTimeRef.current = currentTime;
    }
    
    source.start(nextStartTimeRef.current);
    nextStartTimeRef.current += buffer.duration;
    
    source.onended = () => {
        if (ctx.currentTime >= nextStartTimeRef.current) {
            setIsSpeaking(false);
        }
    };
  };

  return (
    <div className={`fixed bottom-6 right-6 z-50 transition-all duration-300 ${isActive ? 'translate-y-0' : 'translate-y-0'}`}>
      <div className={`bg-white rounded-2xl shadow-2xl overflow-hidden transition-all duration-300 ${isActive ? 'w-80' : 'w-14'}`}>
        
        {/* Header / Collapsed State */}
        <div className="flex items-center justify-between p-3 bg-gradient-to-r from-indigo-600 to-purple-600 text-white">
          <div className="flex items-center gap-2 cursor-pointer" onClick={!isActive ? toggleSession : undefined}>
            <Sparkles className="w-5 h-5" />
            {isActive && <span className="font-semibold text-sm">Lotus Assistant</span>}
          </div>
          {isActive && (
            <button onClick={toggleSession} className="p-1 hover:bg-white/20 rounded-full transition-colors">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Expanded Content */}
        {isActive && (
          <div className="p-4 bg-slate-50">
            {/* Visualizer / Status */}
            <div className="flex justify-center mb-6 mt-2">
              <div className={`relative w-16 h-16 rounded-full flex items-center justify-center transition-all duration-300 ${isSpeaking ? 'bg-indigo-100 scale-110' : 'bg-slate-200'}`}>
                {isSpeaking && (
                    <span className="absolute inset-0 rounded-full bg-indigo-400 animate-ping opacity-20"></span>
                )}
                <Volume2 className={`w-8 h-8 ${isSpeaking ? 'text-indigo-600' : 'text-slate-400'}`} />
              </div>
            </div>

            {/* Transcript Area */}
            <div className="min-h-[60px] mb-4 bg-white p-3 rounded-lg border border-slate-200 text-sm text-slate-600 italic">
               {transcript ? `"${transcript}"` : "Listening..."}
            </div>

            {/* Controls */}
            <div className="flex justify-center">
              <button 
                onClick={toggleSession}
                className="flex items-center gap-2 px-4 py-2 bg-red-100 text-red-700 rounded-full hover:bg-red-200 text-sm font-medium transition-colors"
              >
                <MicOff className="w-4 h-4" />
                End Session
              </button>
            </div>
          </div>
        )}

        {/* Floating Trigger (when collapsed) */}
        {!isActive && (
          <button 
            onClick={toggleSession} 
            className="absolute inset-0 flex items-center justify-center bg-transparent text-white"
          >
            {/* Invisible hitbox for the full collapsed width, but icon is visible via header */}
          </button>
        )}
      </div>
    </div>
  );
};