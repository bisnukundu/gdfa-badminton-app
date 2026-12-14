import { useEffect, useState } from 'react';
import { FlaskConical, RefreshCw, Trash2 } from 'lucide-react';
import { supabase } from '../data/supabase';

type TestDataStatus = { active: boolean; dues: number; expenses: number; schedules: number; tournaments: number; active_players?: number; lottery_ready?: boolean };
const emptyStatus: TestDataStatus = { active: false, dues: 0, expenses: 0, schedules: 0, tournaments: 0 };

export default function AdminTestDataPanel({ onDataChanged, notify }: { onDataChanged: () => Promise<void>; notify: (message: string) => void }) {
  const [status, setStatus] = useState(emptyStatus);
  const [busy, setBusy] = useState(false);
  const [available, setAvailable] = useState(Boolean(supabase));

  const loadStatus = async () => {
    if (!supabase) { setAvailable(false); return; }
    const { data, error } = await supabase.rpc('get_admin_test_data_status');
    if (error) { setAvailable(false); return; }
    setAvailable(true); setStatus({ ...emptyStatus, ...(data as Partial<TestDataStatus>) });
  };
  useEffect(() => { void loadStatus(); }, []);

  const seed = async () => {
    if (!supabase || busy) return;
    if (status.active && !window.confirm('আগের টেস্ট ডেটা মুছে নতুন টেস্ট ডেটা তৈরি হবে। এগোবেন?')) return;
    setBusy(true);
    const { data, error } = await supabase.rpc('seed_admin_test_data');
    if (error) { setBusy(false); notify(`টেস্ট ডেটা তৈরি হয়নি: ${error.message}. 006 migration চালানো হয়েছে কি না দেখুন।`); return; }
    setStatus({ ...emptyStatus, ...(data as Partial<TestDataStatus>) });
    await onDataChanged(); setBusy(false);
    const result = data as TestDataStatus;
    notify(result.lottery_ready ? 'টেস্ট ডেটা তৈরি হয়েছে। টুর্নামেন্ট পেজে লটারি অনুশীলন করতে পারবেন।' : 'টেস্ট ডেটা তৈরি হয়েছে। লটারি অনুশীলনের জন্য অন্তত দুইজন সক্রিয় সদস্য দরকার।');
  };

  const clear = async () => {
    if (!supabase || busy || !status.active) return;
    if (!window.confirm('শুধু 🧪 TEST হিসেবে চিহ্নিত টেস্ট রেকর্ডগুলো মুছে ফেলবেন? আসল তথ্য মুছবে না।')) return;
    setBusy(true);
    const { data, error } = await supabase.rpc('clear_admin_test_data');
    if (error) { setBusy(false); notify(`টেস্ট ডেটা পরিষ্কার হয়নি: ${error.message}`); return; }
    setStatus({ ...emptyStatus, ...(data as Partial<TestDataStatus>) });
    await onDataChanged(); setBusy(false); notify('সব টেস্ট ডেটা পরিষ্কার হয়েছে; আসল রেকর্ড অক্ষত আছে।');
  };

  return <section className="admin-test-data-panel" aria-label="Main Admin test data controls">
    <div className="admin-test-data-copy"><span className="test-data-icon"><FlaskConical size={17}/></span><div><span className="panel-eyebrow">নিরাপদ টেস্ট পরিবেশ</span><h4>ডেমো ডেটা তৈরি / পরিষ্কার</h4><p>{status.active ? `টেস্ট ডেটা চালু · ${status.expenses} খরচ, ${status.dues} চাঁদা, ${status.schedules} সময়সূচি, ${status.tournaments} টুর্নামেন্ট` : 'হিসাব, খরচ, সময়সূচি ও টুর্নামেন্টের নমুনা রেকর্ড তৈরি হবে।'}</p></div></div>
    <div className="admin-test-data-actions"><button className="test-seed-button" disabled={!available || busy} onClick={() => void seed()}><RefreshCw size={14}/>{busy?'কাজ চলছে…':status.active?'আবার তৈরি':'ডেমো ডেটা তৈরি'}</button><button className="test-clear-button" disabled={!available || busy || !status.active} onClick={() => void clear()}><Trash2 size={14}/>সব টেস্ট ডেটা মুছুন</button></div>
    {!available && <small className="test-data-footnote">ডাটাবেস সংযোগ বা `202612150006_admin_test_data.sql` migration পাওয়া যায়নি। মাইগ্রেশন চালিয়ে পেজ রিফ্রেশ করুন।</small>}
    {status.active && <small className="test-data-footnote">টেস্ট রেকর্ডগুলো অন্য সদস্যদের লাইভ হিসাব থেকে লুকানো থাকবে। আসল সদস্য অ্যাকাউন্ট তৈরি হয় না; লটারি যাচাই করতে অন্তত দুইজন সক্রিয় সদস্য লাগবে।</small>}
  </section>;
}
