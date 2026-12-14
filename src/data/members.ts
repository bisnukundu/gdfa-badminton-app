export type Member = { id: string; name: string; phone: string; joined: string; status: 'active' | 'pending' | 'inactive'; months: number; role: 'member' | 'admin' | 'main_admin'; paid?: boolean; paymentMethod?: string; paymentReference?: string };

export const seedMembers: Member[] = [
  { id: 'm1', name: 'বিসনু কুণ্ডু', phone: '০১৭১২-৩৪৫৬৭৮', joined: 'জানুয়ারি ২০২৪', status: 'active', months: 24, role: 'main_admin', paid: true },
  { id: 'm2', name: 'রাকিব হাসান', phone: '০১৮১৮-৯৮৭৬৫৪', joined: 'মার্চ ২০২৪', status: 'active', months: 21, role: 'admin', paid: true },
  { id: 'm3', name: 'তানভীর আহমেদ', phone: '০১৯১১-২২৩৩৪৪', joined: 'জুন ২০২৪', status: 'active', months: 18, role: 'member', paid: true },
  { id: 'm4', name: 'ইমরান হোসেন', phone: '০১৬৭৮-১২৩৪৫৬', joined: 'আগস্ট ২০২৪', status: 'active', months: 16, role: 'member', paid: true },
  { id: 'm5', name: 'সাদমান কবির', phone: '০১৭৯০-৭৬৫৪৩২', joined: 'নভেম্বর ২০২৪', status: 'active', months: 13, role: 'member', paid: false },
  { id: 'm6', name: 'মেহেদী হাসান', phone: '০১৮৩৩-৪৪৫৫৬৬', joined: 'ফেব্রুয়ারি ২০২৫', status: 'active', months: 10, role: 'member', paid: true },
  { id: 'm7', name: 'নাঈম ইসলাম', phone: '০১৯২২-৩৩৪৪৫৫', joined: 'মে ২০২৫', status: 'active', months: 8, role: 'member', paid: false },
  { id: 'm8', name: 'আরিফুল ইসলাম', phone: '০১৭৫৫-৬৬৭৭৮৮', joined: 'জুলাই ২০২৫', status: 'active', months: 6, role: 'member', paid: true },
  { id: 'm9', name: 'শাকিল আহমেদ', phone: '০১৮৪৪-৫৫৬৬৭৭', joined: 'সেপ্টেম্বর ২০২৫', status: 'pending', months: 0, role: 'member', paid: false },
  { id: 'm10', name: 'ফারহান কবির', phone: '০১৯৩৩-৪৪৫৫৬৬', joined: 'ডিসেম্বর ২০২৫', status: 'pending', months: 0, role: 'member', paid: false },
];

const KEY = 'gdfa-badminton-members-v1';
export function readMembers(): Member[] {
  try { const saved = localStorage.getItem(KEY); return saved ? JSON.parse(saved) as Member[] : seedMembers; }
  catch { return seedMembers; }
}
export function writeMembers(members: Member[]) { localStorage.setItem(KEY, JSON.stringify(members)); }
