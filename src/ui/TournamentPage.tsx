import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CalendarDays, Check, Clock3, MapPin, Plus, Trophy, UserPlus, Users, X } from 'lucide-react';
import { supabase } from '../data/supabase';
import { readMembers } from '../data/members';

type Format = 'singles' | 'doubles';
type TournamentStatus = 'registration_open' | 'registration_closed' | 'ongoing' | 'completed' | 'cancelled';
type Player = { id: string; name: string };
type Entry = { id: string; playerId: string; playerName: string; partnerId: string | null; partnerName: string | null };
type Tournament = { id: string; title: string; division: string; format: Format; date: string; startsAt: string; venue: string; maxEntries: number | null; details: string; status: TournamentStatus; entries: Entry[] };
type StoredTournament = Tournament;
const STORAGE_KEY = 'gdfa-tournaments-v1';
const dateKey = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`; };
const statusName: Record<TournamentStatus, string> = { registration_open: 'নিবন্ধন চলছে', registration_closed: 'নিবন্ধন বন্ধ', ongoing: 'চলছে', completed: 'সম্পন্ন', cancelled: 'বাতিল' };
const formatName: Record<Format, string> = { singles: 'একক', doubles: 'ডাবলস' };
const bnNumber = (value: number) => new Intl.NumberFormat('bn-BD').format(value);

export default function TournamentPage({ isMainAdmin, userId, memberName, isDemo, notify }: { isMainAdmin: boolean; userId: string; memberName: string; isDemo: boolean; notify: (message: string) => void }) {
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [joining, setJoining] = useState<Tournament | null>(null);
  const [title, setTitle] = useState('');
  const [division, setDivision] = useState('Open');
  const [format, setFormat] = useState<Format>('singles');
  const [eventDate, setEventDate] = useState(dateKey);
  const [time, setTime] = useState('19:00');
  const [venue, setVenue] = useState('');
  const [maxEntries, setMaxEntries] = useState('');
  const [details, setDetails] = useState('');
  const [partnerId, setPartnerId] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (isDemo) {
      try { setTournaments(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as StoredTournament[]); } catch { setTournaments([]); }
      const localPlayers = readMembers().filter(member => member.status === 'active').map(member => ({ id: member.id, name: member.name }));
      setPlayers([{ id: userId, name: memberName }, ...localPlayers.filter(player => player.id !== userId)]);
      setLoading(false); return;
    }
    if (!supabase) { setTournaments([]); setLoading(false); return; }
    const { data, error } = await supabase.from('club_tournaments').select('id,title,division,format,tournament_date,starts_at,venue,max_entries,details,status').order('tournament_date', { ascending: true }).order('starts_at', { ascending: true });
    if (error) { setLoading(false); notify('Tournament database migration চালানো হয়েছে কি না দেখুন'); return; }
    const rows = data ?? [];
    const entryResult = rows.length ? await supabase.from('club_tournament_entries').select('id,tournament_id,player_id,partner_id').in('tournament_id', rows.map(row => row.id)) : { data: [], error: null };
    if (entryResult.error) { setLoading(false); notify(`খেলোয়াড়ের তালিকা লোড হয়নি: ${entryResult.error.message}`); return; }
    const profileResult = await supabase.from('profiles').select('id,full_name').eq('membership_status', 'active');
    const playerNames = new Map((profileResult.data ?? []).map(player => [player.id, player.full_name || 'সদস্য']));
    setPlayers((profileResult.data ?? []).map(player => ({ id: player.id, name: player.full_name || 'সদস্য' })));
    const allEntries = entryResult.data ?? [];
    setTournaments(rows.map(row => ({
      id: row.id, title: row.title, division: row.division, format: row.format as Format,
      date: row.tournament_date, startsAt: row.starts_at, venue: row.venue,
      maxEntries: row.max_entries, details: row.details, status: row.status as TournamentStatus,
      entries: allEntries.filter(entry => entry.tournament_id === row.id).map(entry => ({ id: entry.id, playerId: entry.player_id, playerName: playerNames.get(entry.player_id) ?? 'সদস্য', partnerId: entry.partner_id, partnerName: entry.partner_id ? playerNames.get(entry.partner_id) ?? 'সদস্য' : null })),
    })));
    setLoading(false);
  }, [isDemo, memberName, notify, userId]);

  useEffect(() => { void load(); const timer = window.setInterval(() => void load(), 30000); return () => window.clearInterval(timer); }, [load]);

  const sorted = useMemo(() => [...tournaments].sort((a,b) => {
    const aPast = a.status === 'completed' || a.status === 'cancelled'; const bPast = b.status === 'completed' || b.status === 'cancelled';
    return Number(aPast) - Number(bPast) || a.date.localeCompare(b.date) || a.startsAt.localeCompare(b.startsAt);
  }), [tournaments]);

  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true);
    const newEvent: Tournament = { id: crypto.randomUUID(), title: title.trim(), division: division.trim(), format, date: eventDate, startsAt: time, venue: venue.trim(), maxEntries: maxEntries ? Number(maxEntries) : null, details: details.trim(), status: 'registration_open', entries: [] };
    if (isDemo) {
      const current = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as Tournament[]; current.push(newEvent); localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
    } else if (supabase) {
      const { error } = await supabase.from('club_tournaments').insert({ title: newEvent.title, division: newEvent.division, format: newEvent.format, tournament_date: newEvent.date, starts_at: newEvent.startsAt, venue: newEvent.venue, max_entries: newEvent.maxEntries, details: newEvent.details, status: 'registration_open', created_by: userId });
      if (error) { setBusy(false); notify(`Tournament তৈরি হয়নি: ${error.message}`); return; }
    }
    setTitle(''); setDetails(''); setShowCreate(false); setBusy(false); notify('Tournament তৈরি হয়েছে; সদস্যরা এখন নিবন্ধন করতে পারবেন'); await load();
  };

  const join = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!joining) return; setBusy(true);
    if (joining.maxEntries && joining.entries.length >= joining.maxEntries) { setBusy(false); notify('এই tournament-এর সব স্থান পূর্ণ হয়েছে'); return; }
    if (joining.format === 'doubles' && !partnerId) { setBusy(false); notify('ডাবলসের জন্য একজন partner নির্বাচন করুন'); return; }
    if (isDemo) {
      const current = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as Tournament[];
      const eventRow = current.find(item => item.id === joining.id);
      const partner = players.find(player => player.id === partnerId);
      eventRow?.entries.push({ id: crypto.randomUUID(), playerId: userId, playerName: memberName, partnerId: joining.format === 'doubles' ? partnerId : null, partnerName: joining.format === 'doubles' ? partner?.name ?? null : null });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
    } else if (supabase) {
      const { error } = await supabase.from('club_tournament_entries').insert({ tournament_id: joining.id, player_id: userId, partner_id: joining.format === 'doubles' ? partnerId : null });
      if (error) { setBusy(false); notify(error.code === '23505' ? 'আপনি ইতিমধ্যে এই tournament-এ নাম দিয়েছেন' : `নিবন্ধন হয়নি: ${error.message}`); return; }
    }
    setJoining(null); setPartnerId(''); setBusy(false); notify('Tournament-এ আপনার নিবন্ধন সম্পন্ন হয়েছে'); await load();
  };

  const withdraw = async (event: Tournament, entry: Entry) => {
    if (isDemo) {
      const current = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as Tournament[];
      const item = current.find(row => row.id === event.id); if (item) item.entries = item.entries.filter(row => row.id !== entry.id);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
    } else if (supabase) {
      const { error } = await supabase.from('club_tournament_entries').delete().eq('id', entry.id);
      if (error) { notify(`নিবন্ধন বাতিল হয়নি: ${error.message}`); return; }
    }
    notify('Tournament নিবন্ধন বাতিল হয়েছে'); await load();
  };

  const changeStatus = async (event: Tournament, status: TournamentStatus) => {
    if (isDemo) {
      const current = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as Tournament[];
      const item = current.find(row => row.id === event.id); if (item) item.status = status;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
    } else if (supabase) {
      const { error } = await supabase.from('club_tournaments').update({ status }).eq('id', event.id);
      if (error) { notify(`Tournament status বদলায়নি: ${error.message}`); return; }
    }
    await load(); notify('Tournament-এর অবস্থা আপডেট হয়েছে');
  };

  const dateText = (value: string) => new Intl.DateTimeFormat('bn-BD', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${value}T12:00:00`));
  const timeText = (value: string) => new Intl.DateTimeFormat('bn-BD', { hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(`2000-01-01T${value.slice(0,5)}:00`));

  return <div className="management-page tournament-page">
    <section className="management-intro"><div><div className="eyebrow"><span className="eyebrow-line"/> GDFA COURT · TOURNAMENTS</div><h1>টুর্নামেন্ট</h1><p>ইভেন্ট তৈরি করুন, খেলোয়াড় নিবন্ধন করুন এবং সময়সূচি এক জায়গায় রাখুন।</p></div>{isMainAdmin && <button className="primary-button" onClick={()=>setShowCreate(true)}><Plus size={17}/> Tournament তৈরি</button>}</section>
    <section className="tournament-hero"><div className="tournament-hero-glow"/><div className="tournament-hero-copy"><span><Trophy size={15}/> GDFA CLUB SERIES</span><h2>কোর্টে প্রতিযোগিতা,<br/><em>কমিউনিটিতে উদযাপন।</em></h2><p>আসন্ন ইভেন্ট দেখুন, নিজের নাম লিখুন, আর doubles হলে partner-সহ খেলুন।</p></div><div className="tournament-cup" aria-hidden="true"><Trophy size={78}/><i/><i/><i/></div></section>
    <div className="tournament-section-heading"><div><span className="panel-eyebrow">ইভেন্ট ক্যালেন্ডার</span><h2>সব টুর্নামেন্ট <small>{bnNumber(tournaments.length)}টি</small></h2></div><span className="tournament-access"><Users size={14}/> {isMainAdmin?'মেইন অ্যাডমিন পরিচালনা':'সদস্য নিবন্ধন খোলা'}</span></div>
    {isDemo && <div className="tournament-demo-note">ডেমো মোডে টুর্নামেন্টের তথ্য শুধু এই ব্রাউজারে থাকবে।</div>}
    {loading ? <div className="tournament-empty">টুর্নামেন্ট লোড হচ্ছে…</div> : !sorted.length ? <div className="tournament-empty"><Trophy size={25}/><b>এখনো কোনো টুর্নামেন্ট তৈরি হয়নি</b><span>আসন্ন প্রতিযোগিতার তারিখ, বিভাগ ও venue যোগ হলে এখানে দেখা যাবে।</span>{isMainAdmin&&<button className="primary-button" onClick={()=>setShowCreate(true)}><Plus size={15}/> প্রথম টুর্নামেন্ট তৈরি করুন</button>}</div> : <div className="tournament-grid">{sorted.map((event,index)=>{
      const ownEntry = event.entries.find(entry=>entry.playerId===userId);
      const full = Boolean(event.maxEntries && event.entries.length>=event.maxEntries);
      return <motion.article className="tournament-card" key={event.id} initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:index*.04}}>
        <div className="tournament-card-art"><span className={`tournament-status status-${event.status}`}>{statusName[event.status]}</span><div className="tournament-card-shuttle"><Trophy size={39}/></div><span className="tournament-art-index">GDFA · {String(index+1).padStart(2,'0')}</span></div>
        <div className="tournament-card-body"><div className="tournament-tags"><span>{event.division}</span><span>{formatName[event.format]}</span></div><h3>{event.title}</h3><div className="tournament-meta"><span><CalendarDays size={15}/>{dateText(event.date)}</span><span><Clock3 size={15}/>{timeText(event.startsAt)}</span><span><MapPin size={15}/>{event.venue}</span></div>{event.details&&<p className="tournament-details">{event.details}</p>}
          <div className="tournament-roster-head"><span><Users size={15}/> খেলোয়াড় তালিকা</span><b>{bnNumber(event.entries.length)}{event.maxEntries?` / ${bnNumber(event.maxEntries)}`:''}</b></div>
          {event.entries.length ? <div className="tournament-roster">{event.entries.map(entry=><div className="tournament-player" key={entry.id}><span>{entry.playerName.slice(0,1)}</span><div><b>{entry.playerName}</b><small>{entry.partnerName?`Partner: ${entry.partnerName}`:'একক খেলোয়াড়'}</small></div>{(entry.playerId===userId||isMainAdmin)&&<button onClick={()=>void withdraw(event,entry)} title={entry.playerId===userId?'নিজের নিবন্ধন বাতিল':'খেলোয়াড়ের নিবন্ধন সরান'}><X size={14}/></button>}</div>)}</div> : <p className="tournament-no-players">এখনো কেউ নিবন্ধন করেননি।</p>}
          <div className="tournament-card-actions">{event.status==='registration_open'&&!ownEntry&&<button className="primary-button" disabled={full} onClick={()=>{setJoining(event);setPartnerId('')}}><UserPlus size={15}/>{full?'স্থান পূর্ণ':'অংশ নিন'}</button>}{ownEntry&&<span className="tournament-joined"><Check size={15}/> আপনি নিবন্ধিত</span>}{isMainAdmin&&<select aria-label="টুর্নামেন্টের অবস্থা" value={event.status} onChange={e=>void changeStatus(event,e.target.value as TournamentStatus)}>{Object.entries(statusName).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select>}</div>
        </div>
      </motion.article>;
    })}</div>}
    <div className="tournament-rules"><Trophy size={17}/><span><b>অংশগ্রহণের নিয়ম</b><small>সক্রিয় সদস্যরা নিবন্ধন চলাকালে নাম দিতে পারবেন। প্রতি সদস্য একটি এন্ট্রি দিতে পারবেন; ডাবলসের ক্ষেত্রে একজন সক্রিয় partner বেছে নিন।</small></span></div>

    <AnimatePresence>{showCreate&&<motion.div className="modal-backdrop" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} onMouseDown={event=>{if(event.target===event.currentTarget)setShowCreate(false)}}><motion.section className="request-modal tournament-modal" initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} exit={{opacity:0,y:8}}><div className="modal-head"><div><span className="panel-eyebrow">নতুন প্রতিযোগিতা</span><h3>Tournament তৈরি করুন</h3></div><button className="icon-button" aria-label="বন্ধ করুন" onClick={()=>setShowCreate(false)}><X size={19}/></button></div><form onSubmit={event=>void create(event)}><div className="modal-fields"><label>টুর্নামেন্টের নাম<input required minLength={3} maxLength={120} placeholder="যেমন: GDFA Badminton Open" value={title} onChange={e=>setTitle(e.target.value)}/></label><div className="field-row"><label>বিভাগ<input required maxLength={80} placeholder="যেমন: Open / Under-18" value={division} onChange={e=>setDivision(e.target.value)}/></label><label>খেলার ধরন<select value={format} onChange={e=>setFormat(e.target.value as Format)}><option value="singles">একক (Singles)</option><option value="doubles">ডাবলস (Doubles)</option></select></label></div><div className="field-row"><label>তারিখ<input type="date" required min={dateKey()} value={eventDate} onChange={e=>setEventDate(e.target.value)}/></label><label>শুরুর সময়<input type="time" required value={time} onChange={e=>setTime(e.target.value)}/></label></div><label>খেলার venue<input required maxLength={140} placeholder="কোর্ট বা মাঠের নাম" value={venue} onChange={e=>setVenue(e.target.value)}/></label><label>সর্বোচ্চ এন্ট্রি (ঐচ্ছিক)<input type="number" min="2" max="256" placeholder="সীমা না থাকলে খালি রাখুন" value={maxEntries} onChange={e=>setMaxEntries(e.target.value)}/></label><label>নিয়ম বা বিস্তারিত (ঐচ্ছিক)<textarea rows={3} maxLength={600} value={details} onChange={e=>setDetails(e.target.value)} placeholder="পুরস্কার, নিয়ম, রিপোর্টিং সময়…"/></label></div><div className="modal-actions"><button type="button" className="cancel-button" onClick={()=>setShowCreate(false)}>বাতিল</button><button className="primary-button" disabled={busy}><Trophy size={15}/> তৈরি ও নিবন্ধন খুলুন</button></div></form></motion.section></motion.div>}</AnimatePresence>

    <AnimatePresence>{joining&&<motion.div className="modal-backdrop" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} onMouseDown={event=>{if(event.target===event.currentTarget)setJoining(null)}}><motion.section className="request-modal tournament-modal" initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} exit={{opacity:0,y:8}}><div className="modal-head"><div><span className="panel-eyebrow">{joining.division} · {formatName[joining.format]}</span><h3>খেলোয়াড় হিসেবে নাম লিখুন</h3></div><button className="icon-button" aria-label="বন্ধ করুন" onClick={()=>setJoining(null)}><X size={19}/></button></div><p className="modal-intro">আপনার নাম: <b>{memberName}</b>। {joining.format==='doubles'?'ডাবলসের জন্য সক্রিয় সদস্যদের মধ্যে partner নির্বাচন করুন।':'একক বিভাগে আপনার নিবন্ধন সরাসরি যোগ হবে।'}</p><form onSubmit={event=>void join(event)}>{joining.format==='doubles'&&<div className="modal-fields"><label>ডাবলস partner<select required value={partnerId} onChange={e=>setPartnerId(e.target.value)}><option value="">Partner নির্বাচন করুন</option>{players.filter(player=>player.id!==userId).map(player=><option key={player.id} value={player.id}>{player.name}</option>)}</select></label>{players.filter(player=>player.id!==userId).length===0&&<small className="tournament-no-partners">Partner হিসেবে বাছাই করার মতো অন্য সক্রিয় সদস্য নেই।</small>}</div>}<div className="modal-actions"><button type="button" className="cancel-button" onClick={()=>setJoining(null)}>বাতিল</button><button className="primary-button" disabled={busy|| (joining.format==='doubles'&&!players.some(player=>player.id===partnerId))}><Check size={15}/> নিবন্ধন নিশ্চিত করুন</button></div></form></motion.section></motion.div>}</AnimatePresence>
  </div>;
}
