import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowDownLeft, ArrowUpRight, Check, ChevronDown, CircleCheck, Clock3, Download, FileImage, Filter, Plus, Search, ShieldCheck, X } from 'lucide-react';
import { ExpenseRequest, ExpenseState, readExpenseRequests, writeExpenseRequests } from '../data/expenses';
import { isSupabaseConfigured, supabase } from '../data/supabase';

const amount = (value: number) => `৳${new Intl.NumberFormat('bn-BD').format(value)}`;
const stateText: Record<ExpenseState, string> = { pending: 'যাচাই বাকি', approved: 'অনুমোদিত', rejected: 'ফেরত দেওয়া' };

export default function ExpensesPage({ isMainAdmin, userId, memberName, notify }: { isMainAdmin: boolean; userId: string; memberName: string; notify: (message: string) => void }) {
  const [items, setItems] = useState<ExpenseRequest[]>(() => isSupabaseConfigured ? [] : readExpenseRequests());
  const [filter, setFilter] = useState<'all' | ExpenseState>('all');
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState(false);
  const [itemName, setItemName] = useState('');
  const [cost, setCost] = useState('');
  const [category, setCategory] = useState('খেলার সরঞ্জাম');
  const [details, setDetails] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [receipt, setReceipt] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);

  const loadRemote = async () => {
    if (!supabase) return;
    const { data, error } = await supabase.from('expense_requests').select('id,item,amount,category,details,occurred_on,receipt_path,requested_by,status,decided_by,decided_at,is_test_data').order('created_at', { ascending: false });
    if (error) { notify(`খরচের তথ্য লোড হয়নি: ${error.message}`); return; }
    const ids = [...new Set((data ?? []).flatMap(item => [item.requested_by, item.decided_by].filter(Boolean) as string[]))];
    const names = new Map<string, string>();
    if (ids.length) {
      const result = await supabase.from('profiles').select('id,full_name').in('id', ids);
      for (const profile of result.data ?? []) names.set(profile.id, profile.full_name || 'সদস্য');
    }
    setItems((data ?? []).map(row => ({ id: row.id, item: row.item, amount: row.amount, category: row.category, details: row.details, date: row.occurred_on, submittedBy: names.get(row.requested_by) ?? 'সদস্য', status: row.status as ExpenseState, decidedBy: row.decided_by ? names.get(row.decided_by) : undefined, decidedAt: row.decided_at ?? undefined, receipt: row.receipt_path?.split('/').pop(), receiptPath: row.receipt_path ?? undefined, isTestData: row.is_test_data ?? false })));
  };
  useEffect(() => { if (isSupabaseConfigured) void loadRemote(); }, []);

  const visible = useMemo(() => items.filter(item => (filter === 'all' || item.status === filter) && `${item.item} ${item.submittedBy} ${item.category}`.toLowerCase().includes(search.toLowerCase())), [items, filter, search]);
  const pending = items.filter(item => item.status === 'pending').length;
  const approvedSpend = items.filter(item => item.status === 'approved').reduce((sum, item) => sum + item.amount, 0);

  const saveItems = (next: ExpenseRequest[]) => { setItems(next); writeExpenseRequests(next); };
  const exportCsv = () => {
    const quote = (value: string | number) => `"${String(value).replaceAll('"', '""')}"`;
    const rows = [['আইটেম', 'ধরন', 'বিস্তারিত', 'তারিখ', 'টাকা', 'জমাদানকারী', 'অবস্থা', 'যাচাইকারী'], ...visible.map(record => [record.item, record.category, record.details, record.date, record.amount, record.submittedBy, stateText[record.status], record.decidedBy ?? ''])];
    const csv = `\uFEFF${rows.map(row => row.map(quote).join(',')).join('\r\n')}`;
    const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    link.download = `gdfa-expenses-${new Date().toISOString().slice(0, 10)}.csv`; link.click(); URL.revokeObjectURL(link.href);
  };
  const viewReceipt = async (record: ExpenseRequest) => {
    if (!supabase || !record.receiptPath) return;
    const { data, error } = await supabase.storage.from('club-receipts').createSignedUrl(record.receiptPath, 60);
    if (error) { notify(`রসিদ খোলা যায়নি: ${error.message}`); return; }
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  };
  const decide = async (record: ExpenseRequest, status: ExpenseState) => {
    if (!isMainAdmin) return;
    if (supabase) {
      const { error } = await supabase.rpc('decide_expense', { p_expense_id: record.id, p_status: status });
      if (error) { notify(`অনুমোদন সম্পন্ন হয়নি: ${error.message}`); return; }
      await loadRemote();
      notify(status === 'approved' ? 'খরচটি অনুমোদিত হয়েছে এবং হিসাবে যোগ হয়েছে' : 'অনুরোধটি ফেরত দেওয়া হয়েছে');
      return;
    }
    saveItems(items.map(item => item.id === record.id ? { ...item, status, decidedBy: 'বিসনু কুণ্ডু', decidedAt: new Date().toISOString() } : item));
    notify(status === 'approved' ? 'খরচটি অনুমোদিত হয়েছে এবং হিসাবে যোগ হয়েছে' : status === 'rejected' ? 'অনুরোধটি ফেরত দেওয়া হয়েছে' : 'অনুমোদন বাতিল করা হয়েছে');
  };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (supabase) {
      let receiptPath: string | null = null;
      if (receiptFile) {
        receiptPath = `${userId}/${crypto.randomUUID()}-${receiptFile.name.replace(/[^a-zA-Z0-9._-]/g, '-')}`;
        const upload = await supabase.storage.from('club-receipts').upload(receiptPath, receiptFile, { upsert: false });
        if (upload.error) { notify(`রসিদ আপলোড হয়নি: ${upload.error.message}`); return; }
      }
      const { error } = await supabase.from('expense_requests').insert({ item: itemName.trim(), amount: Number(cost), category, details: details.trim(), occurred_on: date, receipt_path: receiptPath, requested_by: userId, status: 'pending' });
      if (error) { notify(`অনুরোধ জমা হয়নি: ${error.message}`); return; }
      await loadRemote();
    } else {
      const created: ExpenseRequest = { id: crypto.randomUUID(), item: itemName.trim(), amount: Number(cost), category, details: details.trim(), date, submittedBy: memberName, status: 'pending', receipt: receipt || undefined };
      saveItems([created, ...items]);
    }
    setModal(false); setItemName(''); setCost(''); setDetails(''); setReceipt(''); setReceiptFile(null);
    notify('অনুরোধটি জমা হয়েছে; অনুমোদনের পরেই হিসাবে যোগ হবে');
  };

  return <div className="management-page">
    <section className="management-intro"><div><div className="eyebrow"><span className="eyebrow-line" /> CLUB LEDGER</div><h1>আয়-ব্যয়ের খাতা</h1><p>কেনাকাটা, মেরামত ও প্রতিটি খরচ যাচাইসহ সংরক্ষণ করুন।</p></div><button className="primary-button" onClick={() => setModal(true)}><Plus size={17} /> খরচের অনুরোধ</button></section>
    <section className="ledger-stats"><div><span className="ledger-stat-icon indigo"><ArrowUpRight size={18} /></span><small>অনুমোদিত মোট খরচ</small><b>{amount(approvedSpend)}</b><i>শুধু অনুমোদিত খরচ</i></div><div><span className="ledger-stat-icon amber"><Clock3 size={18} /></span><small>যাচাইয়ের অপেক্ষায়</small><b>{new Intl.NumberFormat('bn-BD').format(pending)} <em>টি</em></b><i>অ্যাডমিনের অনুমোদন প্রয়োজন</i></div><div><span className="ledger-stat-icon mint"><CircleCheck size={18} /></span><small>মোট রেকর্ড</small><b>{new Intl.NumberFormat('bn-BD').format(items.length)} <em>টি</em></b><i>সব সময়ের জমা অনুরোধ</i></div></section>
    <section className="panel ledger-panel"><div className="ledger-toolbar"><div><div className="panel-eyebrow">সব লেনদেন</div><h3>খরচের অনুরোধ ও যাচাই</h3></div><div className="ledger-tools"><label className="search-box"><Search size={15} /><input placeholder="খুঁজুন…" value={search} onChange={event => setSearch(event.target.value)} /></label><label className="select-box"><Filter size={14} /><select value={filter} onChange={event => setFilter(event.target.value as typeof filter)}><option value="all">সব অবস্থা</option><option value="pending">যাচাই বাকি</option><option value="approved">অনুমোদিত</option><option value="rejected">ফেরত দেওয়া</option></select><ChevronDown size={13} /></label><button className="ledger-export" onClick={exportCsv}><Download size={15} /><span>রিপোর্ট</span></button></div></div>
      <div className="ledger-table-wrap"><table className="ledger-table"><thead><tr><th>আইটেম ও বিবরণ</th><th>জমাদানকারী</th><th>তারিখ</th><th>পরিমাণ</th><th>অবস্থা</th><th>যাচাই / অ্যাকশন</th></tr></thead><tbody>{visible.map((record, index) => <motion.tr key={record.id} initial={{ opacity: 0, y: 7 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * .035 }}><td><div className="ledger-item"><span className="ledger-item-icon"><ArrowUpRight size={15} /></span><div><b>{record.item}{record.isTestData&&<small className="test-data-inline">🧪 TEST</small>}</b><small>{record.category}{record.details ? ` · ${record.details}` : ''}</small>{record.receipt && (record.receiptPath ? <button className="receipt-name receipt-link" onClick={() => void viewReceipt(record)}><FileImage size={11} /> {record.receipt}</button> : <span className="receipt-name"><FileImage size={11} /> {record.receipt}</span>)}</div></div></td><td><div className="ledger-member"><span>{record.submittedBy.slice(0, 1)}</span>{record.submittedBy}</div></td><td>{new Date(`${record.date}T00:00:00`).toLocaleDateString('bn-BD', { day: 'numeric', month: 'short', year: 'numeric' })}</td><td className="ledger-cost">{amount(record.amount)}</td><td><span className={`ledger-status ${record.status}`}><i />{stateText[record.status]}</span></td><td>{record.status === 'pending' && isMainAdmin ? <div className="decision-actions"><button className="approve-button" onClick={() => decide(record, 'approved')} title="অনুমোদন করুন"><Check size={15} /> অনুমোদন</button><button className="reject-button" onClick={() => decide(record, 'rejected')} title="ফেরত দিন"><X size={15} /></button></div> : <span className="verified-by">{record.decidedBy ? <><ShieldCheck size={13} /> {record.decidedBy}</> : '—'}</span>}</td></motion.tr>)}</tbody></table>{visible.length === 0 && <div className="empty-ledger">কোনো রেকর্ড পাওয়া যায়নি।<button onClick={() => { setSearch(''); setFilter('all'); }}>সব রেকর্ড দেখুন</button></div>}</div>
      <div className="ledger-foot"><span><span className="footer-live" /> অনুমোদিত খরচই শুধু ক্লাবের মোট ব্যয়ে যোগ হয়</span><span>{new Intl.NumberFormat('bn-BD').format(visible.length)}টি রেকর্ড</span></div>
    </section>
    <div className="approval-note"><ShieldCheck size={17} /><span><b>অনুমোদন ব্যবস্থা চালু</b><small>প্রতিটি খরচ যাচাই না হওয়া পর্যন্ত চূড়ান্ত তহবিলের হিসাবে ধরা হয় না।</small></span><span className="approval-role">{isMainAdmin ? 'মেইন অ্যাডমিন ভিউ' : 'সদস্য ভিউ'}</span></div>
    <AnimatePresence>{modal && <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={event => { if (event.target === event.currentTarget) setModal(false); }}><motion.section className="request-modal" initial={{ opacity: 0, y: 14, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10 }}><div className="modal-head"><div><span className="panel-eyebrow">খরচ জমা দিন</span><h3>নতুন খরচের অনুরোধ</h3></div><button className="icon-button" aria-label="বন্ধ করুন" onClick={() => setModal(false)}><X size={19} /></button></div><p className="modal-intro">সবাই অনুরোধ জমা দিতে পারবেন। যাচাইয়ের পরে অনুমোদিত খরচ হিসাবে যুক্ত হবে।</p><form onSubmit={submit}><div className="modal-fields"><label>কী কিনেছেন বা কী কাজ হয়েছে<input required maxLength={120} placeholder="যেমন: ফেদার শাটলকক কেনা" value={itemName} onChange={event => setItemName(event.target.value)} /></label><div className="field-row"><label>খরচের পরিমাণ<input type="number" required min="1" step="1" placeholder="৳ ০" value={cost} onChange={event => setCost(event.target.value)} /></label><label>তারিখ<input type="date" required value={date} onChange={event => setDate(event.target.value)} /></label></div><label>খরচের ধরন<select className="form-select" value={category} onChange={event => setCategory(event.target.value)}><option>খেলার সরঞ্জাম</option><option>মেরামত</option><option>কোর্ট ভাড়া</option><option>অন্যান্য</option></select></label><label>বিস্তারিত (ঐচ্ছিক)<textarea maxLength={500} placeholder="কয়টি, কোথা থেকে বা কী কারণে…" rows={3} value={details} onChange={event => setDetails(event.target.value)} /></label><label className="upload-field"><span className="upload-icon"><Plus size={16} /></span><span><b>{receipt || 'রসিদ বা ছবি যোগ করুন'}</b><small>JPG, PNG, PDF · সর্বোচ্চ ৫ MB</small></span><input type="file" accept="image/*,.pdf" onChange={event => { const file = event.target.files?.[0] ?? null; if (file && file.size > 5 * 1024 * 1024) { notify('ফাইলটি ৫ MB এর মধ্যে হতে হবে'); return; } setReceiptFile(file); setReceipt(file?.name ?? ''); }} /></label></div><div className="modal-actions"><button type="button" className="cancel-button" onClick={() => setModal(false)}>বাতিল</button><button type="submit" className="primary-button">অনুমোদনের জন্য পাঠান <ArrowDownLeft size={15} /></button></div></form></motion.section></motion.div>}</AnimatePresence>
  </div>;
}
