import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowDownLeft, ArrowUpRight, Check, ChevronDown, CircleCheck, Clock3, Download, FileImage, Filter, Plus, Search, ShieldCheck, X } from 'lucide-react';
import { ExpenseRequest, ExpenseState, readExpenseRequests, writeExpenseRequests } from '../data/expenses';

const amount = (value: number) => `৳${new Intl.NumberFormat('bn-BD').format(value)}`;
const stateText: Record<ExpenseState, string> = { pending: 'যাচাই বাকি', approved: 'অনুমোদিত', rejected: 'ফেরত দেওয়া' };

export default function ExpensesPage({ isMainAdmin, notify }: { isMainAdmin: boolean; notify: (message: string) => void }) {
  const [items, setItems] = useState<ExpenseRequest[]>(readExpenseRequests);
  const [filter, setFilter] = useState<'all' | ExpenseState>('all');
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState(false);
  const [itemName, setItemName] = useState('');
  const [cost, setCost] = useState('');
  const [category, setCategory] = useState('খেলার সরঞ্জাম');
  const [details, setDetails] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [receipt, setReceipt] = useState('');

  const visible = useMemo(() => items.filter(item => (filter === 'all' || item.status === filter) && `${item.item} ${item.submittedBy} ${item.category}`.toLowerCase().includes(search.toLowerCase())), [items, filter, search]);
  const pending = items.filter(item => item.status === 'pending').length;
  const approvedSpend = items.filter(item => item.status === 'approved').reduce((sum, item) => sum + item.amount, 0);

  const saveItems = (next: ExpenseRequest[]) => { setItems(next); writeExpenseRequests(next); };
  const decide = (record: ExpenseRequest, status: ExpenseState) => {
    if (!isMainAdmin) return;
    saveItems(items.map(item => item.id === record.id ? { ...item, status, decidedBy: 'বিসনু কুণ্ডু', decidedAt: new Date().toISOString() } : item));
    notify(status === 'approved' ? 'খরচটি অনুমোদিত হয়েছে এবং হিসাবে যোগ হয়েছে' : status === 'rejected' ? 'অনুরোধটি ফেরত দেওয়া হয়েছে' : 'অনুমোদন বাতিল করা হয়েছে');
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const created: ExpenseRequest = { id: crypto.randomUUID(), item: itemName.trim(), amount: Number(cost), category, details: details.trim(), date, submittedBy: 'বিসনু কুণ্ডু', status: 'pending', receipt: receipt || undefined };
    saveItems([created, ...items]);
    setModal(false); setItemName(''); setCost(''); setDetails(''); setReceipt('');
    notify('অনুরোধটি জমা হয়েছে; অনুমোদনের পরেই হিসাবে যোগ হবে');
  };

  return <div className="management-page">
    <section className="management-intro"><div><div className="eyebrow"><span className="eyebrow-line" /> CLUB LEDGER</div><h1>আয়-ব্যয়ের খাতা</h1><p>কেনাকাটা, মেরামত ও প্রতিটি খরচ যাচাইসহ সংরক্ষণ করুন।</p></div><button className="primary-button" onClick={() => setModal(true)}><Plus size={17} /> খরচের অনুরোধ</button></section>
    <section className="ledger-stats"><div><span className="ledger-stat-icon indigo"><ArrowUpRight size={18} /></span><small>অনুমোদিত মোট খরচ</small><b>{amount(approvedSpend)}</b><i>শুধু অনুমোদিত খরচ</i></div><div><span className="ledger-stat-icon amber"><Clock3 size={18} /></span><small>যাচাইয়ের অপেক্ষায়</small><b>{new Intl.NumberFormat('bn-BD').format(pending)} <em>টি</em></b><i>অ্যাডমিনের অনুমোদন প্রয়োজন</i></div><div><span className="ledger-stat-icon mint"><CircleCheck size={18} /></span><small>মোট রেকর্ড</small><b>{new Intl.NumberFormat('bn-BD').format(items.length)} <em>টি</em></b><i>সব সময়ের জমা অনুরোধ</i></div></section>
    <section className="panel ledger-panel"><div className="ledger-toolbar"><div><div className="panel-eyebrow">সব লেনদেন</div><h3>খরচের অনুরোধ ও যাচাই</h3></div><div className="ledger-tools"><label className="search-box"><Search size={15} /><input placeholder="খুঁজুন…" value={search} onChange={event => setSearch(event.target.value)} /></label><label className="select-box"><Filter size={14} /><select value={filter} onChange={event => setFilter(event.target.value as typeof filter)}><option value="all">সব অবস্থা</option><option value="pending">যাচাই বাকি</option><option value="approved">অনুমোদিত</option><option value="rejected">ফেরত দেওয়া</option></select><ChevronDown size={13} /></label><button className="ledger-export" onClick={() => notify('CSV রিপোর্ট ডাউনলোড পরের ধাপে যুক্ত হবে')}><Download size={15} /><span>রিপোর্ট</span></button></div></div>
      <div className="ledger-table-wrap"><table className="ledger-table"><thead><tr><th>আইটেম ও বিবরণ</th><th>জমাদানকারী</th><th>তারিখ</th><th>পরিমাণ</th><th>অবস্থা</th><th>যাচাই / অ্যাকশন</th></tr></thead><tbody>{visible.map((record, index) => <motion.tr key={record.id} initial={{ opacity: 0, y: 7 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * .035 }}><td><div className="ledger-item"><span className="ledger-item-icon"><ArrowUpRight size={15} /></span><div><b>{record.item}</b><small>{record.category}{record.details ? ` · ${record.details}` : ''}</small>{record.receipt && <span className="receipt-name"><FileImage size={11} /> {record.receipt}</span>}</div></div></td><td><div className="ledger-member"><span>{record.submittedBy.slice(0, 1)}</span>{record.submittedBy}</div></td><td>{new Date(`${record.date}T00:00:00`).toLocaleDateString('bn-BD', { day: 'numeric', month: 'short', year: 'numeric' })}</td><td className="ledger-cost">{amount(record.amount)}</td><td><span className={`ledger-status ${record.status}`}><i />{stateText[record.status]}</span></td><td>{record.status === 'pending' && isMainAdmin ? <div className="decision-actions"><button className="approve-button" onClick={() => decide(record, 'approved')} title="অনুমোদন করুন"><Check size={15} /> অনুমোদন</button><button className="reject-button" onClick={() => decide(record, 'rejected')} title="ফেরত দিন"><X size={15} /></button></div> : <span className="verified-by">{record.decidedBy ? <><ShieldCheck size={13} /> {record.decidedBy}</> : '—'}</span>}</td></motion.tr>)}</tbody></table>{visible.length === 0 && <div className="empty-ledger">কোনো রেকর্ড পাওয়া যায়নি।<button onClick={() => { setSearch(''); setFilter('all'); }}>সব রেকর্ড দেখুন</button></div>}</div>
      <div className="ledger-foot"><span><span className="footer-live" /> অনুমোদিত খরচই শুধু ক্লাবের মোট ব্যয়ে যোগ হয়</span><span>{new Intl.NumberFormat('bn-BD').format(visible.length)}টি রেকর্ড</span></div>
    </section>
    <div className="approval-note"><ShieldCheck size={17} /><span><b>অনুমোদন ব্যবস্থা চালু</b><small>প্রতিটি খরচ যাচাই না হওয়া পর্যন্ত চূড়ান্ত তহবিলের হিসাবে ধরা হয় না।</small></span><span className="approval-role">{isMainAdmin ? 'মেইন অ্যাডমিন ভিউ' : 'সদস্য ভিউ'}</span></div>
    <AnimatePresence>{modal && <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={event => { if (event.target === event.currentTarget) setModal(false); }}><motion.section className="request-modal" initial={{ opacity: 0, y: 14, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10 }}><div className="modal-head"><div><span className="panel-eyebrow">খরচ জমা দিন</span><h3>নতুন খরচের অনুরোধ</h3></div><button className="icon-button" aria-label="বন্ধ করুন" onClick={() => setModal(false)}><X size={19} /></button></div><p className="modal-intro">সবাই অনুরোধ জমা দিতে পারবেন। যাচাইয়ের পরে অনুমোদিত খরচ হিসাবে যুক্ত হবে।</p><form onSubmit={submit}><div className="modal-fields"><label>কী কিনেছেন বা কী কাজ হয়েছে<input required maxLength={120} placeholder="যেমন: ফেদার শাটলকক কেনা" value={itemName} onChange={event => setItemName(event.target.value)} /></label><div className="field-row"><label>খরচের পরিমাণ<input type="number" required min="1" step="1" placeholder="৳ ০" value={cost} onChange={event => setCost(event.target.value)} /></label><label>তারিখ<input type="date" required value={date} onChange={event => setDate(event.target.value)} /></label></div><label>খরচের ধরন<select className="form-select" value={category} onChange={event => setCategory(event.target.value)}><option>খেলার সরঞ্জাম</option><option>মেরামত</option><option>কোর্ট ভাড়া</option><option>অন্যান্য</option></select></label><label>বিস্তারিত (ঐচ্ছিক)<textarea maxLength={500} placeholder="কয়টি, কোথা থেকে বা কী কারণে…" rows={3} value={details} onChange={event => setDetails(event.target.value)} /></label><label className="upload-field"><span className="upload-icon"><Plus size={16} /></span><span><b>{receipt || 'রসিদ বা ছবি যোগ করুন'}</b><small>JPG, PNG, PDF · সর্বোচ্চ ৫ MB</small></span><input type="file" accept="image/*,.pdf" onChange={event => setReceipt(event.target.files?.[0]?.name ?? '')} /></label></div><div className="modal-actions"><button type="button" className="cancel-button" onClick={() => setModal(false)}>বাতিল</button><button type="submit" className="primary-button">অনুমোদনের জন্য পাঠান <ArrowDownLeft size={15} /></button></div></form></motion.section></motion.div>}</AnimatePresence>
  </div>;
}
