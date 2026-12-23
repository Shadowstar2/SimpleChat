import { FormEvent, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import ConfigMissing from './components/ConfigMissing';
import AuthScreen from './components/AuthScreen';
import Sidebar from './components/Sidebar';
import MessagePane from './components/MessagePane';
import ChatDialog from './components/ChatDialog';
import { supabase, Profile, Conversation, Message } from './lib/supabase';

type AuthMode = 'login' | 'signup';
type Modal = 'group' | 'dm' | 'settings' | null;

function formatSupabaseError(error: unknown): string {
  if (typeof error !== 'object' || error === null) return String(error);
  const detail = error as { message?: unknown; code?: unknown; details?: unknown };
  const parts = [
    typeof detail.message === 'string' ? detail.message : String(error),
    detail.code ? `Code: ${String(detail.code)}` : null,
    detail.details ? `Details: ${String(detail.details)}` : null,
  ];
  return parts.filter(Boolean).join(' · ');
}

function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [active, setActive] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [chatError, setChatError] = useState('');
  const [draft, setDraft] = useState('');
  const [modal, setModal] = useState<Modal>(null);
  const [authMode, setAuthMode] = useState<AuthMode>(() => window.location.pathname === '/register' ? 'signup' : 'login');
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
    const onPopState = () => {
      if (window.location.pathname === '/login') setAuthMode('login');
      if (window.location.pathname === '/register') setAuthMode('signup');
      if (window.location.pathname === '/') setAuthMode('login');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (session && (window.location.pathname === '/login' || window.location.pathname === '/register')) {
      window.history.replaceState({}, document.title, '/');
    }
  }, [session]);

  useEffect(() => {
    if (!supabase || !session) return;
    const metadataUsername = session.user.user_metadata?.username;
    const normalizedUsername = typeof metadataUsername === 'string' ? metadataUsername.trim().toLowerCase() : '';
    void (async () => {
      if (/^[a-z0-9_]{3,20}$/.test(normalizedUsername)) {
        const { error } = await supabase.from('profiles').update({ username: normalizedUsername, updated_at: new Date().toISOString() }).eq('id', session.user.id);
        if (error) console.error('Failed to sync the signup username to the profile', error);
      }
      await loadProfile();
      await loadConversations();
    })();
  }, [session]);

  async function loadProfile() {
    if (!supabase || !session) return;
    const { data } = await supabase.from('profiles').select('id,username,display_name,updated_at').eq('id', session.user.id).single();
    if (data) {
      setProfile(data);
      setUsername(data.username);
      setDisplayName(data.display_name);
    }
  }

  async function loadConversations(): Promise<Conversation[]> {
    if (!supabase || !session) return [];
    const { data, error } = await supabase.from('conversation_members')
      .select('conversation:conversations(id,is_group,name,created_by,created_at,members:conversation_members(user_id))')
      .eq('user_id', session.user.id);
    if (error) {
      console.error('Failed to load conversations', error);
      return [];
    }
    const conversationsWithoutProfiles = (data || []).map((row: any) => row.conversation).filter(Boolean) as Conversation[];
    const memberIds = [...new Set(conversationsWithoutProfiles.flatMap(conversation => (conversation.members || []).map(member => member.user_id)))];
    const { data: profiles, error: profilesError } = memberIds.length
      ? await supabase.from('profiles').select('id,username,display_name,updated_at').in('id', memberIds)
      : { data: [], error: null };
    if (profilesError) console.error('Failed to load conversation profiles', profilesError);
    const profileById = new Map((profiles || []).map(profile => [profile.id, profile as Profile]));
    const list = conversationsWithoutProfiles.map(conversation => ({
      ...conversation,
      members: (conversation.members || []).map(member => ({ ...member, profile: profileById.get(member.user_id) || null })),
    }));
    setConversations(list);
    if (list.length && !active) setActive(list[0]);
    return list;
  }

  async function loadMessages(conversationId: string, isLive: () => boolean = () => true) {
    if (!supabase) return;
    const { data, error } = await supabase.from('messages')
      .select('id,conversation_id,sender_id,body,created_at')
      .eq('conversation_id', conversationId).order('created_at');
    if (error) {
      console.error('Failed to load messages', error);
      return;
    }
    const senderIds = [...new Set((data || []).map(message => message.sender_id))];
    const { data: profiles, error: profilesError } = senderIds.length
      ? await supabase.from('profiles').select('id,username,display_name,updated_at').in('id', senderIds)
      : { data: [], error: null };
    if (profilesError) console.error('Failed to load message profiles', profilesError);
    const profileById = new Map((profiles || []).map(profile => [profile.id, profile as Profile]));
    if (isLive()) setMessages((data || []).map(message => ({ ...message, profile: profileById.get(message.sender_id) || null })));
  }

  useEffect(() => {
    if (!supabase || !session || !active) return;
    const client = supabase;
    let live = true;
    void loadMessages(active.id, () => live);
    const channel = client.channel('messages:' + active.id).on('postgres_changes', {
      event: '*', schema: 'public', table: 'messages', filter: `conversation_id=eq.${active.id}`,
    }, () => {
      void loadMessages(active.id, () => live);
    }).subscribe();
    return () => { live = false; void client.removeChannel(channel); };
  }, [session, active]);

  async function auth(event: FormEvent) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setAuthError('');
    try {
      const normalizedUsername = username.trim().toLowerCase();
      if (!/^[a-z0-9_]{3,20}$/.test(normalizedUsername)) {
        throw new Error('Username must be 3–20 characters and use only lowercase letters, numbers, or underscores.');
      }
      setUsername(normalizedUsername);
      const syntheticEmail = `${normalizedUsername}@users.simplechat.app`;

      if (authMode === 'signup') {
        const { data: isUsernameAvailable, error: availabilityError } = await supabase.rpc('is_username_available', {
          p_username: normalizedUsername,
        });
        if (availabilityError) {
          console.error('Username availability RPC failed', availabilityError);
          throw new Error(availabilityError.message);
        }
        if (isUsernameAvailable !== true) throw new Error('That username is already taken. Choose another username.');

        const signupEmail = email.trim() || syntheticEmail;
        const { data, error } = await supabase.auth.signUp({
          email: signupEmail,
          password,
          options: { data: { username: normalizedUsername, display_name: normalizedUsername } },
        });
        if (error) throw error;
        if (!data.session) {
          setAuthError(email.trim()
            ? 'Account created. Check your email to confirm your account.'
            : 'Account created, but Supabase email confirmation is enabled. Turn off email confirmations to use username-only signup, or add a real email address.');
        }
      } else {
        if (email.trim()) {
          const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
          if (error) throw error;
        } else {
          const { error: syntheticLoginError } = await supabase.auth.signInWithPassword({ email: syntheticEmail, password });
          if (syntheticLoginError) {
            if (syntheticLoginError.code === 'email_not_confirmed') throw syntheticLoginError;
            const response = await fetch('/api/auth/username-login', {
              method: 'POST', headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ username: normalizedUsername, password }),
            });
            const result = await response.json().catch(() => ({})) as { error?: string; session?: Parameters<typeof supabase.auth.setSession>[0] };
            if (!response.ok || !result.session) throw new Error(result.error || syntheticLoginError.message);
            const { error } = await supabase.auth.setSession(result.session);
            if (error) throw error;
          }
        }
      }
    } catch (error: unknown) {
      console.error('SimpleChat authentication failed', error);
      setAuthError(formatSupabaseError(error));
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
    await supabase.from('messages').insert({ conversation_id: active.id, sender_id: session.user.id, body });
  }

  async function createConversation(event: FormEvent) {
    event.preventDefault();
    if (!supabase || !session || !modal) return;
    setAuthError('');
    const form = new FormData(event.currentTarget as HTMLFormElement);
    const name = String(form.get('name') || '').trim();
    try {
      let conversationId: string;
      if (modal === 'dm') {
        const normalizedUsername = String(form.get('target') || '').trim().replace(/^@+/, '').toLowerCase();
        const escapedUsername = normalizedUsername.replace(/[\\%_]/g, '\\$&');
        const { data: targetProfile, error } = await supabase.from('profiles')
          .select('id,username,display_name,updated_at').ilike('username', escapedUsername).limit(1).maybeSingle();
        if (error) throw error;
        if (!targetProfile) throw new Error('No user found with that username.');
        if (targetProfile.id === session.user.id) throw new Error("You can't start a DM with yourself");
        const { data, error: dmError } = await supabase.rpc('get_or_create_dm', { p_other_user_id: targetProfile.id });
        if (dmError) throw dmError;
        conversationId = data;
      } else {
        const usernames = String(form.get('members') || '').split(',').map(value => value.trim().replace(/^@+/, '').toLowerCase()).filter(Boolean);
        let memberIds = [session.user.id];
        if (usernames.length) {
          const { data, error } = await supabase.from('profiles').select('id,username,display_name,updated_at').in('username', usernames);
          if (error) throw error;
          memberIds = [...new Set([...memberIds, ...(data || []).map(person => person.id)])];
        }
        const { data, error } = await supabase.rpc('create_group_chat', { p_name: name, p_member_ids: memberIds });
        if (error) throw error;
        conversationId = data;
      }
      const list = await loadConversations();
      setModal(null);
      setActive(list.find(conversation => conversation.id === conversationId) || null);
    } catch (error: unknown) {
      console.error('Failed to create conversation', error);
      setAuthError(formatSupabaseError(error));
    }
  }

  async function leaveConversation() {
    if (!supabase || !active || !active.is_group) return;
    setChatError('');
    try {
      const { error } = await supabase.rpc('leave_conversation', { p_conversation_id: active.id });
      if (error) throw error;
      const nextConversations = await loadConversations();
      setActive(nextConversations[0] || null);
    } catch (error: unknown) {
      console.error('Failed to leave conversation', error);
      setChatError(formatSupabaseError(error));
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
    const { error } = await supabase.from('profiles').update({ username: normalized, display_name: displayName.trim(), updated_at: new Date().toISOString() }).eq('id', session.user.id);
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
    setConversations([]);
    setActive(null);
  }

  if (!supabase) return <ConfigMissing />;
  if (!session) return <AuthScreen authMode={authMode} setAuthMode={changeAuthMode} email={email} setEmail={setEmail} username={username} setUsername={setUsername} password={password} setPassword={setPassword} authError={authError} busy={busy} onSubmit={auth} onGoogle={google} clearError={() => setAuthError('')} />;

  const groups = conversations.filter(conversation => conversation.is_group);
  const dms = conversations.filter(conversation => !conversation.is_group);
  const title = active && !active.is_group
    ? (active.members || []).filter(member => member.user_id !== session.user.id).map(member => member.profile?.display_name || member.profile?.username).join(', ') || 'Direct message'
    : active?.name || 'Choose a channel';
  const openModal = (nextModal: Modal) => setModal(nextModal);
  function changeAuthMode(mode: AuthMode) {
    setAuthMode(mode);
    window.history.pushState({}, document.title, mode === 'signup' ? '/register' : '/login');
    setAuthError('');
  }
  const goHome = () => {
    setActive(null);
    setMessages([]);
    setChatError('');
    setMobileOpen(false);
  };

  return <div className="app-shell">
    <Sidebar groups={groups} dms={dms} active={active} profile={profile} userId={session.user.id} email={session.user.email} search={search} setSearch={setSearch} mobileOpen={mobileOpen} setMobileOpen={setMobileOpen} onSelect={setActive} onHome={goHome} onOpenModal={openModal} onLogout={logout} clearError={() => setAuthError('')} />
    <MessagePane active={active} title={title} messages={messages} currentUserId={session.user.id} mobileOpen={mobileOpen} setMobileOpen={setMobileOpen} draft={draft} setDraft={setDraft} onSend={send} onNewChat={() => setModal(active?.is_group ? 'group' : 'dm')} onNewGroup={() => setModal('group')} onNewDm={() => setModal('dm')} onLeaveGroup={leaveConversation} chatError={chatError} />
    {modal && <ChatDialog modal={modal} setModal={setModal} username={username} setUsername={setUsername} displayName={displayName} setDisplayName={setDisplayName} password={password} setPassword={setPassword} authError={authError} onSaveSettings={saveSettings} onCreateConversation={createConversation} />}
  </div>;
}

export default App;


