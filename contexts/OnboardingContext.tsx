import React, { createContext, useContext, useState, ReactNode, useEffect } from 'react';
import { OnboardingState, FormSection, BankData, LotusPayConfig, LotusPayIds } from '../types';

// Helper for default 30 year date
const getFutureDate = (years: number) => {
  const d = new Date();
  d.setFullYear(d.getFullYear() + years);
  return d.toISOString().split('T')[0];
};

const defaultState: OnboardingState = {
  currentStep: 0,
  isComplete: false,
  lotusIds: {
    customerId: null,
    bankAccountId: null,
    sourceId: null,
    mandateId: null,
    sourceStatus: null
  },
  config: {
    apiKey: localStorage.getItem('lotus_api_key') || ''
  },
  customer: { 
    customerId: '', 
    fullName: '', 
    email: '', 
    phone: '', 
    pan: '',
    reference1: ''
  },
  loan: { 
    loanAmount: '', 
    processingFee: '0', 
    feeDate: new Date().toISOString().split('T')[0],
    monthlyInterestRate: '1.5', 
    tenureMonths: '12', 
    startDate: getFutureDate(0), // Today/Tomorrow 
    collectionDay: '5',
    purpose: 'Consumer Loan' 
  },
  bank: { 
    accountName: '', 
    accountNumber: '', 
    ifsc: '', 
    bankName: '', 
    accountType: 'savings',
    authMode: 'NetBanking',
    amountMaximum: '10000000', 
    mandateEndDate: getFutureDate(30)
  }
};

interface OnboardingContextType {
  state: OnboardingState;
  updateField: (section: FormSection, field: string, value: string) => void;
  setLotusConfig: (config: LotusPayConfig) => void;
  setLotusIds: (ids: Partial<LotusPayIds>) => void;
  nextStep: () => void;
  prevStep: () => void;
  setBankData: (data: Partial<BankData>) => void;
  complete: () => void;
  reset: () => void;
}

const OnboardingContext = createContext<OnboardingContextType | undefined>(undefined);

export const OnboardingProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [state, setState] = useState<OnboardingState>(defaultState);

  // Persist API Key
  useEffect(() => {
    if (state.config.apiKey) {
      localStorage.setItem('lotus_api_key', state.config.apiKey);
    }
  }, [state.config.apiKey]);

  const updateField = (section: FormSection, field: string, value: string) => {
    setState(prev => ({
      ...prev,
      [section]: {
        ...prev[section],
        [field]: value
      }
    }));
  };

  const setLotusConfig = (config: LotusPayConfig) => {
    setState(prev => ({ ...prev, config }));
  };

  const setLotusIds = (ids: Partial<LotusPayIds>) => {
    setState(prev => ({
      ...prev,
      lotusIds: { ...prev.lotusIds, ...ids }
    }));
  };

  const setBankData = (data: Partial<BankData>) => {
    setState(prev => ({
      ...prev,
      bank: { ...prev.bank, ...data }
    }));
  };

  const nextStep = () => {
    setState(prev => ({ ...prev, currentStep: Math.min(prev.currentStep + 1, 2) }));
  };

  const prevStep = () => {
    setState(prev => ({ ...prev, currentStep: Math.max(prev.currentStep - 1, 0) }));
  };

  const complete = () => {
    setState(prev => ({ ...prev, isComplete: true }));
  };

  const reset = () => {
    setState({
        ...defaultState,
        config: state.config // keep keys
    });
  };

  return (
    <OnboardingContext.Provider value={{ state, updateField, setLotusConfig, setLotusIds, nextStep, prevStep, setBankData, complete, reset }}>
      {children}
    </OnboardingContext.Provider>
  );
};

export const useOnboarding = () => {
  const context = useContext(OnboardingContext);
  if (!context) throw new Error("useOnboarding must be used within OnboardingProvider");
  return context;
};