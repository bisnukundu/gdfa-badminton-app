import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CalendarDays, Clock3, MapPin, Plus, ThumbsDown, ThumbsUp, X } from 'lucide-react';
import { supabase } from '../data/supabase';

type VoteValue = boolean | null;
type Proposal = { id: string; playDate: string; startsAt: string; location: string; createdBy: string; going: number; notGoing: number; myVote: VoteValue };
type StoredProposal = { id: string; playDate: string; startsAt: string; location: string; createdBy: string; votes: Record<string, boolean> };
const STORAGE_KEY = 'gdfa-play-schedule-v1';
const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const localDate = (value: string) => new Intl.DateTimeFormat('bn-BD', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${value}T12:00:00`));
const localTime = (value: string) => new Intl.DateTimeFormat('bn-BD', { hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(`2000-01-01T${value.slice(0, 5)}:00`));

export default function PlaySchedule({ userId, isDemo, notify }: { userId: string; isDemo: boolean; notify: (message: string) => void }) {
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [modal, setModal] = useState(false);
  const [date, setDate] = useState(todayKey);
  const [time, setTime] = useState('19:30');
  const [location, setLocation] = useState('জুবিলী মাঠ, দিনাজপুর');
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const load = useCallback(async () => {
    if (isDemo) {
      try {
        const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as StoredProposal[];
        setProposals(stored.filter(item => item.playDate >= todayKey()).map(item => ({ id: item.id, playDate: item.playDate, startsAt: item.startsAt, location: item.location, createdBy: item.createdBy, going: Object.values(item.votes).filter(Boolean).length, notGoing: Object.values(item.votes).filter(vote => !vote).length, myVote: item.votes[userId] ?? null })));
        setLoadError(false);
      } catch { setProposals([]); setLoadError(false); }
      return;
    }
    if (!supabase) return;
    const { data, error } = await supabase.from('play_schedule_proposals').select('id,play_date,starts_at,location,created_by').gte('play_date', todayKey()).order('play_date').order('starts_at').limit(20);
    if (error) { setLoadError(true); return; }
    const rows = data ?? [];
    if (!rows.length) { setProposals([]); setLoadError(false); return; }
    const { data: votes, error: voteError } = await supabase.from('play_schedule_votes').select('proposal_id,member_id,going').in('proposal_id', rows.map(row => row.id));
    if (voteError) { setLoadError(true); return; }
    setProposals(rows.map(row => {
      const matching = (votes ?? []).filter(vote => vote.proposal_id === row.id);
      const myVote = matching.find(vote => vote.member_id === userId)?.going;
      return { id: row.id, playDate: row.play_date, startsAt: row.starts_at, location: row.location, createdBy: row.created_by, going: matching.filter(vote => vote.going).length, notGoing: matching.filter(vote => !vote.going).length, myVote: myVote ?? null };
    }));
    setLoadError(false);
  }, [isDemo, userId]);

  useEffect(() => { void load(); const timer = window.setInterval(() => void load(), 15000); return () => window.clearInterval(timer); }, [load]);

  const propose = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true);
    if (isDemo) {
      const existing = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as StoredProposal[];
      existing.push({ id: crypto.randomUUID(), playDate: date, startsAt: time, location: location.trim(), createdBy: userId, votes: {} });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
    } else if (supabase) {
      const { error } = await supabase.from('play_schedule_proposals').insert({ play_date: date, starts_at: time, location: location.trim(), created_by: userId });
      if (error) { setBusy(false); notify(`সময় প্রস্তাব জমা হয়নি: ${error.message}`); return; }
    }
    await load(); setBusy(false); setModal(false); notify('খেলার সময় প্রস্তাব যোগ হয়েছে—সবাই ভোট দিতে পারবেন');
  };

  const vote = async (proposal: Proposal, value: boolean) => {
    if (isDemo) {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as StoredProposal[];
      const item = stored.find(row => row.id === proposal.id);
      if (item) { item.votes[userId] = value; localStorage.setItem(STORAGE_KEY, JSON.stringify(stored)); }
    } else if (supabase) {
      const { error } = await supabase.from('play_schedule_votes').upsert({ proposal_id: proposal.id, member_id: userId, going: value }, { onConflict: 'proposal_id,member_id' });
      if (error) { notify(`ভোট জমা হয়নি: ${error.message}`); return; }
    }
    await load();
  };

  const sorted = [...proposals].sort((a, b) => Number(b.going > 0 && b.going >= b.notGoing) - Number(a.going > 0 && a.going >= a.notGoing) || b.going - a.going || a.playDate.localeCompare(b.playDate) || a.startsAt.localeCompare(b.startsAt));

  return <>
    <section className="schedule-card" aria-labelledby="schedule-heading">
      <div className="schedule-card-top"><span className="schedule-icon"><CalendarDays size={18}/></span><div><span className="panel-eyebrow">কমিউনিটির খেলার পরিকল্পনা</span><h3 id="schedule-heading">খেলার সময়সূচি</h3></div><span className="schedule-live"><i/> {sorted.length ? 'ভোট চলছে' : 'সময় ঠিক করুন'}</span></div>
      {loadError && <div className="schedule-error">সময়সূচি লোড হয়নি। নতুন database migration চালানো হয়েছে কি না দেখুন।</div>}
      <div className="schedule-list">
        {sorted.slice(0, 4).map((item, index) => <motion.article className="schedule-proposal" key={item.id} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:index*.04}}>
          <div className="schedule-proposal-main"><div className="schedule-date">{item.playDate === todayKey() ? 'আজ' : localDate(item.playDate)}</div><div className="schedule-time"><Clock3 size={14}/><b>{localTime(item.startsAt)}</b></div><div className="schedule-place"><MapPin size={13}/>{item.location}</div></div>
          <div className="schedule-vote-summary"><b>{new Intl.NumberFormat('bn-BD').format(item.going)}</b><small>আসবেন</small>{item.notGoing > 0 && <small className="schedule-no-count">{new Intl.NumberFormat('bn-BD').format(item.notGoing)} পারবেন না</small>}</div>
          <div className="schedule-vote-actions"><button className={item.myVote === true ? 'selected-yes' : ''} onClick={() => void vote(item, true)} aria-label="এই সময়ে আসব"><ThumbsUp size={14}/><span>আসব</span></button><button className={item.myVote === false ? 'selected-no' : ''} onClick={() => void vote(item, false)} aria-label="এই সময়ে আসতে পারব না"><ThumbsDown size={14}/><span>পারব না</span></button></div>
        </motion.article>)}
        {!sorted.length && <div className="schedule-empty"><Clock3 size={17}/><span>{loadError ? 'সময়সূচি পাওয়া যাচ্ছে না' : 'এখনো কোনো সময় প্রস্তাব করা হয়নি। আপনিই শুরু করুন!'}</span></div>}
      </div>
      <button className="schedule-add" onClick={() => setModal(true)}><Plus size={15}/> খেলার সময় প্রস্তাব করুন</button>
      {isDemo && <small className="schedule-demo-note">ডেমো মোডে প্রস্তাব ও ভোট শুধু এই ব্রাউজারে থাকবে।</small>}
    </section>
    <AnimatePresence>{modal && <motion.div className="modal-backdrop" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} onMouseDown={event=>{if(event.target===event.currentTarget)setModal(false)}}><motion.section className="request-modal schedule-modal" initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} exit={{opacity:0,y:8}}><div className="modal-head"><div><span className="panel-eyebrow">সবার জন্য প্রস্তাব</span><h3>খেলার সময় দিন</h3></div><button className="icon-button" aria-label="বন্ধ করুন" onClick={()=>setModal(false)}><X size={19}/></button></div><p className="modal-intro">একটি তারিখ ও সময় প্রস্তাব করুন। সক্রিয় সদস্যরা ভোট দিয়ে জানাতে পারবেন তাদের পক্ষে আসা সম্ভব কি না।</p><form onSubmit={event=>void propose(event)}><div className="modal-fields"><div className="field-row"><label>তারিখ<input type="date" required min={todayKey()} value={date} onChange={event=>setDate(event.target.value)}/></label><label>খেলার সময়<input type="time" required value={time} onChange={event=>setTime(event.target.value)}/></label></div><label>খেলার জায়গা<input required maxLength={140} value={location} onChange={event=>setLocation(event.target.value)}/></label></div><div className="modal-actions"><button type="button" className="cancel-button" onClick={()=>setModal(false)}>বাতিল</button><button className="primary-button" disabled={busy}><Plus size={15}/> প্রস্তাব যোগ করুন</button></div></form></motion.section></motion.div>}</AnimatePresence>
  </>;
}
