import { FormEvent } from 'react';
import { Sparkles } from 'lucide-react';
import Brand from './Brand';

type AuthMode = 'login' | 'signup';
type AuthScreenProps = {
  authMode: AuthMode;
  setAuthMode: (mode: AuthMode) => void;
  email: string;
  setEmail: (email: string) => void;
  username: string;
  setUsername: (username: string) => void;
  password: string;
  setPassword: (password: string) => void;
  authError: string;
  busy: boolean;
  onSubmit: (event: FormEvent) => void;
  onGoogle: () => void;
  clearError: () => void;
};

export default function AuthScreen({ authMode, setAuthMode, email, setEmail, username, setUsername, password, setPassword, authError, busy, onSubmit, onGoogle, clearError }: AuthScreenProps) {
  return (
    <main className="auth-page">
      <div className="auth-card">
        <div className="brand"><Brand className="brand-logo" /><b>simplechat</b></div>
        <div className="welcome">
          <div className="eyebrow"><Sparkles size={14} /> YOUR PEOPLE, IN ONE PLACE</div>
          <h1>{authMode === 'signup' ? 'Make yourself at home.' : 'Good to see you.'}</h1>
          <p>Catch up with your classmates and keep the conversation going.</p>
        </div>
        <button className="google" onClick={onGoogle}><span className="gmark">G</span> Continue with Google</button>
        <div className="divider"><span>or use your username</span></div>
        <form onSubmit={onSubmit} className="stack">
          <label>Username
            <input required value={username} onChange={event => setUsername(event.target.value)} placeholder="your_handle" autoComplete="username" minLength={3} maxLength={20} />
            <small>3–20 characters: lowercase letters, numbers, underscores</small>
          </label>
          <label>Password<input required type="password" value={password} onChange={event => setPassword(event.target.value)} placeholder="At least 6 characters" autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'} minLength={6} /></label>
          <label>Email <span className="optional">optional</span><input type="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@gmail.com" autoComplete="email" /></label>
          {authError && <div className="notice">{authError}</div>}
          <button className="primary" disabled={busy}>{busy ? 'Working…' : authMode === 'signup' ? 'Create account' : 'Sign in'}</button>
        </form>
        <div className="auth-links">
          {authMode === 'login'
            ? <button onClick={() => { setAuthMode('signup'); clearError(); }}>Create an account</button>
            : <button onClick={() => { setAuthMode('login'); clearError(); }}>Back to sign in</button>}
        </div>
        <small>By continuing, you agree to keep your class conversations kind.</small>
      </div>
    </main>
  );
}

