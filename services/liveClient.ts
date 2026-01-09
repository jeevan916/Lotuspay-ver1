import { GoogleGenAI, LiveServerMessage, Modality, FunctionDeclaration, Type } from "@google/genai";
import { createPcmBlob, decodeAudioData, base64ToUint8Array } from "../utils/audioUtils";

interface LiveClientConfig {
  apiKey: string;
  onAudioData: (buffer: AudioBuffer) => void;
  onTranscript?: (text: string, isUser: boolean) => void;
  onToolCall?: (functionCalls: any[]) => Promise<any[]>;
  onClose?: () => void;
  onError?: (err: any) => void;
}

export class LiveClient {
  private ai: GoogleGenAI;
  private session: any = null;
  private inputContext: AudioContext | null = null;
  private outputContext: AudioContext;
  private stream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private config: LiveClientConfig;
  private isConnected: boolean = false;

  constructor(config: LiveClientConfig) {
    this.config = config;
    this.ai = new GoogleGenAI({ apiKey: config.apiKey });
    this.outputContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
  }

  public async connect() {
    if (this.isConnected) return;

    const updateFormTool: FunctionDeclaration = {
      name: 'updateForm',
      description: 'Update a field in the LotusPay onboarding form.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          section: { type: Type.STRING, enum: ['customer', 'loan', 'bank'], description: 'The section of the form.' },
          field: { type: Type.STRING, description: 'The field name (e.g., fullName, loanAmount, monthlyInterestRate, processingFee, ifsc, authMode, collectionDay).' },
          value: { type: Type.STRING, description: 'The value to set.' }
        },
        required: ['section', 'field', 'value']
      }
    };

    const nextStepTool: FunctionDeclaration = {
      name: 'nextStep',
      description: 'Move to the next step of the onboarding process.',
      parameters: { type: Type.OBJECT, properties: {} }
    };

    const helpTool: FunctionDeclaration = {
      name: 'getHelp',
      description: 'Explain what is needed for the current field or why it is required.',
      parameters: { type: Type.OBJECT, properties: { fieldName: { type: Type.STRING } } }
    };

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          throw new Error("Audio input is not supported in this browser.");
      }

      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.inputContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
      
      const sessionPromise = this.ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-09-2025',
        callbacks: {
          onopen: () => {
            console.log("Live API Connected");
            this.isConnected = true;
            this.startAudioInput(sessionPromise);
          },
          onmessage: async (msg: LiveServerMessage) => {
            this.handleMessage(msg, sessionPromise);
          },
          onclose: () => {
            console.log("Live API Closed");
            this.isConnected = false;
            this.config.onClose?.();
          },
          onerror: (err) => {
            console.error("Live API Error", err);
            this.config.onError?.(err);
          }
        },
        config: {
          responseModalities: [Modality.AUDIO],
          systemInstruction: "You are a LotusPay Assistant. Flow: 1) Register Customer (User says name, email). 2) Create Source (IFSC, Auth Mode). 3) Check Status (User asks to check if auth is done). 4) Create EMI Debits (User gives Loan Amount). Use `updateForm` to fill fields.",
          tools: [{ functionDeclarations: [updateFormTool, nextStepTool, helpTool] }],
          inputAudioTranscription: {}, 
        }
      });
      
      this.session = sessionPromise;
    } catch (err) {
      console.error("Connection failed", err);
      this.disconnect(); // Ensure cleanup on failure
      this.config.onError?.(err);
    }
  }

  private startAudioInput(sessionPromise: Promise<any>) {
    if (!this.inputContext || !this.stream) return;

    this.source = this.inputContext.createMediaStreamSource(this.stream);
    this.processor = this.inputContext.createScriptProcessor(4096, 1, 1);

    this.processor.onaudioprocess = (e) => {
      const inputData = e.inputBuffer.getChannelData(0);
      const pcmBlob = createPcmBlob(inputData);
      
      sessionPromise.then(session => {
        session.sendRealtimeInput({ media: pcmBlob });
      });
    };

    this.source.connect(this.processor);
    this.processor.connect(this.inputContext.destination);
  }

  private async handleMessage(message: LiveServerMessage, sessionPromise: Promise<any>) {
    // Handle Audio Output
    const audioData = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
    if (audioData) {
      const buffer = await decodeAudioData(base64ToUint8Array(audioData), this.outputContext);
      this.config.onAudioData(buffer);
    }

    // Handle Transcripts
    if (message.serverContent?.inputTranscription?.text) {
      this.config.onTranscript?.(message.serverContent.inputTranscription.text, true);
    }
    
    // Handle Tool Calls
    if (message.toolCall) {
        console.log("Tool Call Received:", message.toolCall);
        if (this.config.onToolCall) {
            const responses = await this.config.onToolCall(message.toolCall.functionCalls);
            
            sessionPromise.then(session => {
                session.sendToolResponse({
                    functionResponses: responses.map((r, i) => ({
                        id: message.toolCall!.functionCalls[i].id,
                        name: message.toolCall!.functionCalls[i].name,
                        response: { result: r } 
                    }))
                });
            });
        }
    }
  }

  public async disconnect() {
    if (this.session) {
        try {
            const s = await this.session;
        } catch(e) {}
    }
    
    this.stream?.getTracks().forEach(t => t.stop());
    this.processor?.disconnect();
    this.source?.disconnect();
    try {
        if (this.inputContext?.state !== 'closed') await this.inputContext?.close();
    } catch (e) {}
    
    this.isConnected = false;
  }
}