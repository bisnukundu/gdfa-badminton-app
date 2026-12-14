import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown, Crown, Search, ShieldCheck, UserPlus, Users, X } from 'lucide-react';
import { Member, readMembers, writeMembers } from '../data/members';
import { isSupabaseConfigured, supabase } from '../data/supabase';

const roleLabel = (role: Member['role']) => role === 'main_admin' ? 'মেইন অ্যাডমিন' : role === 'admin' ? 'অ্যাডমিন' : 'সদস্য';
const statusLabel = (status: Member['status']) => status === 'active' ? 'সক্রিয়' : status === 'pending' ? 'অনুমোদন বাকি' : 'নিষ্ক্রিয়';

export default function MembersPage({ isMainAdmin, notify }: { isMainAdmin: boolean; notify: (message: string) => void }) {
  const [members, setMembers] = useState<Member[]>(() => isSupabaseConfigured ? [] : readMembers());
  const [filter, setFilter] = useState<'all' | Member['status']>('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Member | null>(null);
  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    let live = true;
    const load = async () => {
      const [profilesResult, duesResult] = await Promise.all([
        client.from('profiles').select('id,full_name,phone,role,membership_status,joined_at').order('joined_at', { ascending: false }),
        client.from('monthly_dues').select('member_id,status').eq('month', `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-01`),
      ]);
      if (!live) return;
      if (profilesResult.error) { notify(`সদস্য তালিকা লোড হয়নি: ${profilesResult.error.message}`); return; }
      const dueStates = new Map((duesResult.data ?? []).map(row => [row.member_id, row.status]));
      setMembers((profilesResult.data ?? []).map<Member>(row => ({ id: row.id, name: row.full_name, phone: row.phone, role: row.role as Member['role'], status: row.membership_status as Member['status'], joined: new Date(row.joined_at).toLocaleDateString('bn-BD', { month: 'long', year: 'numeric' }), months: Math.max(1, Math.floor((Date.now() - new Date(row.joined_at).getTime()) / (30 * 86400000))), paid: dueStates.has(row.id) ? dueStates.get(row.id) === 'paid' : undefined })));
    };
    void load(); return () => { live = false; };
  }, []);
  const active = members.filter(member => member.status === 'active').length;
  const pending = members.filter(member => member.status === 'pending').length;
  const visible = useMemo(() => members.filter(member => (filter === 'all' || member.status === filter) && `${member.name} ${member.phone}`.toLowerCase().includes(search.toLowerCase())), [members, filter, search]);

  const update = (target: Member, status: Member['status']) => {
    if (!isMainAdmin) return;
    if (supabase) {
      void supabase.from('profiles').update({ membership_status: status }).eq('id', target.id).then(({ error }) => {
        if (error) { notify(`সদস্যপদ আপডেট হয়নি: ${error.message}`); return; }
        setMembers(current => current.map(member => member.id === target.id ? { ...member, status, months: status === 'active' ? Math.max(1, member.months) : member.months } : member));
        setSelected(null); notify(status === 'active' ? 'সদস্যপদ অনুমোদিত হয়েছে' : 'সদস্যপদ নিষ্ক্রিয় করা হয়েছে');
      });
      return;
    }
    const next = members.map(member => member.id === target.id ? { ...member, status, months: status === 'active' ? Math.max(1, member.months) : member.months } : member);
    setMembers(next); writeMembers(next); setSelected(null);
    notify(status === 'active' ? 'সদস্যপদ অনুমোদিত হয়েছে' : 'সদস্যপদ নিষ্ক্রিয় করা হয়েছে');
  };
  const changeRole = (target: Member) => {
    if (!isMainAdmin || target.role === 'main_admin') return;
    const role: Member['role'] = target.role === 'admin' ? 'member' : 'admin';
    if (supabase) {
      void supabase.from('profiles').update({ role }).eq('id', target.id).then(({ error }) => {
        if (error) { notify(`ভূমিকা আপডেট হয়নি: ${error.message}`); return; }
        setMembers(current => current.map(member => member.id === target.id ? { ...member, role } : member));
        setSelected(null); notify(`${target.name}-এর দায়িত্ব ${roleLabel(role)} করা হয়েছে`);
      });
      return;
    }
    const next = members.map(member => member.id === target.id ? { ...member, role } : member);
    setMembers(next); writeMembers(next); setSelected(null); notify(`${target.name}-এর দায়িত্ব ${roleLabel(role)} করা হয়েছে`);
  };

  return <div className="management-page"><section className="management-intro"><div><div className="eyebrow"><span className="eyebrow-line" /> CLUB MEMBERS</div><h1>সদস্যবৃন্দ</h1><p>সদস্যপদ, যোগদানের সময় ও ক্লাবের দায়িত্ব এক নজরে।</p></div><button className="primary-button" onClick={() => notify('নতুন সদস্য নিবন্ধন লগইন পেজ থেকে করা যাবে')}><UserPlus size={16} /> সদস্য যোগ</button></section>
    <section className="member-summary"><div><Users size={17} /><span>সক্রিয় সদস্য</span><b>{new Intl.NumberFormat('bn-BD').format(active)} <small>জন</small></b></div><div><ShieldCheck size={17} /><span>অনুমোদনের অপেক্ষায়</span><b>{new Intl.NumberFormat('bn-BD').format(pending)} <small>জন</small></b></div><div><Crown size={17} /><span>অ্যাডমিন</span><b>{new Intl.NumberFormat('bn-BD').format(members.filter(member => member.role !== 'member').length)} <small>জন</small></b></div></section>
    <section className="panel members-panel"><div className="ledger-toolbar"><div><div className="panel-eyebrow">কমিউনিটি ডিরেক্টরি</div><h3>সদস্য তালিকা</h3></div><div className="ledger-tools"><label className="search-box"><Search size={15} /><input placeholder="নাম বা ফোন খুঁজুন…" value={search} onChange={event => setSearch(event.target.value)} /></label><label className="select-box"><select value={filter} onChange={event => setFilter(event.target.value as typeof filter)}><option value="all">সব সদস্য</option><option value="active">সক্রিয়</option><option value="pending">অনুমোদন বাকি</option><option value="inactive">নিষ্ক্রিয়</option></select><ChevronDown size={13} /></label></div></div>
      <div className="ledger-table-wrap"><table className="ledger-table members-table"><thead><tr><th>সদস্য</th><th>যোগ দিয়েছেন</th><th>সদস্যপদ</th><th>মাসিক চাঁদা</th><th>দায়িত্ব</th><th>অ্যাকশন</th></tr></thead><tbody>{visible.map((member, index) => <motion.tr key={member.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * .025 }}><td><div className="member-person"><span className={`member-avatar avatar-${index % 5}`}>{member.name.slice(0, 1)}</span><div><b>{member.name}</b><small>{member.phone}</small></div></div></td><td>{member.joined}</td><td><span className={`ledger-status ${member.status === 'active' ? 'approved' : member.status === 'pending' ? 'pending' : 'rejected'}`}><i />{statusLabel(member.status)}</span></td><td><span className={`member-dues ${member.paid ? 'paid' : 'unpaid'}`}><i />{member.status !== 'active' ? '—' : member.paid === true ? 'পরিশোধিত' : member.paid === false ? 'বকেয়া' : '—'}</span></td><td><span className={`role-label ${member.role}`}>{member.role === 'main_admin' && <Crown size={12} />}{roleLabel(member.role)}</span></td><td><button className="member-detail-button" onClick={() => setSelected(member)}>বিস্তারিত <ChevronDown size={13} /></button></td></motion.tr>)}</tbody></table>{visible.length === 0 && <div className="empty-ledger">কোনো সদস্য পাওয়া যায়নি।</div>}</div><div className="ledger-foot"><span><span className="footer-live" /> সদস্য তালিকা আপডেট হয়েছে</span><span>{new Intl.NumberFormat('bn-BD').format(visible.length)} জন দেখানো হচ্ছে</span></div></section>
    <div className="approval-note"><ShieldCheck size={17} /><span><b>নতুন সদস্যের অনুমোদন</b><small>নতুন নিবন্ধন আগে যাচাই হবে, তারপর সক্রিয় সদস্য তালিকায় আসবে।</small></span><span className="approval-role">{isMainAdmin ? 'মেইন অ্যাডমিন ভিউ' : 'সদস্য ভিউ'}</span></div>
    <AnimatePresence>{selected && <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={event => { if (event.target === event.currentTarget) setSelected(null); }}><motion.section className="request-modal member-detail-modal" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}><div className="modal-head"><div className="member-detail-identity"><span className="member-avatar avatar-1">{selected.name.slice(0, 1)}</span><div><span className="panel-eyebrow">সদস্য প্রোফাইল</span><h3>{selected.name}</h3></div></div><button className="icon-button" aria-label="বন্ধ করুন" onClick={() => setSelected(null)}><X size={19} /></button></div><div className="member-detail-grid"><div><small>ফোন নম্বর</small><b>{selected.phone}</b></div><div><small>যোগ দিয়েছেন</small><b>{selected.joined}</b></div><div><small>সদস্যপদ</small><b>{statusLabel(selected.status)}</b></div><div><small>সদস্য হিসেবে</small><b>{new Intl.NumberFormat('bn-BD').format(selected.months)} মাস</b></div><div><small>চলতি মাসের চাঁদা</small><b>{selected.status !== 'active' ? 'প্রযোজ্য নয়' : selected.paid === true ? 'পরիշোধিত · ৳৫০০' : selected.paid === false ? 'বকেয়া · ৳৫০০' : 'ব্যক্তিগত'}</b></div><div><small>অ্যাকাউন্টের দায়িত্ব</small><b>{roleLabel(selected.role)}</b></div></div>{isMainAdmin && <div className="modal-actions member-actions">{selected.status === 'pending' ? <><button className="cancel-button" onClick={() => update(selected, 'inactive')}>প্রত্যাখ্যান</button><button className="primary-button" onClick={() => update(selected, 'active')}><Check size={15} /> সদস্যপদ অনুমোদন</button></> : <><button className="cancel-button" onClick={() => changeRole(selected)}>{selected.role === 'admin' ? 'অ্যাডমিন সরান' : 'অ্যাডমিন করুন'}</button>{selected.role !== 'main_admin' && <button className="cancel-button" onClick={() => update(selected, selected.status === 'active' ? 'inactive' : 'active')}>{selected.status === 'active' ? 'সদস্য নিষ্ক্রিয় করুন' : 'সদস্য সক্রিয় করুন'}</button>}</>}</div>}</motion.section></motion.div>}</AnimatePresence>
  </div>;
}
