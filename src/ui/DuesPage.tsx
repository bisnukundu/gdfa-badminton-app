import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowDownLeft, BellRing, Check, ChevronDown, CircleDollarSign, CreditCard, Search, ShieldCheck, X } from 'lucide-react';
import { Member, readMembers, writeMembers } from '../data/members';
import { isSupabaseConfigured, supabase } from '../data/supabase';

const money = (value: number) => `৳${new Intl.NumberFormat('bn-BD').format(value)}`;

export default function DuesPage({ isMainAdmin, notify }: { isMainAdmin: boolean; notify: (message: string) => void }) {
  const [members, setMembers] = useState<Member[]>(() => isSupabaseConfigured ? [] : readMembers());
  const [dueIds, setDueIds] = useState<Record<string, string>>({});
  const [dueStates, setDueStates] = useState<Record<string, string>>({});
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'paid' | 'due'>('all');
  const [selected, setSelected] = useState<Member | null>(null);
  const [paymentMethod, setPaymentMethod] = useState('bKash');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [monthlyFee, setMonthlyFee] = useState(500);
  const [dueDay, setDueDay] = useState(5);
  const monthLabel = new Date().toLocaleDateString('bn-BD', { month: 'long', year: 'numeric' });
  const dueDate = new Date(new Date().getFullYear(), new Date().getMonth() + 1, dueDay).toLocaleDateString('bn-BD', { day: 'numeric', month: 'long' });
  const [paymentTargets, setPaymentTargets] = useState({ bkash_number: '', nagad_number: '', rocket_number: '' });
  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    let live = true;
    const load = async () => {
      const now = new Date(); const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
      const settingsResult = await client.from('club_settings').select('monthly_fee,due_day,bkash_number,nagad_number,rocket_number').eq('id', true).single();
      if (settingsResult.data) { setMonthlyFee(settingsResult.data.monthly_fee); setDueDay(settingsResult.data.due_day); setPaymentTargets({ bkash_number: settingsResult.data.bkash_number, nagad_number: settingsResult.data.nagad_number, rocket_number: settingsResult.data.rocket_number }); }
      if (isMainAdmin) {
        const generated = await client.rpc('generate_monthly_dues', { p_month: month });
        if (generated.error) notify(`মাসিক চাঁদা তৈরি হয়নি: ${generated.error.message}`);
      }
      const result = await client.from('monthly_dues').select('*').eq('month', month).order('created_at', { ascending: false });
      if (!live) return;
      if (result.error) { notify(`চাঁদার তালিকা লোড হয়নি: ${result.error.message}`); return; }
      const ids = [...new Set((result.data ?? []).map(row => row.member_id))];
      const names = new Map<string, { name: string; phone: string; joined: string }>();
      if (ids.length) {
        const people = await client.from('profiles').select('id,full_name,phone,joined_at').in('id', ids);
        for (const person of people.data ?? []) names.set(person.id, { name: person.full_name, phone: person.phone, joined: person.joined_at });
      }
      const idMap: Record<string, string> = {}; const stateMap: Record<string, string> = {};
      setMembers((result.data ?? []).map(row => {
        const person = names.get(row.member_id); idMap[row.member_id] = row.id; stateMap[row.member_id] = row.status;
        return { id: row.member_id, name: person?.name || 'সদস্য', phone: person?.phone || '', joined: person?.joined ? new Date(person.joined).toLocaleDateString('bn-BD', { month: 'long', year: 'numeric' }) : '', status: 'active', months: 1, role: 'member', paid: row.status === 'paid', paymentMethod: row.payment_method ?? undefined, paymentReference: row.transaction_reference ?? undefined, isTestData: row.is_test_data ?? false };
      }));
      setDueIds(idMap); setDueStates(stateMap);
    };
    void load(); return () => { live = false; };
  }, [isMainAdmin]);
  const active = members.filter(member => member.status === 'active');
  const paid = active.filter(member => member.paid).length;
  const visible = useMemo(() => active.filter(member => (filter === 'all' || (filter === 'paid' ? member.paid : !member.paid)) && `${member.name} ${member.phone}`.toLowerCase().includes(search.toLowerCase())), [active, filter, search]);
  const confirmPayment = (member: Member) => {
    if (!isMainAdmin) return;
    if (supabase) {
      const duesId = dueIds[member.id];
      if (!duesId || dueStates[member.id] !== 'pending') { notify('সদস্যের জমা দেওয়া পেমেন্ট যাচাইয়ের অপেক্ষায় নেই'); return; }
      void supabase.rpc('decide_dues_payment', { p_dues_id: duesId, p_approve: true }).then(({ error }) => {
        if (error) { notify(`চাঁদা যাচাই হয়নি: ${error.message}`); return; }
        setMembers(current => current.map(item => item.id === member.id ? { ...item, paid: true } : item));
        setDueStates(current => ({ ...current, [member.id]: 'paid' })); notify('চাঁদা যাচাই করে পরিশোধিত হিসেবে যোগ হয়েছে');
      });
      return;
    }
    const next = members.map(item => item.id === member.id ? { ...item, paid: !item.paid } : item);
    setMembers(next); writeMembers(next); setSelected(null);
    notify(member.paid ? 'চাঁদার পেমেন্ট ফেরত/অমীমাংসিত করা হয়েছে' : 'চাঁদা যাচাই করে পরিশোধিত হিসেবে যোগ হয়েছে');
  };
  const submitPayment = async () => {
    if (!selected) return;
    if (supabase) {
      const duesId = dueIds[selected.id];
      if (!duesId) { notify('এই মাসের চাঁদার রেকর্ড তৈরি হয়নি; অ্যাডমিনকে জানান'); return; }
      const { error } = await supabase.rpc('submit_dues_payment', { p_dues_id: duesId, p_method: paymentMethod, p_reference: reference, p_note: note });
      if (error) { notify(`পেমেন্টের অনুরোধ জমা হয়নি: ${error.message}`); return; }
      setDueStates(current => ({ ...current, [selected.id]: 'pending' }));
    }
    setSelected(null); setReference(''); setNote(''); notify('পেমেন্ট জমার অনুরোধ অ্যাডমিনের যাচাইয়ের অপেক্ষায়');
  };

  return <div className="management-page"><section className="management-intro"><div><div className="eyebrow"><span className="eyebrow-line" /> MONTHLY MEMBERSHIP</div><h1>মাসিক চাঁদা</h1><p>{money(monthlyFee)} মাসিক সদস্যপদ এবং জমার যাচাই রাখুন।</p></div><button className="secondary-action" onClick={() => notify('রিমাইন্ডার অ্যাপ নোটিশ হিসেবে দেখানো হবে')}><BellRing size={15} /> রিমাইন্ডার</button></section>
    <section className="dues-summary"><div className="dues-summary-main"><span className="summary-kicker">{monthLabel} · সদস্যপদ</span><div className="summary-total">{money(paid * monthlyFee)} <small>জমা হয়েছে</small></div><div className="summary-meta"><span>{new Intl.NumberFormat('bn-BD').format(paid)} জন জমা দিয়েছেন</span><i /> <span>{new Intl.NumberFormat('bn-BD').format(active.length - paid)} জন বাকি</span></div><div className="summary-progress"><i style={{ width: `${active.length ? paid / active.length * 100 : 0}%` }} /></div></div><div className="summary-side"><span className="summary-ring"><CreditCard size={22} /></span><span>প্রতি সদস্য</span><b>{money(monthlyFee)} <small>/ মাস</small></b><span className="summary-cycle">পরবর্তী চাঁদা: {dueDate}</span></div></section>
    <section className="dues-mini-stats"><div><span><CircleDollarSign size={16} /></span><small>সম্ভাব্য মোট</small><b>{money(active.length * monthlyFee)}</b></div><div><span><ArrowDownLeft size={16} /></span><small>পরিশোধিত</small><b>{money(paid * monthlyFee)}</b></div><div><span><CreditCard size={16} /></span><small>বকেয়া</small><b>{money((active.length - paid) * monthlyFee)}</b></div></section>
    <section className="panel dues-list-panel"><div className="ledger-toolbar"><div><div className="panel-eyebrow">{monthLabel}</div><h3>সদস্যভিত্তিক পেমেন্ট</h3></div><div className="ledger-tools"><label className="search-box"><Search size={15} /><input placeholder="সদস্য খুঁজুন…" value={search} onChange={event => setSearch(event.target.value)} /></label><label className="select-box"><select value={filter} onChange={event => setFilter(event.target.value as typeof filter)}><option value="all">সব অবস্থা</option><option value="paid">পরিশোধিত</option><option value="due">বকেয়া</option></select><ChevronDown size={13} /></label></div></div><div className="ledger-table-wrap"><table className="ledger-table dues-table"><thead><tr><th>সদস্য</th><th>চাঁদা</th><th>লেনদেন তথ্য</th><th>পেমেন্টের অবস্থা</th><th>মাস</th><th>অ্যাকশন</th></tr></thead><tbody>{visible.map((member,index)=><motion.tr key={member.id} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:index*.025}}><td><div className="member-person"><span className={`member-avatar avatar-${index%5}`}>{member.name.slice(0,1)}</span><div><b>{member.name}</b>{member.isTestData&&<small className="test-data-row-label">🧪 TEST DATA</small>}<small>{member.phone}</small></div></div></td><td className="ledger-cost">{money(monthlyFee)}</td><td>{member.paymentMethod || member.paymentReference ? <span className="payment-reference-cell">{member.paymentMethod || 'MFS'}{member.paymentReference && <small>{member.paymentReference}</small>}</span> : <span className="verified-by">—</span>}</td><td><span className={`ledger-status ${member.paid?'approved':dueStates[member.id]==='pending'?'pending':'pending'}`}><i />{member.paid?'পরিশোধিত':dueStates[member.id]==='pending'?'যাচাই বাকি':dueStates[member.id]==='rejected'?'পুনরায় জমা দিন':'বকেয়া'}</span></td><td>{monthLabel}</td><td>{isMainAdmin ? dueStates[member.id]==='pending' ? <button className="dues-confirm" onClick={()=>confirmPayment(member)}>যাচাই করুন <ArrowDownLeft size={13}/></button> : <span className="verified-by">{member.paid?<><Check size={13}/> যাচাই সম্পন্ন</>:'পেমেন্ট অপেক্ষায়'}</span> : member.paid ? <span className="verified-by"><ShieldCheck size={13}/> যাচাই করা</span> : dueStates[member.id]==='pending' ? <span className="verified-by">অ্যাডমিন যাচাই করছেন</span> : <button className="dues-pay-button" onClick={()=>setSelected(member)}>পেমেন্ট দিন</button>}</td></motion.tr>)}</tbody></table>{visible.length===0&&<div className="empty-ledger">কোনো সদস্য পাওয়া যায়নি।</div>}</div><div className="ledger-foot"><span><span className="footer-live"/> পেমেন্ট যাচাই শেষে সদস্যের রেকর্ড আপডেট হয়</span><span>{new Intl.NumberFormat('bn-BD').format(visible.length)} জন</span></div></section>
    <AnimatePresence>{selected&&!isMainAdmin&&<motion.div className="modal-backdrop" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} onMouseDown={event=>{if(event.target===event.currentTarget)setSelected(null)}}><motion.section className="request-modal payment-modal" initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} exit={{opacity:0,y:8}}><div className="modal-head"><div><span className="panel-eyebrow">{monthLabel} · মাসিক চাঁদা</span><h3>পেমেন্ট জমা দিন</h3></div><button className="icon-button" aria-label="বন্ধ করুন" onClick={()=>setSelected(null)}><X size={19}/></button></div><p className="modal-intro">{selected.name}, আপনার মাসিক সদস্যপদ ফি {money(monthlyFee)}। পেমেন্ট পাঠিয়ে লেনদেনের তথ্য জমা দিন।</p><div className="payment-destinations"><button className={paymentMethod==='bKash'?'selected':''} onClick={()=>setPaymentMethod('bKash')}>bKash <b>{paymentTargets.bkash_number || 'নম্বর নির্ধারিত নয়'}</b></button><button className={paymentMethod==='নগদ'?'selected':''} onClick={()=>setPaymentMethod('নগদ')}>নগদ <b>{paymentTargets.nagad_number || 'নম্বর নির্ধারিত নয়'}</b></button><button className={paymentMethod==='রকেট'?'selected':''} onClick={()=>setPaymentMethod('রকেট')}>রকেট <b>{paymentTargets.rocket_number || 'নম্বর নির্ধারিত নয়'}</b></button></div><div className="payment-ref"><label>লেনদেন আইডি (ঐচ্ছিক)<input placeholder="যেমন: 8F3A2K…" value={reference} onChange={event=>setReference(event.target.value)}/></label><label>নোট (ঐচ্ছিক)<input placeholder="পেমেন্ট পাঠানোর সময়" value={note} onChange={event=>setNote(event.target.value)}/></label></div><div className="modal-actions"><button className="cancel-button" onClick={()=>setSelected(null)}>পরে দেব</button><button className="primary-button" onClick={()=>void submitPayment()}>পেমেন্টের অনুরোধ পাঠান <ArrowDownLeft size={15}/></button></div></motion.section></motion.div>}</AnimatePresence>
    <div className="approval-note"><ShieldCheck size={17}/><span><b>মাসভিত্তিক স্বচ্ছ হিসাব</b><small>প্রতিটি সদস্যের পেমেন্টের অবস্থা ও নির্ধারিত মাসিক চাঁদা আলাদা করে নথিভুক্ত হয়।</small></span><span className="approval-role">{isMainAdmin?'মেইন অ্যাডমিন ভিউ':'সদস্য ভিউ'}</span></div>
  </div>;
}
