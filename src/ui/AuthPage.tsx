import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Feather, LockKeyhole, Mail, Phone, ShieldCheck, UserRound } from 'lucide-react';
import { supabase } from '../data/supabase';

export type AuthMode = 'login' | 'register' | 'forgot' | 'reset';

const routeFor: Record<AuthMode, string> = { login: '/login', register: '/register', forgot: '/forgot-password', reset: '/reset-password' };
const modeForPath = (): AuthMode => {
  if (window.location.pathname === '/register') return 'register';
  if (window.location.pathname === '/forgot-password') return 'forgot';
  if (window.location.pathname === '/reset-password') return 'reset';
  return 'login';
};

function explainAuthError(message: string) {
  if (/invalid login credentials/i.test(message)) return 'ইমেইল বা পাসওয়ার্ড ঠিক হয়নি। আবার যাচাই করুন।';
  if (/email not confirmed/i.test(message)) return 'আগে ইমেইলে পাঠানো নিশ্চিতকরণ লিংকটি খুলুন।';
  if (/user already registered/i.test(message)) return 'এই ইমেইলে অ্যাকাউন্ট আছে। লগ ইন করুন।';
  if (/password should be at least/i.test(message)) return 'আরও শক্ত পাসওয়ার্ড দিন। অন্তত ৮ অক্ষর ব্যবহার করুন।';
  if (/rate limit|too many requests/i.test(message)) return 'অল্প সময়ে অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।';
  return message;
}

