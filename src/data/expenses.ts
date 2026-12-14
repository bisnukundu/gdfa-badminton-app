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
};

const STORAGE_KEY = 'gdfa-badminton-expense-requests-v1';
const initialRequests: ExpenseRequest[] = [
  { id: 'seed-1', item: 'ফেদার শাটলকক · ১২টি', amount: 1800, category: 'খেলার সরঞ্জাম', details: 'কোর্টের জন্য নতুন শাটলকক', date: '2026-12-14', submittedBy: 'রাকিব হাসান', status: 'approved', decidedBy: 'বিসনু কুণ্ডু', decidedAt: '2026-12-14T10:42:00' },
  { id: 'seed-2', item: 'ব্যাটের স্ট্রিং মেরামত', amount: 350, category: 'মেরামত', details: 'দুটি ব্যাটের স্ট্রিং বদলানো', date: '2026-12-13', submittedBy: 'সাদমান কবির', status: 'pending' },
  { id: 'seed-3', item: 'কোর্ট লাইন টেপ', amount: 420, category: 'খেলার সরঞ্জাম', details: 'কোর্টের সীমানা নতুন করে চিহ্নিত', date: '2026-12-12', submittedBy: 'তানভীর আহমেদ', status: 'pending' },
  { id: 'seed-4', item: 'পানির বোতল', amount: 240, category: 'অন্যান্য', details: 'খেলার সময় ব্যবহারের জন্য', date: '2026-12-10', submittedBy: 'ইমরান হোসেন', status: 'rejected', decidedBy: 'বিসনু কুণ্ডু', decidedAt: '2026-12-11T09:00:00' },
];

export function readExpenseRequests(): ExpenseRequest[] {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (!stored) return initialRequests;
    const parsed: unknown = JSON.parse(stored);
    return Array.isArray(parsed) ? parsed as ExpenseRequest[] : initialRequests;
  } catch {
    return initialRequests;
  }
}

export function writeExpenseRequests(items: ExpenseRequest[]) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}
