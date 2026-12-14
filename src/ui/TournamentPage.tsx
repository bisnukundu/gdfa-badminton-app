import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CalendarDays, Check, Clock3, MapPin, Pencil, Plus, ShieldCheck, Shuffle, Trash2, Trophy, UserPlus, Users, Volume2, VolumeX, Wallet, X } from 'lucide-react';
import { supabase } from '../data/supabase';

type Format = 'singles' | 'doubles';
type TournamentStatus = 'registration_open' | 'registration_closed' | 'ongoing' | 'completed' | 'cancelled';
type PaymentStatus = 'pending' | 'paid' | 'rejected';
type Player = { id: string; name: string };
type Entry = { id: string; playerId: string; playerName: string; paymentStatus: PaymentStatus; paymentMethod: string | null; transactionReference: string | null };
type Pair = { number: number; side_a: string; side_b: string | null };
type Lottery = { drawn_at: string; pool_a: Player[]; pool_b: Player[]; pairs: Pair[] };
type Tournament = { id: string; title: string; division: string; format: Format; date: string; startsAt: string; venue: string; entryFee: number; maxEntries: number | null; details: string; status: TournamentStatus; entries: Entry[]; draw: Lottery | null };
type StoredTournament = Tournament;
type PayMethod = 'bKash' | 'নগদ' | 'রকেট';
const STORAGE_KEY = 'gdfa-tournaments-v1';
const dateKey = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`; };
const statusName: Record<TournamentStatus, string> = { registration_open: 'নিবন্ধন চলছে', registration_closed: 'নিবন্ধন বন্ধ', ongoing: 'চলছে', completed: 'সম্পন্ন', cancelled: 'বাতিল' };
const formatName: Record<Format, string> = { singles: 'একক', doubles: 'ডাবলস' };
const paymentStatusName: Record<PaymentStatus, string> = { pending: 'ফি যাচাই বাকি', paid: 'ফি পরিশোধিত', rejected: 'পেমেন্ট ফেরত' };
const bnNumber = (value: number) => new Intl.NumberFormat('bn-BD').format(value);
const taka = (value: number) => `৳${new Intl.NumberFormat('bn-BD').format(value)}`;
const wait = (duration: number) => new Promise(resolve => window.setTimeout(resolve, duration));

function playLotteryMusic(): () => void {
  const AudioContextClass = window.AudioContext;
  if (!AudioContextClass) return () => undefined;
  try {
    const context = new AudioContextClass();
    const start = context.currentTime + .03;
    const notes = [392, 523.25, 587.33, 659.25, 783.99, 659.25, 783.99, 880, 1046.5, 880, 1046.5, 1318.5, 1568];
    notes.forEach((frequency, index) => {
      const at = start + index * .24;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = index > 9 ? 'sine' : 'triangle';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(.0001, at);
      gain.gain.exponentialRampToValueAtTime(index > 9 ? .13 : .07, at + .025);
      gain.gain.exponentialRampToValueAtTime(.0001, at + .21);
      oscillator.connect(gain); gain.connect(context.destination);
      oscillator.start(at); oscillator.stop(at + .23);
    });
    const closeTimer = window.setTimeout(() => void context.close(), 3900);
    return () => { window.clearTimeout(closeTimer); void context.close(); };
  } catch { /* Audio is an optional flourish; the visual draw still works. */ return () => undefined; }
}

function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const random = new Uint32Array(1); crypto.getRandomValues(random);
    const j = random[0] % (i + 1); [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export default function TournamentPage({ isMainAdmin, userId, memberName, isDemo, notify }: { isMainAdmin: boolean; userId: string; memberName: string; isDemo: boolean; notify: (message: string) => void }) {
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [paymentTargets, setPaymentTargets] = useState({ bkash_number: '', nagad_number: '', rocket_number: '' });
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Tournament | null>(null);
  const [joining, setJoining] = useState<Tournament | null>(null);
  const [drawing, setDrawing] = useState<Tournament | null>(null);
  const [spinIndex, setSpinIndex] = useState(0);
  const [soundOn, setSoundOn] = useState(true);
  const stopMusic = useRef<(() => void) | null>(null);
  const [title, setTitle] = useState('');
  const [division, setDivision] = useState('Open');
  const [format, setFormat] = useState<Format>('doubles');
  const [eventDate, setEventDate] = useState(dateKey);
  const [time, setTime] = useState('19:00');
  const [venue, setVenue] = useState('');
  const [entryFee, setEntryFee] = useState('');
  const [maxEntries, setMaxEntries] = useState('');
  const [details, setDetails] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PayMethod>('bKash');
  const [transactionReference, setTransactionReference] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (isDemo) {
      try { setTournaments((JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as StoredTournament[]).map(event=>({...event,entryFee:event.entryFee??0,draw:event.draw??null,entries:(event.entries??[]).map(entry=>({...entry,paymentStatus:entry.paymentStatus??'pending',paymentMethod:entry.paymentMethod??null,transactionReference:entry.transactionReference??null}))}))); } catch { setTournaments([]); }
      setLoading(false); return;
    }
    if (!supabase) { setTournaments([]); setLoading(false); return; }
    const { data, error } = await supabase.from('club_tournaments').select('id,title,division,format,tournament_date,starts_at,venue,entry_fee,max_entries,details,status').order('tournament_date', { ascending: true }).order('starts_at', { ascending: true });
    if (error) { setLoading(false); notify(`টুর্নামেন্ট লোড হয়নি: ${error.message}. নতুন migration চালানো হয়েছে কি না দেখুন।`); return; }
    const rows = data ?? [];
    const allEntriesResult = rows.length ? await supabase.from('club_tournament_entries').select('id,tournament_id,player_id,payment_status').in('tournament_id', rows.map(row => row.id)) : { data: [], error: null };
    if (allEntriesResult.error) { setLoading(false); notify(`খেলোয়াড়ের তালিকা লোড হয়নি: ${allEntriesResult.error.message}`); return; }
    const entryRows = allEntriesResult.data ?? [];
    const entryIds = entryRows.map(entry => entry.id);
    const [profileResult, paymentResult, settingResult, draws] = await Promise.all([
      supabase.from('profiles').select('id,full_name').eq('membership_status', 'active'),
      entryIds.length ? supabase.from('club_tournament_payments').select('entry_id,member_id,payment_method,transaction_reference,status').in('entry_id', entryIds) : Promise.resolve({ data: [], error: null }),
      supabase.from('club_settings').select('bkash_number,nagad_number,rocket_number').eq('id', true).maybeSingle(),
      Promise.all(rows.map(async row => {
        const { data: draw } = await supabase!.rpc('get_tournament_lottery', { p_tournament_id: row.id });
        return [row.id, draw as Lottery | null] as const;
      })),
    ]);
    if (profileResult.error) notify(`সদস্যের নাম লোড হয়নি: ${profileResult.error.message}`);
    if (settingResult.data) setPaymentTargets(settingResult.data);
    const playerNames = new Map((profileResult.data ?? []).map(player => [player.id, player.full_name || 'সদস্য']));
    const payments = new Map((paymentResult.data ?? []).map(payment => [payment.entry_id, payment]));
    const drawsByTournament = new Map(draws);
    setTournaments(rows.map(row => ({
      id: row.id, title: row.title, division: row.division, format: row.format as Format,
      date: row.tournament_date, startsAt: row.starts_at, venue: row.venue, entryFee: row.entry_fee,
      maxEntries: row.max_entries, details: row.details, status: row.status as TournamentStatus,
      draw: drawsByTournament.get(row.id) ?? null,
      entries: entryRows.filter(entry => entry.tournament_id === row.id).map(entry => {
        const privatePayment = payments.get(entry.id);
        return { id: entry.id, playerId: entry.player_id, playerName: playerNames.get(entry.player_id) ?? 'সদস্য', paymentStatus: entry.payment_status as PaymentStatus, paymentMethod: privatePayment?.payment_method ?? null, transactionReference: privatePayment?.transaction_reference ?? null };
      }),
    })));
    setLoading(false);
  }, [isDemo, memberName, notify, userId]);

  useEffect(() => { void load(); const timer = window.setInterval(() => void load(), 30000); return () => window.clearInterval(timer); }, [load]);
  useEffect(() => { if (!drawing) return; const timer = window.setInterval(() => setSpinIndex(value => value + 1), 85); return () => window.clearInterval(timer); }, [drawing]);

  const sorted = useMemo(() => [...tournaments].sort((a,b) => {
    const aPast = a.status === 'completed' || a.status === 'cancelled'; const bPast = b.status === 'completed' || b.status === 'cancelled';
    return Number(aPast) - Number(bPast) || a.date.localeCompare(b.date) || a.startsAt.localeCompare(b.startsAt);
  }), [tournaments]);

  const resetForm = () => { setTitle(''); setDivision('Open'); setFormat('doubles'); setEventDate(dateKey()); setTime('19:00'); setVenue(''); setEntryFee(''); setMaxEntries(''); setDetails(''); setEditing(null); };
  const openEdit = (event: Tournament) => { setEditing(event); setTitle(event.title); setDivision(event.division); setFormat(event.format); setEventDate(event.date); setTime(event.startsAt.slice(0,5)); setVenue(event.venue); setEntryFee(String(event.entryFee)); setMaxEntries(event.maxEntries ? String(event.maxEntries) : ''); setDetails(event.details); setShowForm(true); };

  const saveTournament = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true);
    const values = { title: title.trim(), division: division.trim(), format, tournament_date: eventDate, starts_at: time, venue: venue.trim(), entry_fee: Number(entryFee) || 0, max_entries: maxEntries ? Number(maxEntries) : null, details: details.trim() };
    if (isDemo) {
      const current = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as Tournament[];
      if (editing) {
        const row = current.find(item => item.id === editing.id);
        if (row) Object.assign(row, { title: values.title, division: values.division, format, date: eventDate, startsAt: time, venue: values.venue, entryFee: values.entry_fee, maxEntries: values.max_entries, details: values.details });
      } else current.push({ id: crypto.randomUUID(), title: values.title, division: values.division, format, date: eventDate, startsAt: time, venue: values.venue, entryFee: values.entry_fee, maxEntries: values.max_entries, details: values.details, status: 'registration_open', entries: [], draw: null });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
    } else if (supabase && editing) {
      const { error } = await supabase.from('club_tournaments').update(values).eq('id', editing.id);
      if (error) { setBusy(false); notify(`Tournament সম্পাদনা হয়নি: ${error.message}`); return; }
    } else if (supabase) {
      const { error } = await supabase.from('club_tournaments').insert({ ...values, status: 'registration_open', created_by: userId });
      if (error) { setBusy(false); notify(`Tournament তৈরি হয়নি: ${error.message}`); return; }
    }
    const wasEdit = Boolean(editing); setBusy(false); setShowForm(false); resetForm(); await load(); notify(wasEdit ? 'Tournament আপডেট হয়েছে' : 'Tournament তৈরি হয়েছে; সদস্যরা fee দিয়ে নিবন্ধন করতে পারবেন');
  };

  const deleteTournament = async (event: Tournament) => {
    if (!window.confirm(`“${event.title}” tournament এবং এর registration/draw মুছে ফেলবেন?`)) return;
    if (isDemo) {
      const current = (JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as Tournament[]).filter(item => item.id !== event.id); localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
    } else if (supabase) {
      const { error } = await supabase.from('club_tournaments').delete().eq('id', event.id);
      if (error) { notify(`Tournament মুছে ফেলা যায়নি: ${error.message}`); return; }
    }
    await load(); notify('Tournament মুছে ফেলা হয়েছে');
  };

  const changeStatus = async (event: Tournament, status: TournamentStatus) => {
    if (isDemo) {
      const current = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as Tournament[]; const row = current.find(item => item.id === event.id); if (row) row.status = status; localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
    } else if (supabase) {
      const { error } = await supabase.from('club_tournaments').update({ status }).eq('id', event.id);
      if (error) { notify(`Tournament status বদলায়নি: ${error.message}`); return; }
    }
    await load(); notify(status === 'registration_closed' ? 'নিবন্ধন বন্ধ হয়েছে; paid player যাচাই করে তারপর lottery চালান' : 'Tournament-এর অবস্থা আপডেট হয়েছে');
  };

  const join = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault(); if (!joining) return; setBusy(true);
    if (joining.entryFee > 0 && transactionReference.trim().length < 4) { setBusy(false); notify('পেমেন্টের transaction reference দিন'); return; }
    if (isDemo) {
      const current = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as Tournament[]; const row = current.find(item => item.id === joining.id);
      row?.entries.push({ id: crypto.randomUUID(), playerId: userId, playerName: memberName, paymentStatus: joining.entryFee ? 'pending' : 'paid', paymentMethod: joining.entryFee ? paymentMethod : null, transactionReference: joining.entryFee ? transactionReference.trim() : null });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
    } else if (supabase) {
      const { error } = await supabase.rpc('register_for_tournament', { p_tournament_id: joining.id, p_payment_method: joining.entryFee ? paymentMethod : null, p_transaction_reference: joining.entryFee ? transactionReference.trim() : null });
      if (error) { setBusy(false); notify(`নিবন্ধন হয়নি: ${error.message}`); return; }
    }
    setJoining(null); setTransactionReference(''); setBusy(false); await load(); notify(joining.entryFee ? 'পেমেন্টের তথ্য জমা হয়েছে; Main Admin যাচাই করলে lottery-তে যোগ হবে' : 'ফ্রি tournament-এ আপনার নাম যোগ হয়েছে');
  };

  const decidePayment = async (event: Tournament, entry: Entry, approve: boolean) => {
    if (isDemo) {
      const current = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as Tournament[]; const row = current.find(item => item.id === event.id); const target = row?.entries.find(item => item.id === entry.id); if (target) target.paymentStatus = approve ? 'paid' : 'rejected'; localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
    } else if (supabase) {
      const { error } = await supabase.rpc('decide_tournament_payment', { p_entry_id: entry.id, p_approve: approve });
      if (error) { notify(`ফি যাচাই হয়নি: ${error.message}`); return; }
    }
    await load(); notify(approve ? 'Tournament fee যাচাই করে paid করা হয়েছে' : 'পেমেন্ট যাচাই হয়নি; সদস্য আবার জমা দিতে পারবেন');
  };

  const withdraw = async (event: Tournament, entry: Entry) => {
    if (isDemo) {
      const current = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as Tournament[]; const item = current.find(row => row.id === event.id); if (item) item.entries = item.entries.filter(row => row.id !== entry.id); localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
    } else if (supabase) {
      const { error } = await supabase.from('club_tournament_entries').delete().eq('id', entry.id);
      if (error) { notify(`নিবন্ধন বাতিল হয়নি: ${error.message}`); return; }
    }
    await load(); notify('Tournament নিবন্ধন বাতিল হয়েছে');
  };

  const runLottery = async (event: Tournament) => {
    if (event.status !== 'registration_closed' || event.draw || event.entries.filter(entry => entry.paymentStatus === 'paid').length < 2) { notify('নিবন্ধন বন্ধ করুন এবং অন্তত দুইজন paid player নিশ্চিত করুন'); return; }
    setDrawing(event); setSpinIndex(0); if (soundOn) stopMusic.current = playLotteryMusic();
    const startedAt = Date.now();
    let lotteryError = '';
    if (isDemo) {
      const paid = shuffle(event.entries.filter(entry => entry.paymentStatus === 'paid'));
      const poolA = paid.filter((_,index)=>index%2===0).map(entry=>({id:entry.id,name:entry.playerName}));
      const poolB = paid.filter((_,index)=>index%2===1).map(entry=>({id:entry.id,name:entry.playerName}));
      const pairs = Array.from({length:Math.max(poolA.length,poolB.length)},(_,index)=>({number:index+1,side_a:poolA[index]?.name??'',side_b:poolB[index]?.name??null}));
      const current = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as Tournament[]; const row = current.find(item=>item.id===event.id);
      if (row) { row.draw = {drawn_at:new Date().toISOString(),pool_a:poolA,pool_b:poolB,pairs}; localStorage.setItem(STORAGE_KEY,JSON.stringify(current)); }
    } else if (supabase) {
      const { error } = await supabase.rpc('draw_tournament_lottery', { p_tournament_id: event.id });
      if (error) lotteryError = error.message;
    }
    await wait(Math.max(0, 4200 - (Date.now()-startedAt)));
    setDrawing(null); stopMusic.current = null;
    if (lotteryError) { notify(`Lottery সম্পন্ন হয়নি: ${lotteryError}`); return; }
    await load(); notify('Lottery সম্পন্ন—দুই লিস্ট থেকে random pair তৈরি হয়েছে');
  };

  const dateText = (value: string) => new Intl.DateTimeFormat('bn-BD', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${value}T12:00:00`));
  const timeText = (value: string) => new Intl.DateTimeFormat('bn-BD', { hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(`2000-01-01T${value.slice(0,5)}:00`));
  const paidCount = (event: Tournament) => event.entries.filter(entry=>entry.paymentStatus==='paid').length;
  const activeCount = (event: Tournament) => event.entries.filter(entry=>entry.paymentStatus!=='rejected').length;
  const spinningNames = drawing?.entries.filter(entry=>entry.paymentStatus==='paid').map(entry=>entry.playerName) ?? [];

  return <div className="management-page tournament-page">
    <section className="management-intro"><div><div className="eyebrow"><span className="eyebrow-line"/> GDFA COURT · TOURNAMENTS</div><h1>টুর্নামেন্ট</h1><p>ইভেন্ট, entry fee, খেলোয়াড়ের পেমেন্ট ও স্বচ্ছ lottery draw এক জায়গায়।</p></div>{isMainAdmin && <button className="primary-button" onClick={()=>{resetForm();setShowForm(true)}}><Plus size={17}/> Tournament তৈরি</button>}</section>
    <section className="tournament-hero"><div className="tournament-hero-glow"/><div className="tournament-hero-copy"><span><Trophy size={15}/> GDFA CLUB SERIES</span><h2>কোর্টে প্রতিযোগিতা,<br/><em>সবার জন্য সমান সুযোগ।</em></h2><p>Fee জমা দিয়ে নিবন্ধন করুন। Main Admin যাচাইয়ের পর লটারি দুই লিস্ট থেকে pair তৈরি করবে।</p></div><div className="tournament-cup" aria-hidden="true"><Trophy size={78}/><i/><i/><i/></div></section>
    <div className="tournament-section-heading"><div><span className="panel-eyebrow">ইভেন্ট ক্যালেন্ডার</span><h2>সব টুর্নামেন্ট <small>{bnNumber(tournaments.length)}টি</small></h2></div><span className="tournament-access"><Users size={14}/> {isMainAdmin?'শুধু Main Admin পরিচালনা':'সদস্য নিবন্ধন ও roster'}</span></div>
    {isDemo && <div className="tournament-demo-note">ডেমো মোডে tournament, payment verification ও lottery শুধু এই browser-এ থাকবে।</div>}
    {loading ? <div className="tournament-empty">টুর্নামেন্ট লোড হচ্ছে…</div> : !sorted.length ? <div className="tournament-empty"><Trophy size={25}/><b>এখনো কোনো টুর্নামেন্ট তৈরি হয়নি</b><span>আসন্ন প্রতিযোগিতার তারিখ, entry fee ও বিভাগ যোগ হলে এখানে দেখা যাবে।</span>{isMainAdmin&&<button className="primary-button" onClick={()=>{resetForm();setShowForm(true)}}><Plus size={15}/> প্রথম টুর্নামেন্ট তৈরি করুন</button>}</div> : <div className="tournament-grid">{sorted.map((event,index)=>{
      const ownEntry = event.entries.find(entry=>entry.playerId===userId);
      const full = Boolean(event.maxEntries && activeCount(event)>=event.maxEntries);
      const noDrawYet = !event.draw;
      return <motion.article className="tournament-card" key={event.id} initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:index*.04}}>
        <div className="tournament-card-art"><span className={`tournament-status status-${event.status}`}>{statusName[event.status]}</span><div className="tournament-card-shuttle"><Trophy size={39}/></div><span className="tournament-art-index">GDFA · {String(index+1).padStart(2,'0')}</span></div>
        <div className="tournament-card-body"><div className="tournament-tags"><span>{event.division}</span><span>{formatName[event.format]}</span><span className="tournament-fee-tag">{event.entryFee?taka(event.entryFee):'ফ্রি'}</span></div><h3>{event.title}</h3><div className="tournament-meta"><span><CalendarDays size={15}/>{dateText(event.date)}</span><span><Clock3 size={15}/>{timeText(event.startsAt)}</span><span><MapPin size={15}/>{event.venue}</span></div>{event.details&&<p className="tournament-details">{event.details}</p>}
          <div className="tournament-roster-head"><span><Users size={15}/> খেলোয়াড় ও fee যাচাই</span><b>{bnNumber(event.entries.length)} জন · {bnNumber(paidCount(event))} paid</b></div>
          {event.entries.length ? <div className="tournament-roster">{event.entries.map(entry=><div className="tournament-player tournament-entry" key={entry.id}><span>{entry.playerName.slice(0,1)}</span><div><b>{entry.playerName}</b><small className={`entry-pay-state ${entry.paymentStatus}`}>{paymentStatusName[entry.paymentStatus]}{entry.playerId===userId&&entry.transactionReference?` · ${entry.paymentMethod} · ${entry.transactionReference}`:''}</small>{isMainAdmin&&entry.transactionReference&&<small className="admin-payment-reference">{entry.paymentMethod} · Ref: {entry.transactionReference}</small>}</div>{isMainAdmin&&entry.paymentStatus==='pending'&&<div className="entry-review"><button title="পেমেন্ট গ্রহণ" onClick={()=>void decidePayment(event,entry,true)}><Check size={14}/></button><button title="পেমেন্ট বাতিল" onClick={()=>void decidePayment(event,entry,false)}><X size={14}/></button></div>}{isMainAdmin&&noDrawYet&&<button className="entry-remove" title="নিবন্ধন সরান" onClick={()=>void withdraw(event,entry)}><Trash2 size={13}/></button>}{entry.playerId===userId&&event.status==='registration_open'&&<button className="entry-remove" title="নিজের নিবন্ধন বাতিল" onClick={()=>void withdraw(event,entry)}><X size={14}/></button>}</div>)}</div> : <p className="tournament-no-players">এখনো কেউ নিবন্ধন করেননি।</p>}
          <div className="tournament-card-actions">{event.status==='registration_open'&&(!ownEntry||ownEntry.paymentStatus==='rejected')&&<button className="primary-button" disabled={full} onClick={()=>{setJoining(event);setPaymentMethod('bKash');setTransactionReference('')}}><UserPlus size={15}/>{full?'স্থান পূর্ণ':ownEntry?'আবার পেমেন্ট দিন':'Fee দিয়ে নিবন্ধন'}</button>}{ownEntry&&ownEntry.paymentStatus!=='rejected'&&<span className="tournament-joined"><Check size={15}/>{ownEntry.paymentStatus==='paid'?'নাম ও fee নিশ্চিত':'Payment যাচাই হচ্ছে'}</span>}
            {isMainAdmin&&<div className="tournament-admin-tools"><select aria-label="টুর্নামেন্টের অবস্থা" value={event.status} onChange={e=>void changeStatus(event,e.target.value as TournamentStatus)}>{Object.entries(statusName).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select><button title="টুর্নামেন্ট সম্পাদনা" onClick={()=>openEdit(event)}><Pencil size={14}/></button><button className="delete-event-button" title="টুর্নামেন্ট মুছুন" onClick={()=>void deleteTournament(event)}><Trash2 size={14}/></button></div>}
          </div>
          {event.status==='registration_closed'&&isMainAdmin&&noDrawYet&&<button className="lottery-start" disabled={paidCount(event)<2} onClick={()=>void runLottery(event)}><Shuffle size={16}/> লটারি চালান · {bnNumber(paidCount(event))} জন paid{paidCount(event)<2?' · অন্তত ২ জন লাগবে':''}</button>}
          {event.draw&&<section className="lottery-results"><div className="lottery-results-heading"><div><span className="panel-eyebrow">স্বচ্ছ ও সংরক্ষিত ড্র</span><h4>{event.format==='doubles'?'লটারি জুটি':'প্রথম রাউন্ডের ম্যাচ'}</h4></div><span className="lottery-seal"><ShieldCheck size={14}/> Final</span></div><div className="lottery-pools"><div><b>লিস্ট A</b>{event.draw.pool_a.map((player,index)=><span key={`${player.id}-${index}`}>{player.name}</span>)}</div><div><b>লিস্ট B</b>{event.draw.pool_b.map((player,index)=><span key={`${player.id}-${index}`}>{player.name}</span>)}</div></div><div className="lottery-pairs">{event.draw.pairs.map(pair=><div key={pair.number}><small>Pair {bnNumber(pair.number)}</small><b>{pair.side_a}{pair.side_b?` + ${pair.side_b}`:' · BYE'}</b></div>)}</div><small className="lottery-time">ড্র: {new Date(event.draw.drawn_at).toLocaleString('bn-BD',{dateStyle:'medium',timeStyle:'short'})}</small></section>}
          {!event.draw&&isMainAdmin&&event.status==='registration_closed'&&<p className="lottery-admin-hint">নিবন্ধন বন্ধ হওয়ার পর pending fee যাচাই করুন। শুধু paid খেলোয়াড়ই draw-তে ঢুকবেন।</p>}
        </div>
      </motion.article>;
    })}</div>}
    <div className="tournament-rules"><Trophy size={17}/><span><b>পেমেন্ট ও লটারির নিয়ম</b><small>প্রত্যেকে নিজের নামে fee পাঠিয়ে reference জমা দেবেন। Main Admin যাচাই করে paid করবেন। Registration বন্ধ হলে paid খেলোয়াড়দের random দুই লিস্টে ভাগ করে cross-pair করা হবে; একই pairing আর বদলানো যাবে না।</small></span></div>

    <AnimatePresence>{showForm&&<motion.div className="modal-backdrop" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} onMouseDown={event=>{if(event.target===event.currentTarget){setShowForm(false);resetForm()}}}><motion.section className="request-modal tournament-modal" initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} exit={{opacity:0,y:8}}><div className="modal-head"><div><span className="panel-eyebrow">{editing?'ইভেন্ট আপডেট':'নতুন প্রতিযোগিতা'}</span><h3>{editing?'Tournament সম্পাদনা':'Tournament তৈরি করুন'}</h3></div><button className="icon-button" aria-label="বন্ধ করুন" onClick={()=>{setShowForm(false);resetForm()}}><X size={19}/></button></div><form onSubmit={event=>void saveTournament(event)}><div className="modal-fields"><label>টুর্নামেন্টের নাম<input required minLength={3} maxLength={120} placeholder="যেমন: GDFA Badminton Open" value={title} onChange={e=>setTitle(e.target.value)}/></label><div className="field-row"><label>বিভাগ<input required maxLength={80} placeholder="যেমন: Open / Under-18" value={division} onChange={e=>setDivision(e.target.value)}/></label><label>খেলার ধরন<select value={format} onChange={e=>setFormat(e.target.value as Format)}><option value="singles">একক (Singles)</option><option value="doubles">ডাবলস (Doubles)</option></select></label></div><div className="field-row"><label>তারিখ<input type="date" required min={dateKey()} value={eventDate} onChange={e=>setEventDate(e.target.value)}/></label><label>শুরুর সময়<input type="time" required value={time} onChange={e=>setTime(e.target.value)}/></label></div><label>খেলার venue<input required maxLength={140} placeholder="কোর্ট বা মাঠের নাম" value={venue} onChange={e=>setVenue(e.target.value)}/></label><div className="field-row"><label>প্রতি খেলোয়াড়ের tournament fee<input type="number" min="0" step="1" required placeholder="৳ ০ দিলে ফ্রি" value={entryFee} onChange={e=>setEntryFee(e.target.value)}/></label><label>সর্বোচ্চ খেলোয়াড় (ঐচ্ছিক)<input type="number" min="2" max="256" placeholder="সীমা না থাকলে খালি রাখুন" value={maxEntries} onChange={e=>setMaxEntries(e.target.value)}/></label></div><label>নিয়ম বা বিস্তারিত (ঐচ্ছিক)<textarea rows={3} maxLength={600} value={details} onChange={e=>setDetails(e.target.value)} placeholder="পুরস্কার, নিয়ম, রিপোর্টিং সময়…"/></label></div><div className="modal-actions"><button type="button" className="cancel-button" onClick={()=>{setShowForm(false);resetForm()}}>বাতিল</button><button className="primary-button" disabled={busy}><Trophy size={15}/>{editing?'পরিবর্তন সংরক্ষণ':'তৈরি ও নিবন্ধন খুলুন'}</button></div></form></motion.section></motion.div>}</AnimatePresence>

    <AnimatePresence>{joining&&<motion.div className="modal-backdrop" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} onMouseDown={event=>{if(event.target===event.currentTarget)setJoining(null)}}><motion.section className="request-modal tournament-modal" initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} exit={{opacity:0,y:8}}><div className="modal-head"><div><span className="panel-eyebrow">{joining.division} · {formatName[joining.format]}</span><h3>ফি দিয়ে খেলোয়াড় নিবন্ধন</h3></div><button className="icon-button" aria-label="বন্ধ করুন" onClick={()=>setJoining(null)}><X size={19}/></button></div><p className="modal-intro">আপনার নাম: <b>{memberName}</b> · Tournament fee: <b>{joining.entryFee?taka(joining.entryFee):'ফ্রি'}</b>. {joining.format==='doubles'?'Partner এখন নির্বাচন হবে না—নিবন্ধন বন্ধের পর lottery-তে জুটি তৈরি হবে।':'Paid player-দের lottery-তে প্রথম ম্যাচ জোড়া তৈরি হবে।'}</p>{joining.entryFee>0&&<form onSubmit={event=>void join(event)}><div className="modal-fields"><div className="tournament-payment-destinations"><button type="button" className={paymentMethod==='bKash'?'selected':''} onClick={()=>setPaymentMethod('bKash')}>bKash<small>{paymentTargets.bkash_number||'নম্বর সেট করা নেই'}</small></button><button type="button" className={paymentMethod==='নগদ'?'selected':''} onClick={()=>setPaymentMethod('নগদ')}>নগদ<small>{paymentTargets.nagad_number||'নম্বর সেট করা নেই'}</small></button><button type="button" className={paymentMethod==='রকেট'?'selected':''} onClick={()=>setPaymentMethod('রকেট')}>রকেট<small>{paymentTargets.rocket_number||'নম্বর সেট করা নেই'}</small></button></div><label>পেমেন্টের transaction reference<input required minLength={4} maxLength={100} value={transactionReference} onChange={e=>setTransactionReference(e.target.value)} placeholder="টাকা পাঠানোর পর পাওয়া Transaction ID"/></label><small className="tournament-payment-hint">আপনার payment reference Main Admin ছাড়া অন্য কেউ দেখতে পাবেন না। Fee পাঠানোর আগে উপরের নম্বরটি মিলিয়ে নিন।</small></div><div className="modal-actions"><button type="button" className="cancel-button" onClick={()=>setJoining(null)}>বাতিল</button><button className="primary-button" disabled={busy}><Wallet size={15}/> reference দিয়ে নিবন্ধন</button></div></form>}{joining.entryFee===0&&<div className="modal-actions"><button className="cancel-button" onClick={()=>setJoining(null)}>বাতিল</button><button className="primary-button" disabled={busy} onClick={()=>void join()}><Check size={15}/> ফ্রি নিবন্ধন নিশ্চিত</button></div>}</motion.section></motion.div>}</AnimatePresence>

    <AnimatePresence>{drawing&&<motion.div className="lottery-ceremony-backdrop" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}><motion.section className="lottery-ceremony" initial={{opacity:0,y:18,scale:.97}} animate={{opacity:1,y:0,scale:1}} exit={{opacity:0,y:10}}><div className="lottery-ceremony-sparks"><i/><i/><i/><i/><i/></div><span className="lottery-ceremony-kicker"><Shuffle size={16}/> GDFA RANDOM DRAW</span><h2>লটারি চলছে</h2><p>{drawing.title} · {soundOn?'♫ fanfare চলছে':'নাম random হচ্ছে'}</p><div className="lottery-spinner-pools"><div><small>লিস্ট A</small><motion.b key={`a-${spinIndex}`} initial={{opacity:0,y:14}} animate={{opacity:1,y:0}}>{spinningNames.length?spinningNames[spinIndex%spinningNames.length]:'খেলোয়াড়'}</motion.b></div><span className="lottery-cross">×</span><div><small>লিস্ট B</small><motion.b key={`b-${spinIndex}`} initial={{opacity:0,y:-14}} animate={{opacity:1,y:0}}>{spinningNames.length?spinningNames[(spinIndex*3+1)%spinningNames.length]:'খেলোয়াড়'}</motion.b></div></div><div className="lottery-progress"><i/></div><small className="lottery-fairness">{isDemo?'ডেমো লটারি randomভাবে ভাগ হচ্ছে…':'দুই লিস্ট server-side randomভাবে ভাগ হচ্ছে…'}</small><button className="lottery-sound-toggle" onClick={()=>setSoundOn(value=>{if(value){stopMusic.current?.();stopMusic.current=null;}else stopMusic.current=playLotteryMusic();return !value;})}>{soundOn?<Volume2 size={15}/>:<VolumeX size={15}/>} {soundOn?'শব্দ বন্ধ':'শব্দ চালু'}</button></motion.section></motion.div>}</AnimatePresence>
  </div>;
}