export default function AuthPage({ onDemoPreview, initialMode }: { onDemoPreview: () => void; initialMode?: AuthMode }) {
  const [mode, setMode] = useState<AuthMode>(initialMode ?? modeForPath);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const syncRoute = () => setMode(modeForPath());
    window.addEventListener('popstate', syncRoute);
    return () => window.removeEventListener('popstate', syncRoute);
  }, []);

  const navigate = (next: AuthMode) => {
    setMode(next); setError(''); setMessage(''); setPassword(''); setConfirmPassword('');
    if (next !== 'reset') window.history.pushState({}, '', routeFor[next]);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true); setMessage(''); setError('');
    if (!supabase) {
      setBusy(false);
      setError('লাইভ অ্যাকাউন্ট ব্যবহারের আগে Supabase URL ও anon key সেট করতে হবে। আপাতত নিচের ডেমো ড্যাশবোর্ড খুলে দেখতে পারেন।');
      return;
    }
    if (mode === 'register') {
      const normalizedPhone = phone.replace(/[\s-]/g, '');
      if (!/^(?:\+?88)?01[3-9]\d{8}$/.test(normalizedPhone)) {
        setBusy(false); setError('বাংলাদেশি ১১ অঙ্কের সঠিক মোবাইল নম্বর দিন।'); return;
      }
      if (password !== confirmPassword) { setBusy(false); setError('দুটি পাসওয়ার্ড মেলেনি।'); return; }
      if (password.length < 8) { setBusy(false); setError('নিরাপত্তার জন্য অন্তত ৮ অক্ষরের পাসওয়ার্ড দিন।'); return; }
    }
    if (mode === 'reset' && password !== confirmPassword) { setBusy(false); setError('দুটি পাসওয়ার্ড মেলেনি।'); return; }
    let errorMessage: string | undefined;
    if (mode === 'login') {
      const result = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      errorMessage = result.error?.message;
      if (!errorMessage) setMessage('লগ ইন সফল। আপনার সদস্যপদ যাচাই হচ্ছে…');
    } else if (mode === 'register') {
      const result = await supabase.auth.signUp({ email: email.trim(), password, options: { data: { full_name: name.trim(), phone: phone.replace(/[\s-]/g, '') }, emailRedirectTo: `${window.location.origin}/login` } });
      errorMessage = result.error?.message;
      if (!errorMessage) setMessage(result.data.session ? 'নিবন্ধন হয়েছে। মেইন অ্যাডমিন সদস্যপদ অনুমোদন করলে প্রবেশ করতে পারবেন।' : 'ইমেইলে পাঠানো নিশ্চিতকরণ লিংক খুলুন। এরপর অ্যাডমিন সদস্যপদ অনুমোদন করবেন।');
    } else if (mode === 'forgot') {
      const result = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` });
      errorMessage = result.error?.message;
      if (!errorMessage) setMessage('ইমেইল ঠিক থাকলে পাসওয়ার্ড বদলানোর নিরাপদ লিংক পাঠানো হয়েছে।');
    } else {
      const result = await supabase.auth.updateUser({ password });
      errorMessage = result.error?.message;
      if (!errorMessage) { setMessage('নতুন পাসওয়ার্ড সংরক্ষিত হয়েছে। এখন লগ ইন করুন।'); window.history.replaceState({}, '', '/login'); setMode('login'); setPassword(''); setConfirmPassword(''); }
    }
    if (errorMessage) setError(explainAuthError(errorMessage));
    setBusy(false);
  };

  const title = mode === 'login' ? 'আবার স্বাগতম।' : mode === 'register' ? 'ক্লাবে যোগ দিন।' : mode === 'forgot' ? 'পাসওয়ার্ড ভুলে গেছেন?' : 'নতুন পাসওয়ার্ড দিন।';
  const subtitle = mode === 'login' ? 'আপনার GDFA সদস্য অ্যাকাউন্টে প্রবেশ করুন।' : mode === 'register' ? 'নিবন্ধনের পর মেইন অ্যাডমিন আপনার সদস্যপদ অনুমোদন করবেন।' : mode === 'forgot' ? 'অ্যাকাউন্টের ইমেইলে নিরাপদ রিসেট লিংক পাঠাব।' : 'কমপক্ষে ৮ অক্ষরের নতুন পাসওয়ার্ড বেছে নিন।';
  const submitLabel = mode === 'login' ? 'লগ ইন করুন' : mode === 'register' ? 'নিবন্ধন সম্পন্ন করুন' : mode === 'forgot' ? 'রিসেট লিংক পাঠান' : 'নতুন পাসওয়ার্ড সংরক্ষণ করুন';

  return <div className="auth-shell">
    <div className="auth-visual">
      <div className="auth-brand"><img src="https://greaterdfa.com/images/logo-menubar.png" alt="GDFA — Greater Dinajpur Freelancer Association"/><small>BADMINTON CLUB</small></div>
      <div className="auth-art"><div className="auth-court"><i/><i/><i/><i/></div><Feather size={92}/><span>DIN<br/>AJ<br/>PUR</span></div>
      <div className="auth-message"><small>GREATER DINAJPUR · BADMINTON COMMUNITY</small><h1>খেলার কোর্টে,<br/><em>একসাথে।</em></h1><p>আমাদের কমিউনিটির খেলা, সদস্যপদ আর হিসাব—এবার এক জায়গায়।</p></div>
      <div className="auth-footer">একসাথে খেলি <b>✳</b> একসাথে গড়ি</div>
    </div>
    <div className="auth-panel">
      <motion.form className="auth-card" onSubmit={submit} initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} key={mode}>
        <div className="auth-heading"><div className="eyebrow"><span className="eyebrow-line"/> MEMBER ACCESS</div><h2>{title}</h2><p>{subtitle}</p></div>
        {(mode === 'login' || mode === 'register') && <div className="auth-tabs" role="tablist" aria-label="অ্যাকাউন্ট প্রবেশ"><button type="button" role="tab" aria-selected={mode==='login'} className={mode==='login'?'selected':''} onClick={()=>navigate('login')}>লগ ইন</button><button type="button" role="tab" aria-selected={mode==='register'} className={mode==='register'?'selected':''} onClick={()=>navigate('register')}>নিবন্ধন</button></div>}
        {mode==='register' && <>
          <label className="auth-field"><UserRound size={16}/><input autoComplete="name" required minLength={2} maxLength={80} placeholder="আপনার পুরো নাম" value={name} onChange={event=>setName(event.target.value)}/></label>
          <label className="auth-field"><Phone size={16}/><input autoComplete="tel" inputMode="tel" required placeholder="মোবাইল নম্বর · 01XXXXXXXXX" value={phone} onChange={event=>setPhone(event.target.value)}/></label>
        </>}
        {mode!=='reset' && <label className="auth-field"><Mail size={16}/><input autoComplete="email" inputMode="email" type="email" required placeholder="ইমেইল ঠিকানা" value={email} onChange={event=>setEmail(event.target.value)}/></label>}
        {mode!=='forgot' && <label className="auth-field"><LockKeyhole size={16}/><input autoComplete={mode==='login'?'current-password':'new-password'} type={showPassword?'text':'password'} required minLength={mode==='login'?6:8} placeholder={mode==='login'?'পাসওয়ার্ড':'নতুন পাসওয়ার্ড · অন্তত ৮ অক্ষর'} value={password} onChange={event=>setPassword(event.target.value)}/><button className="password-toggle" type="button" aria-label={showPassword?'পাসওয়ার্ড লুকান':'পাসওয়ার্ড দেখান'} onClick={()=>setShowPassword(value=>!value)}>{showPassword?<EyeOff size={16}/>:<Eye size={16}/>}</button></label>}
        {(mode==='register'||mode==='reset') && <label className="auth-field"><ShieldCheck size={16}/><input autoComplete="new-password" type={showPassword?'text':'password'} required minLength={8} placeholder="পাসওয়ার্ড আবার লিখুন" value={confirmPassword} onChange={event=>setConfirmPassword(event.target.value)}/></label>}
        {mode==='login' && <div className="auth-options"><label><input type="checkbox"/> লগ ইন মনে রাখুন</label><button type="button" onClick={()=>navigate('forgot')}>পাসওয়ার্ড ভুলে গেছেন?</button></div>}
        {error&&<div className="auth-error" role="alert">{error}</div>}{message&&<div className="auth-success" role="status">{message}</div>}
        <button className="primary-button auth-submit" disabled={busy}>{busy?'অপেক্ষা করুন…':submitLabel} <ArrowRight size={16}/></button>
        {mode==='forgot'&&<button className="auth-back" type="button" onClick={()=>navigate('login')}><ArrowLeft size={14}/> লগ ইন পেজে ফিরুন</button>}
        {mode==='login'&&<div className="auth-switch">নতুন সদস্য? <button type="button" onClick={()=>navigate('register')}>নিবন্ধন করুন</button></div>}
        {mode==='register'&&<div className="auth-switch">আগে থেকেই সদস্য? <button type="button" onClick={()=>navigate('login')}>লগ ইন করুন</button></div>}
        {mode==='reset'&&<div className="auth-switch">পাসওয়ার্ড রিসেট লিংক কাজ না করলে <button type="button" onClick={()=>navigate('forgot')}>নতুন লিংক নিন</button></div>}
        {!supabase && <div className="auth-demo-box"><div><ShieldCheck size={16}/><span><b>ডেমো মোড</b><small>Supabase যুক্ত না হওয়া পর্যন্ত লগ ইন/নিবন্ধন শুধু প্রিভিউ।</small></span></div><button type="button" onClick={onDemoPreview}>ডেমো ড্যাশবোর্ড খুলুন <ArrowRight size={14}/></button></div>}
        <div className="auth-security">আপনার সদস্য তথ্য নিরাপদে সংরক্ষণ করা হয়</div>
      </motion.form>
    </div>
  </div>;
}
