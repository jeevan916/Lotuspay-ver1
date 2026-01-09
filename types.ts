
export interface CustomerData {
  customerId: string; // Internal or LotusPay ID
  fullName: string;
  email: string;
  phone: string;
  pan: string;
  reference1: string; // External Ref
}

export interface LoanData {
  loanAmount: string;
  processingFee: string;
  feeDate: string;
  monthlyInterestRate: string; // In Percent
  tenureMonths: string;
  startDate: string;
  collectionDay: string; // Day of month (1-31)
  purpose: string;
}

export type MandateAuthMode = 'NetBanking' | 'DebitCard' | 'Aadhar' | 'UPI';

export interface BankData {
  accountName: string;
  accountNumber: string;
  ifsc: string; // debtor_agent_mmbid
  bankName: string;
  accountType: string; // 'savings' or 'current'
  authMode: MandateAuthMode;
  amountMaximum: string;
  mandateEndDate: string;
}

export interface Mandate {
  id: string;
  status: string;
  start_date: string;
  end_date: string;
  mandate_limit: number;
  bank_name: string;
  account_number_last_4: string;
  debtor_account_number?: string;
  debtor_agent_name?: string;
  date_first_collection?: string;
  date_final_collection?: string;
  frequency?: string;
}

export interface AchDebit {
  id: string;
  created_at: string;
  date?: string; // charge date
  date_charge?: string;
  status: string;
  amount: number;
  umrn?: string;
  debtor_account_name?: string;
  reference_creditor?: string;
  mandate_reference1?: string;
  origin?: string;
  utr?: string;
  mandate_id?: string;
  mandate?: string;
  loan_id?: string; // Local linking
}

export interface Subscription {
  id: string;
  status: string;
  plan_id?: string;
}

export interface LotusPayIds {
  customerId: string | null;
  bankAccountId: string | null;
  sourceId: string | null;
  mandateId: string | null;
  sourceStatus: string | null;
}

export interface LotusPayConfig {
  apiKey: string; // Secret Key (sk_...)
}

export interface OnboardingState {
  currentStep: number;
  customer: CustomerData;
  loan: LoanData;
  bank: BankData;
  lotusIds: LotusPayIds;
  config: LotusPayConfig;
  isComplete: boolean;
}

export interface LoanApplication {
  id?: number;
  loanId: string; // Unique Loan Reference (LN-...)
  customerId: string;
  customerName: string;
  mandateId: string | null;
  loanAmount: string;
  tenure: string;
  interestRate: string;
  status: 'active' | 'closed';
  createdAt: string;
  debitIds: string[]; // List of ACH Debit IDs linked to this loan
  data?: OnboardingState; // Full snapshot
}

export type FormSection = 'customer' | 'loan' | 'bank';

export interface SearchResult {
  title: string;
  uri: string;
  snippet?: string;
}

export interface SearchResponse {
  data: Partial<BankData>;
  sources: SearchResult[];
}

// For UI generation
export interface ScheduleItem {
  type: string;
  date: string;
  amount: string;
  status: 'pending' | 'created' | 'failed';
  apiResponse?: any;
}
