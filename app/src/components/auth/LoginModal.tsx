import React, { useState } from 'react';
import { Shield, Mail, Lock, ArrowRight, AlertCircle, Loader2, Eye, EyeOff } from 'lucide-react';
import { User } from '../../types/user';
import { apiClient } from '../../services/apiClient';

interface LoginModalProps {
  isOpen: boolean;
  users: User[];
  onLoginSuccess: (user: User, method: string) => void;
  onClose?: () => void;
}

// Email + password login. The password is checked on the server, which sets a secure session cookie.
export const LoginModal: React.FC<LoginModalProps> = ({ isOpen, users, onLoginSuccess }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<'login' | 'forgot' | 'reset'>(() => { try { return new URLSearchParams(window.location.search).get('reset') ? 'reset' : 'login'; } catch { return 'login'; } });
  const [info, setInfo] = useState<string | null>(null);
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState(''); const [code, setCode] = useState('');

  if (!isOpen && mode !== 'reset') return null;

  // Forgot password: email + recovery code + new password + confirm → saved directly (MySQL).
  const forgot = async (e: React.FormEvent) => {
    e.preventDefault(); setError(null); setInfo(null);
    if (newPw.length < 10) return setError('Use at least 10 characters.');
    if (newPw !== confirmPw) return setError('The two passwords do not match.');
    setBusy(true);
    try {
      await apiClient('/api/auth/reset-with-code', { method: 'POST', body: JSON.stringify({ email: email.trim(), recovery_code: code, new_password: newPw, confirm_password: confirmPw }) });
      setMode('login'); setPassword(''); setNewPw(''); setConfirmPw(''); setCode(''); setInfo('Password updated. Sign in with your new password.');
    } catch (err: any) { setError(err.message); } finally { setBusy(false); }
  };
  const reset = async (e: React.FormEvent) => {
    e.preventDefault(); setError(null); setBusy(true);
    try {
      const token = new URLSearchParams(window.location.search).get('reset') || '';
      const r: any = await apiClient('/api/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, new_password: newPw }) });
      window.history.replaceState({}, '', window.location.pathname);
      setEmail(r.email || ''); setMode('login'); setInfo('Password changed. Sign in with your new password.');
    } catch (err: any) { setError(err.message); } finally { setBusy(false); }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const em = email.trim().toLowerCase();
    if (!em || !password) { setError('Enter your email and password.'); return; }
    setBusy(true);
    try {
      await apiClient('/api/auth/password-login', { method: 'POST', body: JSON.stringify({ email: em, password }) });
      const known = users.find(u => u.email.toLowerCase() === em);
      onLoginSuccess(known || { id: `user_${em}`, name: em.split('@')[0], email: em, role: 'Admin', status: 'Active', created_at: new Date().toISOString() }, 'password');
      setPassword('');
    } catch (err: any) {
      setError(err.message || 'Login failed.');
    } finally { setBusy(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl border border-[#ECE4F3] shadow-2xl max-w-md w-full p-6 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-[#530093]/10 text-[#530093] flex items-center justify-center mx-auto"><Shield className="w-6 h-6" /></div>
          <h2 className="text-lg font-bold text-[#1C1726]">mf-engageAI</h2>
          <p className="text-xs text-[#5E5870]">{mode === 'forgot' ? 'Reset your password' : mode === 'reset' ? 'Choose a new password' : 'Sign in with your email and password'}</p>
        </div>
        {info && <div className="p-3 rounded-xl bg-green-50 border border-green-200 text-xs text-green-800">{info}</div>}
        {mode === 'forgot' && <form onSubmit={forgot} className="space-y-3">
          {[['Email', 'email', email, setEmail, 'username'], ['Recovery code', 'password', code, setCode, 'off'], ['New password (at least 10 characters)', 'password', newPw, setNewPw, 'new-password'], ['Confirm new password', 'password', confirmPw, setConfirmPw, 'new-password']].map(([label, type, val, set, ac]: any) => (
            <div key={label}><label className="block text-xs font-semibold text-[#1C1726] mb-1">{label}</label>
              <input type={type} autoComplete={ac} value={val} onChange={e => set(e.target.value)} required className="w-full px-3.5 py-2.5 text-xs rounded-lg border border-[#ECE4F3] focus:border-[#530093] focus:outline-none" /></div>))}
          <button type="submit" disabled={busy} className="w-full py-3 rounded-xl bg-[#530093] text-white text-sm font-semibold disabled:opacity-60">{busy ? 'Saving…' : 'Set new password'}</button>
          <button type="button" onClick={() => { setMode('login'); setError(null); setInfo(null); }} className="w-full text-xs text-[#530093]">Back to sign in</button>
        </form>}
        {mode === 'reset' && <form onSubmit={reset} className="space-y-4">
          <input type="password" autoComplete="new-password" value={newPw} onChange={e => setNewPw(e.target.value)} placeholder="New password (at least 10 characters)" minLength={10} required className="w-full px-3.5 py-2.5 text-xs rounded-lg border border-[#ECE4F3] focus:border-[#530093] focus:outline-none" />
          <button type="submit" disabled={busy} className="w-full py-3 rounded-xl bg-[#530093] text-white text-sm font-semibold disabled:opacity-60">{busy ? 'Saving…' : 'Set new password'}</button>
        </form>}
        {error && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex gap-2"><AlertCircle className="w-4 h-4 shrink-0" />{error}</div>}
        {mode === 'login' && <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#1C1726] mb-1.5">Email</label>
            <div className="relative"><Mail className="w-4 h-4 text-[#5E5870] absolute left-3 top-3" />
              <input type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@mfilterit.com" required
                className="w-full pl-9 pr-3.5 py-2.5 text-xs rounded-lg border border-[#ECE4F3] focus:border-[#530093] focus:outline-none" /></div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#1C1726] mb-1.5">Password</label>
            <div className="relative"><Lock className="w-4 h-4 text-[#5E5870] absolute left-3 top-3" />
              <input type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required
                className="w-full pl-9 pr-9 py-2.5 text-xs rounded-lg border border-[#ECE4F3] focus:border-[#530093] focus:outline-none" />
              <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-2.5 text-[#5E5870]" aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button></div>
          </div>
          <button type="submit" disabled={busy} className="w-full py-3 rounded-xl bg-[#530093] text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <>Sign in <ArrowRight className="w-4 h-4" /></>}
          </button>
          <p className="text-[11px] text-center text-slate-500">Forgot your password? Ask your admin to set a new one in Team &amp; Users.</p>
        </form>}
      </div>
    </div>
  );
};
