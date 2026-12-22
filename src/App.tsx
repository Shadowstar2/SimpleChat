import { FormEvent, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import ConfigMissing from './components/ConfigMissing';
import AuthScreen from './components/AuthScreen';
import Sidebar from './components/Sidebar';
import MessagePane from './components/MessagePane';
import ChatDialog from './components/ChatDialog';
import { supabase, Profile, Channel, Message } from './lib/supabase';

type AuthMode = 'login' | 'signup' | 'username';
type Modal = 'group' | 'dm' | 'settings' | null;

function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [active, setActive] = useState<Channel | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [modal, setModal] = useState<Modal>(null);
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [authError, setAuthError] = useState('');
  const [busy, setBusy] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!supabase) return;

    const cleanAuthUrl = () => window.history.replaceState(
      {},
      document.title,
      window.location.pathname === '/auth/callback' ? '/' : window.location.pathname,
    );
    const callbackPath = window.location.pathname === '/auth/callback';
    const searchParams = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const hasOAuthReturn = callbackPath
      || searchParams.has('code')
      || searchParams.has('error')
      || hashParams.has('access_token')
      || hashParams.has('refresh_token')
      || hashParams.has('error')
      || window.location.href.endsWith('#');

    if (callbackPath) {
      const code = searchParams.get('code');
      cleanAuthUrl();
      if (code) {
        void supabase.auth.exchangeCodeForSession(code).then(({ data }) => setSession(data.session));
      }
    } else if (searchParams.has('error') || hashParams.has('error')) {
      cleanAuthUrl();
    }

    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (hasOAuthReturn) cleanAuthUrl();
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession && hasOAuthReturn) cleanAuthUrl();
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!supabase || !session) return;
    void loadProfile();
    void loadChannels();
  }, [session]);

  async function loadProfile() {
    if (!supabase || !session) return;
    const { data } = await supabase.from('profiles').select('*').eq('id', session.user.id).single();
    if (data) {
      setProfile(data);
      setUsername(data.username);
      setDisplayName(data.display_name);
    }
  }

  async function loadChannels() {
    if (!supabase || !session) return;
    const { data } = await supabase.from('channel_members').select('channel:channels(*, channel_members(user_id, profile:profiles(*)))').eq('user_id', session.user.id);
    const list = (data || []).map((row: any) => row.channel).filter(Boolean);
    setChannels(list);
    if (list.length && !active) setActive(list[0]);
  }

  useEffect(() => {
    if (!supabase || !session || !active) return;
    const client = supabase;
    let live = true;
    void client.from('messages').select('*, profile:profiles(*)').eq('channel_id', active.id).order('created_at').then(({ data }) => {
      if (live) setMessages(data || []);
    });
    const channel = client.channel('messages:' + active.id).on('postgres_changes', {
      event: '*', schema: 'public', table: 'messages', filter: `channel_id=eq.${active.id}`,
    }, () => {
      void client.from('messages').select('*, profile:profiles(*)').eq('channel_id', active.id).order('created_at').then(({ data }) => {
        if (live) setMessages(data || []);
      });
    }).subscribe();
    return () => { live = false; void client.removeChannel(channel); };
  }, [session, active]);

  async function auth(event: FormEvent) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setAuthError('');
    try {
      if (authMode === 'username') {
        const response = await fetch('/api/auth/username-login', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ username: username.toLowerCase(), password }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Login failed');
        const { error } = await supabase.auth.setSession(result.session);
        if (error) throw error;
      } else if (authMode === 'signup') {
        const { error } = await supabase.auth.signUp({ email, password, options: { data: { display_name: email.split('@')[0] } } });
        if (error) throw error;
        setAuthError('Account created. Check your email if confirmation is enabled.');
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (error: unknown) {
      setAuthError(error instanceof Error ? error.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    if (!supabase) return;
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } });
    if (error) setAuthError(error.message);
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!supabase || !active || !session || !draft.trim()) return;
    const body = draft.trim();
    setDraft('');
    await supabase.from('messages').insert({ channel_id: active.id, user_id: session.user.id, body });
  }

  async function createChannel(event: FormEvent) {
    event.preventDefault();
    if (!supabase || !session || !modal) return;
    const form = new FormData(event.currentTarget as HTMLFormElement);
    const name = String(form.get('name') || '').trim();
    const target = String(form.get('target') || '').trim().replace(/^@/, '').toLowerCase();
    try {
      let memberIds = [session.user.id];
      let channelName = name;
      if (modal === 'dm') {
        const { data, error } = await supabase.from('profiles').select('id,username,display_name').eq('username', target).single();
        if (error || !data) throw new Error('No user found with that username.');
        memberIds.push(data.id);
        channelName = '';
      } else {
        const usernames = String(form.get('members') || '').split(',').map(value => value.trim().replace(/^@/, '').toLowerCase()).filter(Boolean);
        if (usernames.length) {
          const { data } = await supabase.from('profiles').select('id,username').in('username', usernames);
          memberIds.push(...(data || []).map(person => person.id));
        }
      }
      const { data: channelId, error } = await supabase.rpc('create_channel', {
        p_type: modal === 'dm' ? 'dm' : 'group', p_name: channelName, p_member_ids: [...new Set(memberIds)],
      });
      if (error) throw error;
      await loadChannels();
      setModal(null);
      setActive(channels.find(channel => channel.id === channelId) || null);
    } catch (error: unknown) {
      setAuthError(error instanceof Error ? error.message : 'Could not create chat.');
    }
  }

  async function saveSettings(event: FormEvent) {
    event.preventDefault();
    if (!supabase || !session) return;
    setAuthError('');
    const normalized = username.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(normalized)) {
      setAuthError('Username must be 3–20 characters: letters, numbers, underscores.');
      return;
    }
    if (!displayName.trim() || displayName.trim().length > 32) {
      setAuthError('Display name must be 1–32 characters.');
      return;
    }
    const { error } = await supabase.from('profiles').update({ username: normalized, display_name: displayName.trim() }).eq('id', session.user.id);
    if (error) { setAuthError(error.message); return; }
    if (password) {
      const { error: passwordError } = await supabase.auth.updateUser({ password });
      if (passwordError) { setAuthError(passwordError.message); return; }
    }
    setModal(null);
    void loadProfile();
  }

  async function logout() {
    await supabase?.auth.signOut();
    setProfile(null);
    setChannels([]);
    setActive(null);
  }

  if (!supabase) return <ConfigMissing />;
  if (!session) return <AuthScreen authMode={authMode} setAuthMode={setAuthMode} email={email} setEmail={setEmail} username={username} setUsername={setUsername} password={password} setPassword={setPassword} authError={authError} busy={busy} onSubmit={auth} onGoogle={google} clearError={() => setAuthError('')} />;

  const groups = channels.filter(channel => channel.type === 'group');
  const dms = channels.filter(channel => channel.type === 'dm');
  const title = active?.type === 'dm'
    ? (active.members || []).filter(member => member.user_id !== session.user.id).map(member => member.profile?.display_name || member.profile?.username).join(', ') || 'Direct message'
    : active?.name || 'Choose a channel';
  const openModal = (nextModal: Modal) => setModal(nextModal);

  return <div className="app-shell">
    <Sidebar groups={groups} dms={dms} active={active} profile={profile} userId={session.user.id} email={session.user.email} search={search} setSearch={setSearch} mobileOpen={mobileOpen} setMobileOpen={setMobileOpen} onSelect={setActive} onOpenModal={openModal} onLogout={logout} clearError={() => setAuthError('')} />
    <MessagePane active={active} title={title} messages={messages} currentUserId={session.user.id} mobileOpen={mobileOpen} setMobileOpen={setMobileOpen} draft={draft} setDraft={setDraft} onSend={send} onNewChat={() => setModal(active?.type === 'group' ? 'group' : 'dm')} onNewGroup={() => setModal('group')} onNewDm={() => setModal('dm')} />
    {modal && <ChatDialog modal={modal} setModal={setModal} username={username} setUsername={setUsername} displayName={displayName} setDisplayName={setDisplayName} password={password} setPassword={setPassword} authError={authError} onSaveSettings={saveSettings} onCreateChannel={createChannel} />}
  </div>;
}

export default App;
