import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { Session } from '@supabase/supabase-js';
import {
  ArrowDownLeft, ArrowUpRight, Bell, CalendarDays, ChevronDown, CircleDollarSign, Crown, Moon, Sun,
  ClipboardList, CreditCard, Feather, LayoutDashboard, LogOut, Menu, Plus, Settings, Trophy,
  ShieldCheck, Users, Wallet, X,
} from 'lucide-react';
import ExpensesPage from './ExpensesPage';
import MembersPage from './MembersPage';
import DuesPage from './DuesPage';
import AuthPage from './AuthPage';
import SettingsPage from './SettingsPage';
import PlaySchedule from './PlaySchedule';
import FinanceDetailsModal from './FinanceDetailsModal';
import TournamentPage from './TournamentPage';
import AdminTestDataPanel from './AdminTestDataPanel';
import { ClubProfile, isSupabaseConfigured, supabase } from '../data/supabase';
import type { AuthMode } from './AuthPage';

type Section = 'overview' | 'members' | 'dues' | 'expenses' | 'tournaments' | 'settings';

const navItems: { id: Section; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'ওভারভিউ', icon: LayoutDashboard },
  { id: 'members', label: 'সদস্যবৃন্দ', icon: Users },
  { id: 'dues', label: 'মাসিক চাঁদা', icon: CreditCard },
  { id: 'expenses', label: 'আয়-ব্যয়', icon: ClipboardList },
  { id: 'tournaments', label: 'টুর্নামেন্ট', icon: Trophy },
];

const taka = (value: number) => `৳${new Intl.NumberFormat('bn-BD').format(value)}`;
type FinanceTab = 'collection' | 'expenses' | 'balance';
type DashboardSummary = { active_members: number; paid_count: number; paid_total: number; due_count: number; pending_expenses: number; pending_dues: number; pending_members: number; monthly_fee: number; total_collected: number; approved_spend: number; fund_balance: number };
type Activity = { id: string; kind: 'income' | 'expense'; description: string; person: string; amount: number; status: string; happened_at: string };
const emptySummary: DashboardSummary = { active_members: 0, paid_count: 0, paid_total: 0, due_count: 0, pending_expenses: 0, pending_dues: 0, pending_members: 0, monthly_fee: 0, total_collected: 0, approved_spend: 0, fund_balance: 0 };

