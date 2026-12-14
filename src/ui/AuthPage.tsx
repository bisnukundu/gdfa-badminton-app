import { useState } from 'react';
import type { FormEvent } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Feather, LockKeyhole, Mail, Phone, UserRound } from 'lucide-react';
import { supabase } from '../data/supabase';

export default function AuthPage() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true); setMessage(''); setError('');
    if (!supabase) return;
    const response = mode === 'login'
      ? await supabase.auth.signInWithPassword({ email, password })
      : await supabase.auth.signUp({ email, password, options: { data: { full_name: name.trim(), phone: phone.trim() } } });
    setBusy(false);
    if (response.error) setError(response.error.message);
    else if (mode === 'register' && !response.data.session) setMessage('ইমেইলে পাঠানো নিশ্চিতকরণ লিংক খুলে নিবন্ধন সম্পন্ন করুন। এরপর অ্যাডমিন সদস্যপদ অনুমোদন করবেন।');
    else if (mode === 'register') setMessage('নিবন্ধন হয়েছে। অ্যাডমিন অনুমোদনের অপেক্ষায় থাকুন।');
  };

  return <div className="auth-shell"><div className="auth-visual"><div className="auth-brand"><img src="https://greaterdfa.com/images/logo-menubar.png" alt="GDFA — Greater Dinajpur Freelancer Association"/><small>BADMINTON CLUB</small></div><div className="auth-art"><div className="auth-court"><i/><i/><i/><i/></div><Feather size={92}/><span>DIN<br/>AJ<br/>PUR</span></div><div className="auth-message"><small>GREATER DINAJPUR · BADMINTON COMMUNITY</small><h1>খেলার কোর্টে,<br/><em>একসাথে।</em></h1><p>আমাদের কমিউনিটির খেলা, সদস্যপদ আর হিসাব—এবার এক জায়গায়।</p></div><div className="auth-footer">একসাথে খেলি <b>✳</b> একসাথে গড়ি</div></div><div className="auth-panel"><motion.form className="auth-card" onSubmit={submit} initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}><div className="auth-heading"><div className="eyebrow"><span className="eyebrow-line"/> MEMBER ACCESS</div><h2>{mode==='login'?'আবার স্বাগতম।':'ক্লাবে যোগ দিন।'}</h2><p>{mode==='login'?'আপনার সদস্য অ্যাকাউন্টে প্রবেশ করুন।':'নিবন্ধনের পর মেইন অ্যাডমিন সদস্যপদ অনুমোদন করবেন।'}</p></div>{mode==='register'&&<><label className="auth-field"><UserRound size={16}/><input required minLength={2} placeholder="আপনার পুরো নাম" value={name} onChange={event=>setName(event.target.value)}/></label><label className="auth-field"><Phone size={16}/><input required placeholder="মোবাইল নম্বর" value={phone} onChange={event=>setPhone(event.target.value)}/></label></>}<label className="auth-field"><Mail size={16}/><input type="email" required placeholder="ইমেইল ঠিকানা" value={email} onChange={event=>setEmail(event.target.value)}/></label><label className="auth-field"><LockKeyhole size={16}/><input type="password" required minLength={6} placeholder="পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)" value={password} onChange={event=>setPassword(event.target.value)}/></label>{error&&<div className="auth-error">{error}</div>}{message&&<div className="auth-success">{message}</div>}<button className="primary-button auth-submit" disabled={busy}>{busy?'অপেক্ষা করুন…':mode==='login'?'লগ ইন করুন':'নিবন্ধন সম্পন্ন করুন'} <ArrowRight size={16}/></button><div className="auth-switch">{mode==='login'?'নতুন সদস্য?':'আগে থেকেই সদস্য?'} <button type="button" onClick={()=>{setMode(mode==='login'?'register':'login');setError('');setMessage('');}}>{mode==='login'?'নিবন্ধন করুন':'লগ ইন করুন'}</button></div><div className="auth-security">আপনার সদস্য তথ্য নিরাপদে সংরক্ষণ করা হয়</div></motion.form></div></div>;
}
