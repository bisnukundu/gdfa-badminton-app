import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowDownLeft, ArrowUpRight, CheckCircle2, CircleAlert, Wallet, X } from 'lucide-react';
import { supabase } from '../data/supabase';

type Tab = 'collection' | 'expenses' | 'balance';
type PaidMember = { name: string; amount: number; paid_at: string; is_test_data?: boolean };
type UnpaidMember = { name: string; amount: number; status: 'due' | 'pending' | 'rejected'; is_test_data?: boolean };
type ApprovedExpense = { item: string; category: string; details: string; amount: number; date: string; person: string; is_test_data?: boolean };
type FinanceDetails = { month: string; monthly_fee: number; paid_members: PaidMember[]; unpaid_members: UnpaidMember[]; total_collected: number; approved_spend: number; fund_balance: number; approved_expenses: ApprovedExpense[] };
const taka = (value: number) => `৳${new Intl.NumberFormat('bn-BD').format(value)}`;
const monthStart = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`; };
const statusLabel = (status: UnpaidMember['status']) => status === 'pending' ? 'পেমেন্ট যাচাই হচ্ছে' : status === 'rejected' ? 'আবার পেমেন্ট দিন' : 'এখনো দেননি';

export default function FinanceDetailsModal({ tab, onClose }: { tab: Tab; onClose: () => void }) {
  const [activeTab, setActiveTab] = useState<Tab>(tab);
  const [details, setDetails] = useState<FinanceDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    if (!supabase) { setError('আসল হিসাব দেখতে Supabase-এর সঙ্গে সংযোগ করুন।'); setLoading(false); return; }
    supabase.rpc('get_club_finance_details', { p_month: monthStart() }).then(({ data, error: rpcError }) => {
      if (!active) return;
      if (rpcError || !data) setError('হিসাবের migration চালানো হয়নি বা তথ্য লোড হয়নি। Supabase SQL Editor-এ নতুন migration চালিয়ে আবার চেষ্টা করুন।');
      else setDetails(data as FinanceDetails);
      setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const monthLabel = new Intl.DateTimeFormat('bn-BD', { month: 'long', year: 'numeric' }).format(new Date());
  return <AnimatePresence><motion.div className="modal-backdrop finance-backdrop" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} onMouseDown={event=>{if(event.target===event.currentTarget)onClose()}}><motion.section className="finance-modal" role="dialog" aria-modal="true" aria-labelledby="finance-modal-title" initial={{opacity:0,y:14,scale:.98}} animate={{opacity:1,y:0,scale:1}} exit={{opacity:0,y:8}}>
    <header className="finance-modal-head"><div><span className="panel-eyebrow">স্বচ্ছ ক্লাব হিসাব</span><h2 id="finance-modal-title">চাঁদা, খরচ ও তহবিল</h2><p>{monthLabel}র মাসিক হিসাব এবং এখন পর্যন্ত মোট লেনদেন</p></div><button className="icon-button" aria-label="বন্ধ করুন" onClick={onClose}><X size={20}/></button></header>
    {details && <div className="finance-highlights"><div><small>এই মাসে উঠেছে</small><b>{taka(details.paid_members.reduce((sum, row) => sum + row.amount, 0))}</b></div><div><small>এই মাসে দিয়েছেন</small><b>{new Intl.NumberFormat('bn-BD').format(details.paid_members.length)} জন</b></div><div><small>এখনো বাকি / যাচাই</small><b>{new Intl.NumberFormat('bn-BD').format(details.unpaid_members.length)} জন</b></div></div>}
    <nav className="finance-tabs" aria-label="হিসাবের বিভাগ"><button className={activeTab==='collection'?'active':''} onClick={()=>setActiveTab('collection')}><ArrowDownLeft size={15}/>চাঁদার তালিকা</button><button className={activeTab==='expenses'?'active':''} onClick={()=>setActiveTab('expenses')}><ArrowUpRight size={15}/>খরচের বিবরণ</button><button className={activeTab==='balance'?'active':''} onClick={()=>setActiveTab('balance')}><Wallet size={15}/>তহবিল</button></nav>
    <div className="finance-modal-body">
      {loading && <div className="finance-empty">হিসাব লোড হচ্ছে…</div>}
      {!loading && error && <div className="finance-error"><CircleAlert size={18}/><span>{error}</span></div>}
      {!loading && !error && details && activeTab==='collection' && <div className="finance-lists"><section><h3><CheckCircle2 size={16}/> চাঁদা দিয়েছেন <span>{details.paid_members.length}</span></h3>{details.paid_members.map((member,index)=><div className="finance-row" key={`${member.name}-${index}`}><span className="finance-avatar paid">{member.name.slice(0,1)}</span><span className="finance-row-copy"><b>{member.name}{member.is_test_data&&<small className="test-data-inline">🧪 TEST</small>}</b><small>{new Date(member.paid_at).toLocaleDateString('bn-BD',{day:'numeric',month:'short'})} · যাচাই করা</small></span><strong>{taka(member.amount)}</strong></div>)}{!details.paid_members.length&&<p className="finance-empty">এই মাসে এখনো কোনো পেমেন্ট যাচাই হয়নি।</p>}</section><section><h3><CircleAlert size={16}/> দেননি / যাচাই বাকি <span>{details.unpaid_members.length}</span></h3>{details.unpaid_members.map((member,index)=><div className="finance-row" key={`${member.name}-${index}`}><span className="finance-avatar due">{member.name.slice(0,1)}</span><span className="finance-row-copy"><b>{member.name}{member.is_test_data&&<small className="test-data-inline">🧪 TEST</small>}</b><small>{statusLabel(member.status)}</small></span><strong>{taka(member.amount)}</strong></div>)}{!details.unpaid_members.length&&<p className="finance-empty">এই মাসের সবার চাঁদা পরিশোধিত।</p>}</section></div>}
      {!loading && !error && details && activeTab==='expenses' && <><div className="finance-total-line"><span>অনুমোদিত মোট খরচ</span><b>{taka(details.approved_spend)}</b></div><div className="finance-expense-list">{details.approved_expenses.map((expense,index)=><article className="finance-expense-row" key={`${expense.item}-${expense.date}-${index}`}><div className="finance-expense-icon"><ArrowUpRight size={16}/></div><div className="finance-row-copy"><b>{expense.item}{expense.is_test_data&&<small className="test-data-inline">🧪 TEST</small>}</b><small>{expense.category}{expense.details?` · ${expense.details}`:''}</small><small>{expense.person} · {new Date(`${expense.date}T12:00:00`).toLocaleDateString('bn-BD',{day:'numeric',month:'long',year:'numeric'})}</small></div><strong>{taka(expense.amount)}</strong></article>)}{!details.approved_expenses.length&&<p className="finance-empty">এখনো কোনো খরচ অনুমোদিত হয়নি।</p>}</div></>}
      {!loading && !error && details && activeTab==='balance' && <div className="fund-breakdown"><div><span>এখন পর্যন্ত মোট আদায়</span><b className="income">+ {taka(details.total_collected)}</b></div><div><span>অনুমোদিত মোট খরচ</span><b className="expense">− {taka(details.approved_spend)}</b></div><div className="fund-remaining"><span><Wallet size={16}/> বর্তমানে অবশিষ্ট</span><b>{taka(details.fund_balance)}</b></div><p>অবশিষ্ট = সব মাসের যাচাই করা চাঁদা − অনুমোদিত খরচ। অনুরোধ বা যাচাই না হওয়া পেমেন্ট চূড়ান্ত হিসাবে ধরা হয়নি।</p></div>}
    </div>
    <footer className="finance-modal-footer">লেনদেনের আইডি দেখানো হয় না; সদস্যদের নাম ও যাচাই করা হিসাব দেখানো হয়।</footer>
  </motion.section></motion.div></AnimatePresence>;
}
