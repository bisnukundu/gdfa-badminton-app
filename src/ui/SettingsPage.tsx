import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { motion } from 'motion/react';
import { BellRing, CreditCard, LockKeyhole, Save, ShieldCheck } from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../data/supabase';

type Settings = { monthly_fee: number; due_day: number; bkash_number: string; nagad_number: string; rocket_number: string; reminder_enabled: boolean };
const defaults: Settings = { monthly_fee: 500, due_day: 5, bkash_number: '', nagad_number: '', rocket_number: '', reminder_enabled: true };
const KEY = 'gdfa-badminton-club-settings-v1';

export default function SettingsPage({ isMainAdmin, userId, notify }: { isMainAdmin: boolean; userId: string; notify: (message: string) => void }) {
  const [settings, setSettings] = useState<Settings>(defaults);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let live = true;
    const load = async () => {
      if (supabase) {
        const { data, error } = await supabase.from('club_settings').select('monthly_fee,due_day,bkash_number,nagad_number,rocket_number,reminder_enabled').eq('id', true).single();
        if (live) { if (error) notify(`সেটিংস লোড হয়নি: ${error.message}`); else if (data) setSettings(data as Settings); setLoading(false); }
      } else {
        try { const saved = localStorage.getItem(KEY); if (saved && live) setSettings({ ...defaults, ...JSON.parse(saved) as Partial<Settings> }); } catch { /* use defaults */ }
        if (live) setLoading(false);
      }
    };
    void load(); return () => { live = false; };
  }, []);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!isMainAdmin) return;
    setSaving(true);
    if (supabase) {
      const { error } = await supabase.from('club_settings').update({ ...settings, updated_by: userId, updated_at: new Date().toISOString() }).eq('id', true);
      setSaving(false); if (error) { notify(`সেটিংস সংরক্ষণ হয়নি: ${error.message}`); return; }
    } else {
      localStorage.setItem(KEY, JSON.stringify(settings)); setSaving(false);
    }
    notify('ক্লাবের সেটিংস সংরক্ষণ হয়েছে');
  };
  const change = <K extends keyof Settings>(key: K, value: Settings[K]) => setSettings(current => ({ ...current, [key]: value }));

  return <div className="management-page settings-page"><section className="management-intro"><div><div className="eyebrow"><span className="eyebrow-line"/> CLUB CONTROL</div><h1>ক্লাব সেটিংস</h1><p>মাসিক চাঁদা, পেমেন্ট তথ্য ও সদস্যদের রিমাইন্ডার পরিচালনা করুন।</p></div><span className="settings-access"><LockKeyhole size={13}/>{isMainAdmin?'মেইন অ্যাডমিন':'শুধু দেখার অনুমতি'}</span></section>
    <form onSubmit={save} className="settings-layout"><div className="settings-main-column"><motion.section className="panel settings-card" initial={{opacity:0,y:7}} animate={{opacity:1,y:0}}><div className="settings-card-head"><span className="settings-card-icon"><CreditCard size={18}/></span><div><h3>মাসিক সদস্যপদ</h3><p>প্রতি মাসে সদস্যদের জন্য নির্ধারিত চাঁদা</p></div></div><div className="settings-fields"><label>মাসিক চাঁদার পরিমাণ<input type="number" min="1" step="1" value={settings.monthly_fee} disabled={!isMainAdmin||loading} onChange={event=>change('monthly_fee',Number(event.target.value))}/><small>টাকা (৳)</small></label><label>চাঁদা দেওয়ার শেষ তারিখ<input type="number" min="1" max="28" value={settings.due_day} disabled={!isMainAdmin||loading} onChange={event=>change('due_day',Number(event.target.value))}/><small>প্রতি মাসের তারিখ</small></label></div></motion.section>
    <motion.section className="panel settings-card" initial={{opacity:0,y:7}} animate={{opacity:1,y:0}} transition={{delay:.06}}><div className="settings-card-head"><span className="settings-card-icon payment-settings-icon">৳</span><div><h3>পেমেন্ট গ্রহণের নম্বর</h3><p>সদস্যরা এই নম্বরে মাসিক চাঁদা পাঠাতে পারবেন</p></div></div><div className="settings-fields payment-settings-fields"><label><span className="payment-brand bkash-brand">bKash</span><input placeholder="01XXXXXXXXX" value={settings.bkash_number} disabled={!isMainAdmin||loading} onChange={event=>change('bkash_number',event.target.value)}/></label><label><span className="payment-brand nagad-brand">নগদ</span><input placeholder="01XXXXXXXXX" value={settings.nagad_number} disabled={!isMainAdmin||loading} onChange={event=>change('nagad_number',event.target.value)}/></label><label><span className="payment-brand rocket-brand">রকেট</span><input placeholder="01XXXXXXXXX" value={settings.rocket_number} disabled={!isMainAdmin||loading} onChange={event=>change('rocket_number',event.target.value)}/></label></div><div className="settings-tip">পেমেন্ট যাচাই অ্যাডমিন প্যানেল থেকে করতে হবে। এটি এখন ম্যানুয়াল MFS পেমেন্ট—স্বয়ংক্রিয় অনলাইন চার্জ নয়।</div></motion.section>
    <motion.section className="panel settings-card reminder-settings" initial={{opacity:0,y:7}} animate={{opacity:1,y:0}} transition={{delay:.12}}><div className="settings-card-head"><span className="settings-card-icon reminder-settings-icon"><BellRing size={18}/></span><div><h3>মাসিক রিমাইন্ডার</h3><p>চাঁদার শেষ তারিখের আগে সদস্যদের মনে করিয়ে দিন</p></div><label className={`toggle ${settings.reminder_enabled?'on':''}`}><input type="checkbox" checked={settings.reminder_enabled} disabled={!isMainAdmin||loading} onChange={event=>change('reminder_enabled',event.target.checked)}/><i/></label></div><div className="reminder-hint">রিমাইন্ডার এখন ড্যাশবোর্ডে বকেয়া হিসেবে দেখাবে। SMS/WhatsApp পাঠাতে আলাদা মেসেজিং সেবা কনফিগার করতে হবে।</div></motion.section></div>
    <aside className="settings-side"><div className="settings-preview"><div className="preview-shuttle">✳</div><span>MEMBERSHIP FEE</span><b>৳{new Intl.NumberFormat('bn-BD').format(settings.monthly_fee)}</b><small>প্রতি মাসে · প্রতি সদস্য</small><i>শেষ তারিখ: মাসের {new Intl.NumberFormat('bn-BD').format(settings.due_day)}</i></div><div className="settings-security"><ShieldCheck size={17}/><b>মেইন অ্যাডমিনের নিয়ন্ত্রণ</b><p>চাঁদার অঙ্ক, পেমেন্ট নম্বর ও প্রশাসনিক ভূমিকা শুধু মেইন অ্যাডমিন পরিবর্তন করতে পারবেন।</p></div>{isMainAdmin&&<button className="primary-button settings-save" disabled={saving||loading}><Save size={16}/>{saving?'সংরক্ষণ হচ্ছে…':'সেটিংস সংরক্ষণ করুন'}</button>}</aside></form>
    {!isMainAdmin&&<div className="approval-note"><LockKeyhole size={16}/><span><b>সেটিংস পরিবর্তন সীমাবদ্ধ</b><small>পরিবর্তনের জন্য মেইন অ্যাডমিনের সঙ্গে যোগাযোগ করুন।</small></span></div>}
  </div>;
}