export default function App() {
  const [section, setSection] = useState<Section>('overview');
  const [mobileNav, setMobileNav] = useState(false);
  const [toast, setToast] = useState('');
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<ClubProfile | null>(null);
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured);
  const [profileError, setProfileError] = useState('');
  const [demoPreview, setDemoPreview] = useState(() => !isSupabaseConfigured && window.sessionStorage.getItem('gdfa-demo-preview') === 'true');
  const [summary, setSummary] = useState<DashboardSummary>(emptySummary);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [financeTab, setFinanceTab] = useState<FinanceTab | null>(null);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(() => window.localStorage.getItem('gdfa-dark-mode') === 'true');
  const monthStart = new Date(); monthStart.setDate(1);
  const monthKey = `${monthStart.getFullYear()}-${String(monthStart.getMonth() + 1).padStart(2, '0')}-01`;
  const monthLabel = new Intl.DateTimeFormat('bn-BD', { month: 'long', year: 'numeric' }).format(new Date());

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (active) { setSession(data.session); setAuthReady(true); }
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (active) { setSession(nextSession); setProfile(null); setProfileError(''); }
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!supabase || !session?.user.id) return;
    let active = true;
    supabase.from('profiles').select('*').eq('id', session.user.id).single().then(({ data, error }) => {
      if (!active) return;
      if (error) setProfileError(error.message); else setProfile(data as ClubProfile);
    });
    return () => { active = false; };
  }, [session]);

  useEffect(() => {
    if (!supabase || !session || profile?.membership_status !== 'active') return;
    let active = true;
    supabase.rpc('get_club_dashboard_summary', { p_month: monthKey }).then(({ data, error }) => {
      if (active && !error && data) setSummary(data as DashboardSummary);
      else if (active && error) announce('ড্যাশবোর্ডের হিসাব লোড হয়নি; SQL migration চালানো হয়েছে কি না দেখুন');
    });
    return () => { active = false; };
  }, [session, profile, monthKey]);

  useEffect(() => {
    if (!supabase || !session || profile?.membership_status !== 'active') return;
    let active = true;
    supabase.rpc('get_club_recent_activity', { p_limit: 5 }).then(({ data, error }) => {
      if (!active) return;
      if (error) { setActivity([]); announce('সাম্প্রতিক হিসাব লোড হয়নি; নতুন SQL migration চালান'); return; }
      setActivity((data ?? []) as Activity[]);
    });
    return () => { active = false; };
  }, [session, profile]);

  useEffect(() => { window.localStorage.setItem('gdfa-dark-mode', String(darkMode)); }, [darkMode]);

  const announce = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(''), 2600);
  };

  const refreshDashboardData = async () => {
    if (!supabase || !session) return;
    const [summaryResult, activityResult] = await Promise.all([
      supabase.rpc('get_club_dashboard_summary', { p_month: monthKey }),
      supabase.rpc('get_club_recent_activity', { p_limit: 5 }),
    ]);
    if (summaryResult.data) setSummary(summaryResult.data as DashboardSummary);
    if (activityResult.data) setActivity(activityResult.data as Activity[]);
  };

  const logout = async () => {
    if (supabase) await supabase.auth.signOut();
    else { window.sessionStorage.removeItem('gdfa-demo-preview'); setDemoPreview(false); window.history.replaceState({}, '', '/login'); }
  };

  const openDemoPreview = () => { window.sessionStorage.setItem('gdfa-demo-preview', 'true'); setDemoPreview(true); };
  const resetRoute = window.location.pathname === '/reset-password';
  if (isSupabaseConfigured && resetRoute) return <AuthPage initialMode={'reset' satisfies AuthMode} onDemoPreview={openDemoPreview} />;
  if (isSupabaseConfigured && !authReady) return <div className="auth-loading">GDFA Court <span>অ্যাকাউন্ট যাচাই হচ্ছে…</span></div>;
  if (isSupabaseConfigured && !session) return <AuthPage onDemoPreview={openDemoPreview} />;
  if (!isSupabaseConfigured && !demoPreview) return <AuthPage onDemoPreview={openDemoPreview} />;
  if (isSupabaseConfigured && session && !profile && !profileError) return <div className="auth-loading">GDFA Court <span>সদস্যপদ তথ্য লোড হচ্ছে…</span></div>;
  if (isSupabaseConfigured && profile?.membership_status !== 'active') return <div className="pending-access"><div className="brand-mark"><Feather size={22}/></div><h1>{profileError ? 'সদস্য প্রোফাইল পাওয়া যায়নি' : profile?.membership_status === 'inactive' ? 'সদস্যপদ নিষ্ক্রিয়' : 'অনুমোদনের অপেক্ষায়'}</h1><p>{profileError || 'নিবন্ধন সম্পন্ন হয়েছে। মেইন অ্যাডমিন সদস্যপদ অনুমোদন করলে ড্যাশবোর্ড ব্যবহার করতে পারবেন।'}</p><button className="cancel-button" onClick={logout}>লগ আউট</button></div>;

  const isMainAdmin = !isSupabaseConfigured || profile?.role === 'main_admin';
  const memberName = profile?.full_name || 'বিসনু কুণ্ডু';
  const memberInitial = memberName.slice(0, 1);
  const roleText = !isSupabaseConfigured ? 'ডেমো মেইন অ্যাডমিন' : isMainAdmin ? 'মেইন অ্যাডমিন' : profile?.role === 'admin' ? 'অ্যাডমিন' : 'সক্রিয় সদস্য';

  return (
    <div className={`app-shell ${darkMode ? 'dark-mode' : ''}`}>
      <aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
        <div className="brand-lockup">
          <div className="brand-wordmark"><img src="https://greaterdfa.com/images/logo-menubar.png" alt="GDFA — Greater Dinajpur Freelancer Association"/><small>BADMINTON CLUB</small></div>
          <button className="icon-button close-nav" aria-label="মেনু বন্ধ" onClick={() => setMobileNav(false)}><X size={19} /></button>
        </div>

        <div className="club-switcher">
          <div className="club-avatar">G</div>
          <div className="club-copy"><strong>Greater Dinajpur</strong><small>কমিউনিটি ক্লাব</small></div>
          <ChevronDown size={16} />
        </div>

        <div className="nav-caption">ক্লাব ম্যানেজমেন্ট</div>
        <nav className="main-nav" aria-label="প্রধান মেনু">
          {navItems.map(({ id, label, icon: Icon }) => (
            <button key={id} className={`nav-item ${section === id ? 'active' : ''}`} onClick={() => { setSection(id); setMobileNav(false); }}>
              <Icon size={18} strokeWidth={1.9} /><span>{label}</span>
              {id === 'expenses' && summary.pending_expenses > 0 && <i className="nav-count">{new Intl.NumberFormat('bn-BD').format(summary.pending_expenses)}</i>}
            </button>
          ))}
        </nav>

        <div className="nav-caption secondary-caption">অ্যাকাউন্ট</div>
        <nav className="main-nav">
          <button className={`nav-item ${section === 'settings' ? 'active' : ''}`} onClick={() => setSection('settings')}><Settings size={18} /><span>সেটিংস</span></button>
        </nav>

        <div className="sidebar-spacer" />
        <div className="sidebar-season"><div className="season-icon"><CalendarDays size={17} /></div><div><b>{monthLabel}</b><small>চলতি মাসের হিসাব</small></div><span className="live-dot" /></div>
        <button className="profile-button" onClick={() => setProfileMenuOpen(true)} aria-label="প্রোফাইল মেনু খুলুন">
          <div className="profile-avatar">{memberInitial}</div><div className="profile-copy"><b>{memberName}</b><small><ShieldCheck size={12} /> {roleText}</small></div><LogOut size={17} className="logout-icon" />
        </button>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button className="icon-button mobile-menu" aria-label="মেনু খুলুন" onClick={() => setMobileNav(true)}><Menu size={21} /></button>
          <div className="breadcrumbs"><span>GDFA Court</span><b>/</b><strong>{navItems.find(item => item.id === section)?.label ?? 'সেটিংস'}</strong></div>
          <div className="top-actions">
            <span className={`connection-badge ${isSupabaseConfigured ? 'connected' : 'demo'}`}>{isSupabaseConfigured ? 'LIVE DATA' : 'DEMO DATA'}</span>
            <span className="period-pill"><span className="period-dot" /> {monthLabel}</span>
            <button className="icon-button theme-toggle" aria-label={darkMode ? 'লাইট মোড চালু করুন' : 'ডার্ক মোড চালু করুন'} onClick={() => setDarkMode(value => !value)}>{darkMode ? <Sun size={18}/> : <Moon size={18}/>}</button>
            <button className="icon-button notification-button" aria-label="নোটিফিকেশন" onClick={() => announce('এখন কোনো নতুন নোটিফিকেশন নেই')}><Bell size={19} /></button>
            <button className="top-avatar top-avatar-button" aria-label="প্রোফাইল মেনু খুলুন" aria-haspopup="menu" aria-expanded={profileMenuOpen} onClick={() => setProfileMenuOpen(value => !value)}>{memberInitial}</button>
          </div>
        </header>

        <div className="page-content">
          <section className="welcome-row">
            <div>
              <div className="eyebrow"><span className="eyebrow-line" /> GDFA BADMINTON COMMUNITY</div>
              <h1>{section === 'overview' ? <>খেলার মাঠে <em>সবাই একসাথে।</em></> : (navItems.find(item => item.id === section)?.label ?? 'সেটিংস')}</h1>
              <p>{section === 'overview' ? 'সদস্যপদ, মাসিক চাঁদা ও ক্লাবের খরচ—সব এক জায়গায় রাখুন।' : section === 'tournaments' ? 'ইভেন্ট তৈরি করুন, খেলোয়াড় নিবন্ধন ও tournament-এর দিন ঠিক করুন।' : 'ক্লাবের সদস্য ও হিসাব সুশৃঙ্খলভাবে পরিচালনা করুন।'}</p>
            </div>
            {section !== 'expenses' && section !== 'tournaments' && <button className="primary-button" onClick={() => setSection('expenses')}><Plus size={18} /> নতুন অনুরোধ</button>}
          </section>

          {section === 'overview' ? <>
          <section className="hero-banner">
            <div className="hero-motion-bg" aria-hidden="true"><i className="hero-light hero-light-one"/><i className="hero-light hero-light-two"/><i className="hero-light hero-light-three"/><span className="hero-court-grid"/><span className="hero-shuttle-trail"><Feather size={28}/></span><span className="hero-rally-line"/></div>
            <div className="hero-copy">
              <span className="hero-kicker"><span className="sparkle">✳</span> একসাথে খেলি, একসাথে এগোই</span>
              <h2>কোর্টে প্রতিদিন,<br /><span>কমিউনিটিতে একসাথে।</span></h2>
              <p>আমাদের খেলাকে সচল রাখে সবার ছোট ছোট অবদান।</p>
              <button className="hero-link" onClick={() => setSection('dues')}>এই মাসের চাঁদা দেখুন <ArrowUpRight size={15} /></button>
            </div>
            <div className="court-art" aria-hidden="true">
              <div className="court-orbit orbit-one" /><div className="court-orbit orbit-two" />
              <div className="court-lines"><i /><i /><i /><i /><b /></div>
              <div className="shuttle-art"><Feather size={60} strokeWidth={1.15} /></div>
              <div className="court-label">DIN<br />AJ<br />PUR</div>
            </div>
            <div className="banner-index"><span>০১</span><i /> CLUB OVERVIEW</div>
          </section>

          <section className="stats-grid" aria-label="ক্লাবের সংক্ষিপ্ত হিসাব">
            <article className="stat-card stat-members"><div className="stat-top"><span>সক্রিয় সদস্য</span><span className="stat-icon"><Users size={18} /></span></div><div className="stat-value">{new Intl.NumberFormat('bn-BD').format(summary.active_members)} <small>জন</small></div><div className="stat-foot"><span className="positive">সদস্য</span><span>বর্তমানে সক্রিয়</span></div><div className="stat-spark spark-members"><i /><i /><i /><i /><i /><i /><i /></div></article>
            <article className="stat-card stat-collected stat-clickable" role="button" tabIndex={0} aria-label="চাঁদা কারা দিয়েছেন ও কারা বাকি দেখুন" onClick={() => setFinanceTab('collection')} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();setFinanceTab('collection')}}}><div className="stat-top"><span>এই মাসে চাঁদা উঠেছে</span><span className="stat-icon"><Wallet size={18} /></span></div><div className="stat-value">{taka(summary.paid_total)}</div><div className="stat-foot"><span className="soft-chip">{new Intl.NumberFormat('bn-BD').format(summary.paid_count)} / {new Intl.NumberFormat('bn-BD').format(summary.active_members)}</span><span>দিয়েছেন · তালিকা খুলুন ↗</span></div><div className="progress-track"><i style={{ width: `${summary.active_members ? Math.min(100, summary.paid_count / summary.active_members * 100) : 0}%` }} /></div></article>
            <article className="stat-card stat-pending stat-clickable" role="button" tabIndex={0} aria-label="অনুমোদিত সব খরচের বিবরণ দেখুন" onClick={() => setFinanceTab('expenses')} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();setFinanceTab('expenses')}}}><div className="stat-top"><span>অনুমোদিত মোট খরচ</span><span className="stat-icon"><ClipboardList size={18} /></span></div><div className="stat-value">{taka(summary.approved_spend)}</div><div className="stat-foot"><span className="pending-chip">আইটেম দেখুন</span><span>সব অনুমোদিত কেনাকাটা</span></div><div className="pending-dashes"><i /><i /><i /><i /><i /><i /></div></article>
            <article className="stat-card stat-balance stat-clickable" role="button" tabIndex={0} aria-label="মোট আদায় ও অবশিষ্ট তহবিলের হিসাব দেখুন" onClick={() => setFinanceTab('balance')} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();setFinanceTab('balance')}}}><div className="stat-top"><span>এখনো অবশিষ্ট</span><span className="stat-icon"><CircleDollarSign size={19} /></span></div><div className="stat-value">{taka(summary.fund_balance)}</div><div className="stat-foot"><span className="balance-mark"><ArrowDownLeft size={14} /></span><span>সব মাসের আদায় − খরচ · ভাঙতি দেখুন</span></div><div className="balance-glow" /></article>
          </section>

          {isMainAdmin && <section className="admin-command-panel"><div className="admin-command-heading"><span className="admin-crown"><Crown size={17}/></span><div><span className="panel-eyebrow">MAIN ADMIN</span><h3>অ্যাডমিন কন্ট্রোল</h3><p>অনুমোদন, হিসাব ও ক্লাব পরিচালনার দ্রুত লিংক</p></div><span className="main-admin-badge"><Crown size={13}/> মেইন অ্যাডমিন</span></div><div className="admin-command-grid"><button onClick={() => setSection('members')}><Users size={17}/><span><b>সদস্য অনুমোদন ও ভূমিকা</b><small>নতুন সদস্য যাচাই এবং অ্যাডমিন পরিচালনা</small></span><i>{new Intl.NumberFormat('bn-BD').format(summary.pending_members)} বাকি</i><ArrowUpRight size={15}/></button><button onClick={() => setSection('dues')}><CreditCard size={17}/><span><b>মাসিক চাঁদা যাচাই</b><small>পেমেন্ট রেফারেন্স দেখে অনুমোদন</small></span><i>{new Intl.NumberFormat('bn-BD').format(summary.pending_dues)} বাকি</i><ArrowUpRight size={15}/></button><button onClick={() => setSection('expenses')}><ClipboardList size={17}/><span><b>খরচের অনুরোধ যাচাই</b><small>রসিদ দেখে খরচ অনুমোদন বা ফেরত</small></span><i>{new Intl.NumberFormat('bn-BD').format(summary.pending_expenses)} বাকি</i><ArrowUpRight size={15}/></button><button onClick={() => setSection('tournaments')}><Trophy size={17}/><span><b>টুর্নামেন্ট পরিচালনা</b><small>ইভেন্ট তৈরি, খেলোয়াড় ও নিবন্ধন</small></span><ArrowUpRight size={15}/></button><button onClick={() => setSection('settings')}><Settings size={17}/><span><b>ক্লাব সেটিংস</b><small>চাঁদা, পেমেন্ট নম্বর ও রিমাইন্ডার</small></span><ArrowUpRight size={15}/></button></div><AdminTestDataPanel onDataChanged={refreshDashboardData} notify={announce}/></section>}

          <section className="lower-grid">
            <div className="panel transactions-panel">
              <div className="panel-heading"><div><div className="panel-eyebrow">সাম্প্রতিক কার্যক্রম</div><h3>আয়-ব্যয়ের খাতা</h3></div><button className="text-button" onClick={() => setSection('expenses')}>সবগুলো দেখুন <ArrowUpRight size={15} /></button></div>
              <div className="table-head"><span>বিবরণ</span><span>জমাদানকারী</span><span>পরিমাণ</span><span>অবস্থা</span></div>
              <div className="transaction-list">{activity.map((item, index) => <motion.div key={item.id} className="transaction-row" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.055 }}>
                <div className="transaction-title"><span className={`transaction-icon ${item.kind}`} >{item.kind === 'income' ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}</span><div><b>{item.description}</b><small>{new Date(item.happened_at).toLocaleString('bn-BD', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</small></div></div>
                <div className="transaction-person"><span className="mini-avatar">{item.person.slice(0, 1)}</span>{item.person}</div>
                <b className={`transaction-amount ${item.kind}`}>{item.kind === 'income' ? '+' : '−'}{taka(item.amount)}</b>
                <span className={`status-pill ${item.status === 'অনুমোদিত' || item.status === 'পরিশোধিত' ? 'approved' : 'pending'}`}><i />{item.status}</span>
              </motion.div>)}</div>
              {!activity.length && <div className="activity-empty"><CircleDollarSign size={20}/><b>এখনো কোনো লেনদেন নেই</b><span>অনুমোদিত চাঁদা বা খরচের তথ্য যোগ হলে এখানে দেখা যাবে।</span></div>}
              <div className="panel-footer"><span><span className="footer-live" /> {isSupabaseConfigured ? 'Supabase-এর আসল হিসাব' : 'ডেমো প্রিভিউতে কোনো আসল লেনদেন নেই'}</span>{activity.length > 0 && <button className="text-button" onClick={() => setSection('expenses')}>সব হিসাব <ArrowUpRight size={15}/></button>}</div>
            </div>

            <div className="side-panels">
              <div className="panel dues-panel"><div className="panel-heading"><div><div className="panel-eyebrow">মাসিক সদস্যপদ</div><h3>{monthLabel}র চাঁদা</h3></div><span className="dues-icon"><CreditCard size={17} /></span></div><div className="dues-amount">{taka(summary.monthly_fee)} <small>/ সদস্য</small></div><div className="dues-progress-copy"><span>চাঁদা জমা</span><b>{summary.paid_count} <small>/ {summary.active_members} জন</small></b></div><div className="dues-progress"><i style={{ width: `${summary.active_members ? Math.min(100, summary.paid_count / summary.active_members * 100) : 0}%` }} /></div><div className="dues-legend"><span><i className="legend-paid" /> {summary.paid_count} জন দিয়েছেন</span><span><i className="legend-due" /> {summary.due_count} জন বাকি</span></div><button className="dues-action" onClick={() => setSection('dues')}>সদস্যদের তালিকা দেখুন <ArrowUpRight size={15} /></button></div>

              <PlaySchedule userId={profile?.id ?? 'demo-user'} isDemo={!isSupabaseConfigured} notify={announce}/>
            </div>
          </section>
          </> : section === 'expenses' ? <ExpensesPage isMainAdmin={!isSupabaseConfigured || profile?.role === 'admin' || profile?.role === 'main_admin'} userId={profile?.id ?? 'demo-user'} memberName={memberName} notify={announce} /> : section === 'members' ? <MembersPage isMainAdmin={isMainAdmin} notify={announce} /> : section === 'dues' ? <DuesPage isMainAdmin={!isSupabaseConfigured || profile?.role === 'admin' || profile?.role === 'main_admin'} notify={announce} /> : section === 'tournaments' ? <TournamentPage isMainAdmin={isMainAdmin} userId={profile?.id ?? 'demo-user'} memberName={memberName} isDemo={!isSupabaseConfigured} notify={announce} /> : <SettingsPage isMainAdmin={isMainAdmin} userId={profile?.id ?? 'demo-user'} notify={announce} />}

          <footer className="page-footer"><span>© ২০২৬ GDFA Badminton Club</span><span>একসাথে খেলি <i>✳</i> একসাথে গড়ি</span><span>Greater Dinajpur</span></footer>
        </div>
      </main>

      <AnimatePresence>{mobileNav && <motion.button className="nav-backdrop" aria-label="মেনু বন্ধ" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMobileNav(false)} />}</AnimatePresence>
      <AnimatePresence>{toast && <motion.div className="toast-message" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}><ShieldCheck size={17} />{toast}</motion.div>}</AnimatePresence>
      <AnimatePresence>{profileMenuOpen && <><motion.button className="profile-menu-scrim" aria-label="প্রোফাইল মেনু বন্ধ করুন" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} onClick={()=>setProfileMenuOpen(false)}/><motion.div className="profile-menu" role="menu" initial={{opacity:0,y:-5,scale:.98}} animate={{opacity:1,y:0,scale:1}} exit={{opacity:0,y:-4}}><div className="profile-menu-person"><span className="profile-avatar">{memberInitial}</span><span><b>{memberName}</b><small>{roleText}</small></span></div>{isMainAdmin && <div className="profile-menu-badge"><Crown size={13}/> মেইন অ্যাডমিন</div>}<button className="profile-logout" role="menuitem" onClick={()=>void logout()}><LogOut size={16}/> লগ আউট</button></motion.div></>}</AnimatePresence>
      <AnimatePresence>{financeTab && <FinanceDetailsModal tab={financeTab} onClose={()=>setFinanceTab(null)}/>}</AnimatePresence>
    </div>
  );
}
