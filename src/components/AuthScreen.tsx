import { Camera, Cloud, CloudOff, ExternalLink, LogIn, UserPlus, X } from 'lucide-react';
import { useState } from 'react';
import {
  applyCloudConfig,
  decodeCloudCode,
  getHostSettings,
  isCloudModeEnabled,
  loginStudent,
  registerStudent,
  testCloudConnection,
} from '../services/dataService';
import type { StudentProfile } from '../types/exam';
import { compressImageFile } from '../utils/scoring';

interface AuthScreenProps {
  hostPin: string;
  onAuthenticated: (student: StudentProfile) => void;
  onEnterHost: () => void;
  onCloudConnected: () => void;
}

const HOST_PIN = '40509';
const HOST_EMAIL = 'saif26a20@gmail.com';
const HOST_PASSWORD = '4050908';

export function AuthScreen({ onAuthenticated, onCloudConnected }: AuthScreenProps) {
  const isHostApp = (import.meta.env.VITE_APP_MODE ?? 'student').trim() === 'host';
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [pin, setPin] = useState('');

  const saved = (() => { try { return JSON.parse(localStorage.getItem('nmt_saved_login') || 'null'); } catch { return null; } })();
  const [loginId, setLoginId] = useState(saved?.email ?? '');
  const [loginPassword, setLoginPassword] = useState(saved?.password ?? '');
  const [signupSuccess, setSignupSuccess] = useState('');

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [targetLevel, setTargetLevel] = useState('5Q (N5相当)');
  const [batchName, setBatchName] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string>('');

  const [showCloudSetup, setShowCloudSetup] = useState(false);
  const [setupCode, setSetupCode] = useState('');
  const [setupUrl, setSetupUrl] = useState('');
  const [setupKey, setSetupKey] = useState('');
  const [setupError, setSetupError] = useState('');
  const [setupSuccess, setSetupSuccess] = useState('');
  const [testingCloud, setTestingCloud] = useState(false);
  const cloudEnabled = isCloudModeEnabled();

  const openCloudSetup = () => {
    const settings = getHostSettings();
    setSetupCode('');
    setSetupUrl(settings.supabaseUrl);
    setSetupKey(settings.supabaseAnonKey);
    setSetupError('');
    setSetupSuccess('');
    setShowCloudSetup(true);
  };

  const handleSetupCode = (value: string) => {
    setSetupCode(value);
    const decoded = decodeCloudCode(value);
    if (decoded) {
      setSetupUrl(decoded.url);
      setSetupKey(decoded.key);
      setSetupError('');
      setSetupSuccess('Setup code recognised. Tap Connect to finish.');
    }
  };

  const handleConnectCloud = async () => {
    const url = setupUrl.trim();
    const key = setupKey.trim();
    if (!url || !key) { setSetupError('Both the Supabase Project URL and Anon Key are required.'); return; }
    setTestingCloud(true);
    setSetupError('');
    setSetupSuccess('');
    const result = await testCloudConnection(url, key);
    setTestingCloud(false);
    if (!result.ok) { setSetupError(result.message); return; }
    applyCloudConfig(url, key);
    setSetupSuccess(result.message);
    onCloudConnected();
    window.setTimeout(() => setShowCloudSetup(false), 900);
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSignupSuccess('');
    if (!fullName.trim() || !email.trim() || !phone.trim() || password.length < 6) {
      setError('Please fill in Name, Email, Phone, and a Password (min 6 characters).');
      return;
    }
    setLoading(true);
    try {
      await registerStudent({
        fullName, email, phone, password, targetLevel, batchName,
        photoDataUrl: photoDataUrl || undefined,
      });
      // Save for auto-fill
      try { localStorage.setItem('nmt_saved_login', JSON.stringify({ email: email.trim().toLowerCase(), password })); } catch {}
      // Sign out and ask to sign in
      try { const { logoutStudent } = await import('../services/dataService'); await logoutStudent(); } catch {}
      setLoginId(email.trim().toLowerCase());
      setLoginPassword(password);
      setSignupSuccess('Sign up successful! Now sign in with your email and password.');
      setMode('login');
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign up failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSignupSuccess('');
    if (!loginId.trim().includes('@')) {
      setError('Please sign in with your email address.');
      return;
    }
    setLoading(true);
    try {
      const profile = await loginStudent(loginId.trim(), loginPassword);
      try { localStorage.setItem('nmt_saved_login', JSON.stringify({ email: loginId.trim().toLowerCase(), password: loginPassword })); } catch {}
      onAuthenticated(profile);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[82vh] max-w-md flex-col justify-center py-6">
      <div className="mb-5 text-center">
        <img src={`${import.meta.env.BASE_URL}logo.png`} alt="Nihongo Mock Test logo" className="mx-auto h-20 w-20 rounded-full object-cover shadow-md" />
        <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900">{isHostApp ? 'Nihongo Host Panel' : 'Nihongo Mock Test'}</h1>
        <p className="mt-1 text-xs text-slate-500">{isHostApp ? 'Host/Admin secure login' : 'NAT-TEST & JLPT Exam Portal • Secure Login'}</p>
      </div>

      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        {isHostApp ? (
          <form onSubmit={async (e) => {
            e.preventDefault();
            setError('');
            if (pin.trim() !== HOST_PIN) { setError('Incorrect PIN.'); return; }
            setLoading(true);
            try {
              const profile = await loginStudent(HOST_EMAIL, HOST_PASSWORD);
              onAuthenticated(profile);
            } catch (err) {
              // PIN is correct; let host enter panel even if cloud auth isn't ready yet.
              onAuthenticated({
                id: 'host_local',
                fullName: 'Host',
                email: HOST_EMAIL,
                phone: '',
                examineeNumber: 'HOST',
                targetLevel: 'HOST',
                batchName: '',
                role: 'host',
                createdAt: new Date().toISOString(),
              });
            } finally {
              setLoading(false);
            }
          }} className="space-y-4 text-xs">
            <div className="text-center">
              <div className="text-sm font-bold text-slate-900">Host Panel Access</div>
              <p className="mt-1 text-[11px] text-slate-500">Enter PIN to open host panel.</p>
            </div>
            {error && <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">{error}</div>}
            <div>
              <label className="mb-1 block font-semibold text-slate-700">PIN</label>
              <input type="password" inputMode="numeric" required autoFocus value={pin} onChange={(e) => setPin(e.target.value)} placeholder="Enter PIN" className="w-full rounded-xl border border-slate-200 px-3 py-3 text-center font-mono text-lg tracking-widest focus:border-red-500 focus:outline-none" />
            </div>
            <button type="submit" disabled={loading} className="w-full rounded-xl bg-red-600 py-3 text-sm font-bold text-white shadow-sm hover:bg-red-700 disabled:opacity-50">
              {loading ? 'Opening...' : 'Open Host Panel'}
            </button>
          </form>
        ) : (<>
        <div className="mb-5 grid grid-cols-2 rounded-2xl bg-slate-100 p-1">
          <button type="button" onClick={() => { setMode('login'); setError(''); }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}>
            <LogIn className="h-3.5 w-3.5" /> Sign In
          </button>
          <button type="button" onClick={() => { setMode('signup'); setError(''); }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${mode === 'signup' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}>
            <UserPlus className="h-3.5 w-3.5" /> Sign Up
          </button>
        </div>

        {error && <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">{error}</div>}
        {signupSuccess && <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">{signupSuccess}</div>}

        {mode === 'signup' ? (
          <form onSubmit={(e) => void handleSignup(e)} className="space-y-3 text-xs">
            <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3">
              <div className="h-16 w-14 shrink-0 overflow-hidden rounded-xl border border-slate-300 bg-white">
                {photoDataUrl ? <img src={photoDataUrl} alt="Preview" className="h-full w-full object-cover" /> : <div className="flex h-full w-full items-center justify-center text-slate-400"><Camera className="h-5 w-5" /></div>}
              </div>
              <div className="flex-1">
                <div className="font-semibold text-slate-800">Candidate Photo (for Marksheet)</div>
                <label className="mt-1.5 inline-block cursor-pointer rounded-lg bg-slate-900 px-3 py-1 text-[11px] font-semibold text-white hover:bg-slate-800">
                  {photoDataUrl ? 'Change Photo' : 'Upload Photo'}
                  <input type="file" accept="image/*" className="hidden" onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const compressed = await compressImageFile(file, 360, 0.8);
                    setPhotoDataUrl(compressed);
                  }} />
                </label>
              </div>
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-700">Full Name (Printed on Marksheet) *</label>
              <input type="text" required placeholder="e.g. MD NAZMUL HASAN" value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 focus:border-red-500 focus:outline-none" />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Email *</label>
                <input type="email" required placeholder="student@email.com" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 focus:border-red-500 focus:outline-none" />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Phone Number *</label>
                <input type="tel" required placeholder="+88017..." value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 focus:border-red-500 focus:outline-none" />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Target Level</label>
                <select value={targetLevel} onChange={(e) => setTargetLevel(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 font-jp focus:border-red-500 focus:outline-none">
                  <option value="5Q (N5相当)">5Q (N5相当)</option>
                  <option value="4Q (N4相当)">4Q (N4相当)</option>
                  <option value="3Q (N3相当)">3Q (N3相当)</option>
                  <option value="2Q (N2相当)">2Q (N2相当)</option>
                  <option value="1Q (N1相当)">1Q (N1相当)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Batch / Center (Optional)</label>
                <input type="text" placeholder="e.g. Dhaka Batch-01" value={batchName} onChange={(e) => setBatchName(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 focus:border-red-500 focus:outline-none" />
              </div>
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-700">Password *</label>
              <input type="password" required minLength={6} placeholder="Minimum 6 characters" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 focus:border-red-500 focus:outline-none" />
            </div>

            <button type="submit" disabled={loading} className="mt-2 w-full rounded-xl bg-red-600 py-3 text-sm font-bold text-white shadow-sm hover:bg-red-700 disabled:opacity-50">
              {loading ? 'Creating Account...' : 'Create Student Account'}
            </button>
            <p className="text-[10px] text-slate-500 text-center">Internet required. Your account is secured by Supabase Authentication.</p>
          </form>
        ) : (
          <form onSubmit={(e) => void handleLogin(e)} className="space-y-3 text-xs">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Email</label>
              <input type="email" required placeholder="student@email.com" value={loginId} onChange={(e) => setLoginId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 focus:border-red-500 focus:outline-none" />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Password</label>
              <input type="password" required placeholder="••••••" value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 focus:border-red-500 focus:outline-none" />
            </div>
            <button type="submit" disabled={loading} className="w-full rounded-xl bg-slate-900 py-3 text-sm font-bold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50">
              {loading ? 'Signing In...' : 'Sign In'}
            </button>
            <p className="text-[10px] text-slate-500 text-center">Host/Admin: sign in with your host email. Role is assigned by the administrator.</p>
          </form>
        )}
        </>)}

        {!isHostApp && (
        <div className="mt-5 space-y-2.5 border-t border-slate-100 pt-4 text-center">
          <button type="button" onClick={openCloudSetup}
            className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${cloudEnabled ? 'text-emerald-700 hover:text-emerald-800' : 'text-slate-500 hover:text-red-600'}`}>
            {cloudEnabled ? <Cloud className="h-3.5 w-3.5" /> : <CloudOff className="h-3.5 w-3.5" />}
            {cloudEnabled ? 'Cloud connected' : 'Connect to Center (Cloud)'}
          </button>
        </div>
        )}
      </div>

      {showCloudSetup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                {cloudEnabled ? <Cloud className="h-4 w-4 text-emerald-600" /> : <CloudOff className="h-4 w-4 text-slate-500" />}
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Connect to Center</h3>
                  <p className="text-[11px] text-slate-500">Secure cloud connection (Supabase).</p>
                </div>
              </div>
              <button type="button" onClick={() => setShowCloudSetup(false)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"><X className="h-5 w-5" /></button>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Center Setup Code</label>
                <textarea rows={2} value={setupCode} onChange={(e) => handleSetupCode(e.target.value)} placeholder="Paste the NMT1-... code" className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-[11px] focus:border-red-500 focus:outline-none" />
              </div>
              <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400"><span className="h-px flex-1 bg-slate-200" />or enter manually<span className="h-px flex-1 bg-slate-200" /></div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Supabase Project URL</label>
                <input type="text" value={setupUrl} onChange={(e) => setSetupUrl(e.target.value)} placeholder="https://xxxxx.supabase.co" className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono" />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Supabase Anon Key</label>
                <input type="password" value={setupKey} onChange={(e) => setSetupKey(e.target.value)} placeholder="sb_publishable_..." className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono" />
              </div>
              {setupError && <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-medium text-red-700">{setupError}</div>}
              {setupSuccess && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-medium text-emerald-700">{setupSuccess}</div>}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button type="button" disabled={testingCloud} onClick={() => void handleConnectCloud()} className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50">
                  {testingCloud ? 'Testing...' : 'Connect'}
                </button>
                <a href="https://supabase.com/dashboard" target="_blank" rel="noreferrer" className="ml-auto inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-red-600">
                  Supabase dashboard <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
