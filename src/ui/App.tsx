import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDownLeft, ArrowUpRight, Bell, CalendarDays, ChevronDown, CircleDollarSign,
  ClipboardList, CreditCard, Feather, LayoutDashboard, LogOut, Menu, Plus, Settings,
  ShieldCheck, Users, Wallet, X,
} from 'lucide-react';

type Section = 'overview' | 'members' | 'dues' | 'expenses' | 'settings';

const transactions = [
  { name: 'ফেদার শাটলকক · ১২টি', person: 'রাকিব হাসান', date: 'আজ, ১০:৪২ AM', amount: ১৮০০, status: 'অনুমোদিত', kind: 'expense' },
  { name: 'মাসিক চাঁদা · ডিসেম্বর', person: 'তানভীর আহমেদ', date: 'আজ, ৯:১৮ AM', amount: ৫০০, status: 'জমা হয়েছে', kind: 'income' },
  { name: 'ব্যাটের স্ট্রিং মেরামত', person: 'সাদমান কবির', date: 'গতকাল, ৮:৩০ PM', amount: ৩৫০, status: 'যাচাই বাকি', kind: 'expense' },
  { name: 'মাসিক চাঁদা · ডিসেম্বর', person: 'ইমরান হোসেন', date: 'গতকাল, ৬:০৫ PM', amount: ৫০০, status: 'জমা হয়েছে', kind: 'income' },
];

const navItems: { id: Section; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'ওভারভিউ', icon: LayoutDashboard },
  { id: 'members', label: 'সদস্যবৃন্দ', icon: Users },
  { id: 'dues', label: 'মাসিক চাঁদা', icon: CreditCard },
  { id: 'expenses', label: 'আয়-ব্যয়', icon: ClipboardList },
];

const taka = (value: number) => `৳${new Intl.NumberFormat('bn-BD').format(value)}`;

