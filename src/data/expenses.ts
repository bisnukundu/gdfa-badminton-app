export type ExpenseState = 'pending' | 'approved' | 'rejected';

export type ExpenseRequest = {
  id: string;
  item: string;
  amount: number;
  category: string;
  details: string;
  date: string;
  submittedBy: string;
  status: ExpenseState;
  decidedBy?: string;
  decidedAt?: string;
  receipt?: string;
  receiptPath?: string;
  isTestData?: boolean;
};

const STORAGE_KEY = 'gdfa-badminton-expense-requests-v1';
const initialRequests: ExpenseRequest[] = [];

export function readExpenseRequests(): ExpenseRequest[] {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (!stored) return initialRequests;
    const parsed: unknown = JSON.parse(stored);
    return Array.isArray(parsed) ? (parsed as ExpenseRequest[]).filter(item => !item.id.startsWith('seed-')) : initialRequests;
  } catch {
    return initialRequests;
  }
}

export function writeExpenseRequests(items: ExpenseRequest[]) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}
