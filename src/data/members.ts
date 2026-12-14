export type Member = { id: string; name: string; phone: string; joined: string; status: 'active' | 'pending' | 'inactive'; months: number; role: 'member' | 'admin' | 'main_admin'; paid?: boolean; paymentMethod?: string; paymentReference?: string; isTestData?: boolean };

export const seedMembers: Member[] = [];

const KEY = 'gdfa-badminton-members-v1';
export function readMembers(): Member[] {
    try { const saved = localStorage.getItem(KEY); return saved ? (JSON.parse(saved) as Member[]).filter(member => !/^m(?:[1-9]|10)$/.test(member.id)) : seedMembers; }
  catch { return seedMembers; }
}
export function writeMembers(members: Member[]) { localStorage.setItem(KEY, JSON.stringify(members)); }
