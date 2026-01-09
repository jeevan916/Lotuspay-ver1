import React, { useState } from 'react';
import { X, Key } from 'lucide-react';
import { useOnboarding } from '../contexts/OnboardingContext';
import { Button } from './ui/Button';
import { Input } from './ui/Input';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose }) => {
  const { state, setLotusConfig } = useOnboarding();
  const [key, setKey] = useState(state.config.apiKey);

  if (!isOpen) return null;

  const handleSave = () => {
    setLotusConfig({ apiKey: key });
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-md animate-scale-in">
        <div className="flex justify-between items-center p-4 border-b border-slate-100">
          <div className="flex items-center gap-2 text-slate-800 font-semibold">
            <Key className="w-5 h-5 text-indigo-600" /> API Settings
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6">
          <p className="text-sm text-slate-500 mb-4">
            Enter your LotusPay Secret Key (starts with <code>sk_</code>).
          </p>
          <Input 
            label="Secret Key" 
            type="password" 
            value={key} 
            onChange={(e) => setKey(e.target.value)} 
            placeholder="sk_live_..."
          />
        </div>
        <div className="p-4 bg-slate-50 flex justify-end gap-2 rounded-b-xl">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={handleSave}>Save Configuration</Button>
        </div>
      </div>
    </div>
  );
};
