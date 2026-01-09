import React, { useState } from 'react';
import { OnboardingProvider, useOnboarding } from './contexts/OnboardingContext';
import { CustomerStep, LoanStep, BankStep } from './components/FormSteps';
import { VoiceAssistant } from './components/VoiceAssistant';
import { SettingsModal } from './components/SettingsModal';
import { AchDebitsDashboard } from './components/AchDebitsDashboard';
import { ManageCustomers } from './components/ManageCustomers';
import { Button } from './components/ui/Button';
import { CheckCircle2, ChevronLeft, ChevronRight, ShieldCheck, FileText, Send, Settings, RefreshCcw, LayoutDashboard, UserPlus, Users } from 'lucide-react';

const ProgressBar = () => {
  const { state } = useOnboarding();
  const steps = ["Register Customer", "Authorize Mandate", "Create Schedule"];
  
  return (
    <div className="w-full mb-8">
      <div className="flex justify-between mb-2">
        {steps.map((step, i) => (
          <span 
            key={i} 
            className={`text-sm font-semibold transition-colors duration-300 ${
              i <= state.currentStep ? 'text-indigo-600' : 'text-slate-300'
            }`}
          >
            {step}
          </span>
        ))}
      </div>
      <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
        <div 
          className="h-full bg-indigo-600 transition-all duration-500 ease-out"
          style={{ width: `${((state.currentStep + 1) / steps.length) * 100}%` }}
        />
      </div>
    </div>
  );
};

const SuccessScreen = () => {
    const { state, reset } = useOnboarding();
    
    const whatsappMessage = `Hello ${state.customer.fullName}, your EMI schedule is active. Mandate ID: ${state.lotusIds.mandateId}.`;
    const whatsappUrl = `https://wa.me/${state.customer.phone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(whatsappMessage)}`;

    return (
        <div className="flex flex-col items-center justify-center py-8 animate-fade-in text-center">
            <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mb-6">
            <CheckCircle2 className="w-10 h-10 text-green-600" />
            </div>
            <h2 className="text-2xl font-bold text-slate-900 mb-2">All Done!</h2>
            <p className="text-slate-600 max-w-md mx-auto mb-8">
                Debits have been successfully scheduled on Mandate <span className="font-mono font-bold text-slate-800">{state.lotusIds.mandateId}</span>.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full max-w-lg mb-8">
                <a href={whatsappUrl} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-2 p-3 bg-green-500 text-white rounded-lg hover:bg-green-600 transition-colors">
                    <Send size={18} /> Notify Customer
                </a>
                <button className="flex items-center justify-center gap-2 p-3 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors" onClick={() => alert("PDF Download Simulation: emi_schedule.pdf saved.")}>
                    <FileText size={18} /> Download Schedule
                </button>
            </div>
            
            <Button variant="ghost" onClick={reset}>
                <RefreshCcw className="w-4 h-4 mr-2" /> Start New Onboarding
            </Button>
        </div>
    );
};

const OnboardingFlow = () => {
  const { state, nextStep, prevStep } = useOnboarding();

  const renderStep = () => {
    switch (state.currentStep) {
      case 0: return <CustomerStep />;
      case 1: return <BankStep />;
      case 2: return <LoanStep />;
      default: return <CustomerStep />;
    }
  };

  if (state.isComplete) return <SuccessScreen />;

  return (
    <div className="bg-white rounded-2xl shadow-xl p-6 md:p-8 min-h-[600px] flex flex-col">
      <ProgressBar />
      
      <div className="flex-1">
        {renderStep()}
      </div>

      <div className="flex justify-between mt-8 pt-6 border-t border-slate-100">
        <Button 
          variant="ghost" 
          onClick={prevStep} 
          disabled={state.currentStep === 0}
          className={state.currentStep === 0 ? 'invisible' : ''}
        >
          <ChevronLeft className="w-4 h-4" /> Back
        </Button>

        {/* Buttons are now mostly handled inside steps to enforce API success, but we keep Nav for fallback if ID exists */}
        {state.currentStep < 2 && (
            <Button onClick={nextStep} disabled={state.currentStep === 0 && !state.lotusIds.customerId || state.currentStep === 1 && !state.lotusIds.mandateId} variant="ghost">
                Skip / Next <ChevronRight className="w-4 h-4" />
            </Button>
        )}
      </div>
    </div>
  );
};

const Header = ({ currentView, setView }: { currentView: string, setView: (v: string) => void }) => {
  const [showSettings, setShowSettings] = useState(false);
  const { state } = useOnboarding();
  const hasKey = !!state.config.apiKey;

  return (
    <header className="pb-8 pt-6">
      <div className="flex justify-between items-center mb-6">
         <div className="flex bg-white/50 backdrop-blur p-1 rounded-lg border border-slate-200 shadow-sm overflow-x-auto">
             <button 
                onClick={() => setView('onboarding')}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-sm font-medium transition-all whitespace-nowrap ${currentView === 'onboarding' ? 'bg-indigo-600 text-white shadow' : 'text-slate-600 hover:bg-slate-100'}`}
             >
                 <UserPlus size={16} /> Onboard
             </button>
             <button 
                onClick={() => setView('customers')}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-sm font-medium transition-all whitespace-nowrap ${currentView === 'customers' ? 'bg-indigo-600 text-white shadow' : 'text-slate-600 hover:bg-slate-100'}`}
             >
                 <Users size={16} /> Customers
             </button>
             <button 
                onClick={() => setView('dashboard')}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-sm font-medium transition-all whitespace-nowrap ${currentView === 'dashboard' ? 'bg-indigo-600 text-white shadow' : 'text-slate-600 hover:bg-slate-100'}`}
             >
                 <LayoutDashboard size={16} /> Collection
             </button>
         </div>
         <button onClick={() => setShowSettings(true)} className={`p-2 rounded-full transition-colors ${hasKey ? 'bg-white text-slate-400 hover:text-indigo-600 shadow-sm' : 'bg-red-100 text-red-600 animate-pulse'}`}>
             <Settings className="w-5 h-5" />
         </button>
      </div>
      
      <div className="text-center">
        <div className="flex items-center justify-center gap-2 mb-4">
            <div className="w-10 h-10 bg-indigo-600 rounded-lg flex items-center justify-center text-white font-bold text-xl shadow-lg shadow-indigo-200">
                L
            </div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">LotusPay</h1>
        </div>
        <h2 className="text-3xl md:text-4xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-indigo-600 to-purple-600 mb-2">
            EMI Onboarding
        </h2>
      </div>

      <SettingsModal isOpen={showSettings} onClose={() => setShowSettings(false)} />
    </header>
  );
};

const MainApp = () => {
    const [view, setView] = useState('onboarding');

    const renderContent = () => {
        switch(view) {
            case 'onboarding': return <OnboardingFlow />;
            case 'customers': return <ManageCustomers />;
            case 'dashboard': return <AchDebitsDashboard />;
            default: return <OnboardingFlow />;
        }
    };

    return (
      <div className="min-h-screen bg-[#f8fafc] bg-[url('https://grainy-gradients.vercel.app/noise.svg')]">
        <div className="max-w-4xl mx-auto px-4 pb-20">
          <Header currentView={view} setView={setView} />
          {renderContent()}
          <p className="text-center text-slate-400 text-sm mt-8">
            Powered by Gemini 2.5 Live API & Search Grounding
          </p>
        </div>
        {view === 'onboarding' && <VoiceAssistant />}
      </div>
    );
};

const App: React.FC = () => {
  return (
    <OnboardingProvider>
        <MainApp />
    </OnboardingProvider>
  );
};

export default App;