export default function App() {
  const [section, setSection] = useState<Section>('overview');
  const [mobileNav, setMobileNav] = useState(false);
  const [showRequest, setShowRequest] = useState(false);
  const [toast, setToast] = useState('');

  const announce = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(''), 2600);
  };

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
        <div className="brand-lockup">
          <div className="brand-mark"><Feather size={22} strokeWidth={2.3} /></div>
          <div><strong>GDFA <span>COURT</span></strong><small>BADMINTON CLUB</small></div>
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
              {id === 'expenses' && <i className="nav-count">৩</i>}
            </button>
          ))}
        </nav>

        <div className="nav-caption secondary-caption">অ্যাকাউন্ট</div>
        <nav className="main-nav">
          <button className={`nav-item ${section === 'settings' ? 'active' : ''}`} onClick={() => setSection('settings')}><Settings size={18} /><span>সেটিংস</span></button>
        </nav>

        <div className="sidebar-spacer" />
        <div className="sidebar-season"><div className="season-icon"><CalendarDays size={17} /></div><div><b>ডিসেম্বর সেশন</b><small>চলতি মাসের হিসাব</small></div><span className="live-dot" /></div>
        <button className="profile-button" onClick={() => announce('অ্যাকাউন্ট সেটিংস শীঘ্রই আসছে')}>
          <div className="profile-avatar">বি</div><div className="profile-copy"><b>বিসনু কুণ্ডু</b><small><ShieldCheck size={12} /> মেইন অ্যাডমিন</small></div><LogOut size={17} className="logout-icon" />
        </button>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button className="icon-button mobile-menu" aria-label="মেনু খুলুন" onClick={() => setMobileNav(true)}><Menu size={21} /></button>
          <div className="breadcrumbs"><span>GDFA Court</span><b>/</b><strong>{navItems.find(item => item.id === section)?.label ?? 'সেটিংস'}</strong></div>
          <div className="top-actions">
            <span className="period-pill"><span className="period-dot" /> ডিসেম্বর ২০২৬</span>
            <button className="icon-button notification-button" aria-label="নোটিফিকেশন" onClick={() => announce('আপনার সব নোটিফিকেশন দেখা হয়েছে')}><Bell size={19} /><i /></button>
            <div className="top-avatar">বি</div>
          </div>
        </header>

        <div className="page-content">
          <section className="welcome-row">
            <div>
              <div className="eyebrow"><span className="eyebrow-line" /> GDFA BADMINTON COMMUNITY</div>
              <h1>{section === 'overview' ? <>খেলার মাঠে <em>সবাই একসাথে।</em></> : (navItems.find(item => item.id === section)?.label ?? 'সেটিংস')}</h1>
              <p>{section === 'overview' ? 'সদস্যপদ, মাসিক চাঁদা ও ক্লাবের খরচ—সব এক জায়গায় রাখুন।' : 'ক্লাবের সদস্য ও হিসাব সুশৃঙ্খলভাবে পরিচালনা করুন।'}</p>
            </div>
            <button className="primary-button" onClick={() => setShowRequest(true)}><Plus size={18} /> নতুন অনুরোধ</button>
          </section>

          <section className="hero-banner">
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
            <article className="stat-card stat-members"><div className="stat-top"><span>সক্রিয় সদস্য</span><span className="stat-icon"><Users size={18} /></span></div><div className="stat-value">২৪ <small>জন</small></div><div className="stat-foot"><span className="positive">↑ ৩ জন</span><span>গত মাসের তুলনায়</span></div><div className="stat-spark spark-members"><i /><i /><i /><i /><i /><i /><i /></div></article>
            <article className="stat-card stat-collected"><div className="stat-top"><span>এই মাসে জমা</span><span className="stat-icon"><Wallet size={18} /></span></div><div className="stat-value">৳<span>৮,৫০০</span></div><div className="stat-foot"><span className="soft-chip">১৭ / ২৪</span><span>সদস্য চাঁদা দিয়েছেন</span></div><div className="progress-track"><i style={{ width: '71%' }} /></div></article>
            <article className="stat-card stat-pending"><div className="stat-top"><span>যাচাইয়ের অপেক্ষায়</span><span className="stat-icon"><ClipboardList size={18} /></span></div><div className="stat-value">০৩ <small>টি</small></div><div className="stat-foot"><span className="pending-chip">দেখে নিন</span><span>অনুরোধ জমা আছে</span></div><div className="pending-dashes"><i /><i /><i /><i /><i /><i /></div></article>
            <article className="stat-card stat-balance"><div className="stat-top"><span>ক্লাবের বর্তমান তহবিল</span><span className="stat-icon"><CircleDollarSign size={19} /></span></div><div className="stat-value">৳<span>১২,৪৫০</span></div><div className="stat-foot"><span className="balance-mark"><ArrowDownLeft size={14} /></span><span>আয় - অনুমোদিত ব্যয়</span></div><div className="balance-glow" /></article>
          </section>

          <section className="lower-grid">
            <div className="panel transactions-panel">
              <div className="panel-heading"><div><div className="panel-eyebrow">সাম্প্রতিক কার্যক্রম</div><h3>আয়-ব্যয়ের খাতা</h3></div><button className="text-button" onClick={() => setSection('expenses')}>সবগুলো দেখুন <ArrowUpRight size={15} /></button></div>
              <div className="table-head"><span>বিবরণ</span><span>জমাদানকারী</span><span>পরিমাণ</span><span>অবস্থা</span></div>
              <div className="transaction-list">{transactions.map((item, index) => <motion.div key={item.name + item.person} className="transaction-row" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.055 }}>
                <div className="transaction-title"><span className={`transaction-icon ${item.kind}`} >{item.kind === 'income' ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}</span><div><b>{item.name}</b><small>{item.date}</small></div></div>
                <div className="transaction-person"><span className="mini-avatar">{item.person.slice(0, 1)}</span>{item.person}</div>
                <b className={`transaction-amount ${item.kind}`}>{item.kind === 'income' ? '+' : '−'}{taka(item.amount)}</b>
                <span className={`status-pill ${item.status === 'অনুমোদিত' ? 'approved' : item.status === 'জমা হয়েছে' ? 'submitted' : 'pending'}`}><i />{item.status}</span>
              </motion.div>)}</div>
              <div className="panel-footer"><span><span className="footer-live" /> সর্বশেষ আপডেট: ২ মিনিট আগে</span><button className="icon-button" aria-label="হিসাব ডাউনলোড" onClick={() => announce('রিপোর্ট ডাউনলোডের সুবিধা শীঘ্রই আসছে')}><ArrowDownLeft size={17} /></button></div>
            </div>

            <div className="side-panels">
              <div className="panel dues-panel"><div className="panel-heading"><div><div className="panel-eyebrow">মাসিক সদস্যপদ</div><h3>ডিসেম্বরের চাঁদা</h3></div><span className="dues-icon"><CreditCard size={17} /></span></div><div className="dues-amount">৳৫০০ <small>/ সদস্য</small></div><div className="dues-progress-copy"><span>চাঁদা জমা</span><b>১৭ <small>/ ২৪ জন</small></b></div><div className="dues-progress"><i /></div><div className="dues-legend"><span><i className="legend-paid" /> ১৭ জন দিয়েছেন</span><span><i className="legend-due" /> ৭ জন বাকি</span></div><button className="dues-action" onClick={() => setSection('dues')}>সদস্যদের তালিকা দেখুন <ArrowUpRight size={15} /></button></div>

              <div className="practice-card"><div className="practice-top"><span className="practice-icon"><CalendarDays size={17} /></span><span className="practice-label">আজকের খেলা</span><span className="practice-live">● চলমান</span></div><div className="practice-title">সন্ধ্যার ব্যাডমিন্টন</div><div className="practice-meta"><span>আজ, সন্ধ্যা ৭:৩০</span><i /> <span>জুবিলী মাঠ, দিনাজপুর</span></div><div className="practice-bottom"><div className="attendee-stack"><i>র</i><i>স</i><i>ম</i><i>+৮</i></div><span>১১ জন খেলছেন</span><button aria-label="খেলার তথ্য" onClick={() => announce('খেলার সময়সূচি শীঘ্রই আসছে')}><ArrowUpRight size={16} /></button></div><div className="practice-shuttle"><Feather size={34} /></div></div>
            </div>
          </section>

          <footer className="page-footer"><span>© ২০২৬ GDFA Badminton Club</span><span>একসাথে খেলি <i>✳</i> একসাথে গড়ি</span><span>Greater Dinajpur</span></footer>
        </div>
      </main>

      <AnimatePresence>{mobileNav && <motion.button className="nav-backdrop" aria-label="মেনু বন্ধ" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMobileNav(false)} />}</AnimatePresence>
      <AnimatePresence>{showRequest && <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={event => { if (event.target === event.currentTarget) setShowRequest(false); }}><motion.section className="request-modal" initial={{ opacity: 0, y: 14, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10 }}><div className="modal-head"><div><span className="panel-eyebrow">ক্লাবের খরচ বা কেনাকাটা</span><h3>নতুন অনুরোধ জমা দিন</h3></div><button className="icon-button" aria-label="বন্ধ করুন" onClick={() => setShowRequest(false)}><X size={19} /></button></div><p className="modal-intro">অনুমোদিত অ্যাডমিন যাচাই করার পর এটি চূড়ান্ত হিসাবে যোগ হবে।</p><div className="modal-fields"><label>কী কিনেছেন বা কী কাজ হয়েছে<input placeholder="যেমন: ফেদার শাটলকক কেনা" /></label><div className="field-row"><label>খরচের পরিমাণ<input type="number" placeholder="৳ ০" /></label><label>তারিখ<input type="date" defaultValue="2026-12-14" /></label></div><label>বিস্তারিত (ঐচ্ছিক)<textarea placeholder="কয়টি, কোথা থেকে, কেন প্রয়োজন হয়েছে…" rows={3} /></label><label className="upload-field"><span className="upload-icon"><Plus size={16} /></span><span><b>রসিদ বা ছবি যোগ করুন</b><small>JPG, PNG, PDF · সর্বোচ্চ ৫ MB</small></span><input type="file" accept="image/*,.pdf" /></label></div><div className="modal-actions"><button className="cancel-button" onClick={() => setShowRequest(false)}>বাতিল</button><button className="primary-button" onClick={() => { setShowRequest(false); announce('অনুরোধ জমার ফর্ম পরের ধাপে সক্রিয় হবে'); }}>অনুমোদনের জন্য পাঠান <ArrowUpRight size={15} /></button></div></motion.section></motion.div>}</AnimatePresence>
      <AnimatePresence>{toast && <motion.div className="toast-message" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}><ShieldCheck size={17} />{toast}</motion.div>}</AnimatePresence>
    </div>
  );
}
