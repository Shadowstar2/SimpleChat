import { Plus, Search, Settings, LogOut, ChevronDown } from 'lucide-react';
import { Conversation, Profile } from '../lib/supabase';
import Brand from './Brand';
import ChannelList from './ChannelList';

type SidebarProps = {
  groups: Conversation[]; dms: Conversation[]; active: Conversation | null; profile: Profile | null;
  userId: string; email?: string; search: string; setSearch: (value: string) => void;
  mobileOpen: boolean; setMobileOpen: (value: boolean) => void;
  onSelect: (conversation: Conversation) => void;
  onHome: () => void;
  onOpenModal: (modal: 'group' | 'dm' | 'settings') => void;
  onLogout: () => void; clearError: () => void;
};

export default function Sidebar({ groups, dms, active, profile, userId, email, search, setSearch, mobileOpen, setMobileOpen, onSelect, onHome, onOpenModal, onLogout, clearError }: SidebarProps) {
  const open = (modal: 'group' | 'dm' | 'settings') => { clearError(); onOpenModal(modal); };
  return <aside className={`sidebar ${mobileOpen ? 'open' : ''}`}>
    <div className="workspace"><button className="workspace-home" onClick={onHome} aria-label="Go to SimpleChat home"><Brand className="workspace-logo" /><span>SimpleChat<small>your class space</small></span><ChevronDown size={15} /></button></div>
    <div className="side-scroll">
      <section className="side-section"><div className="section-head"><span>DIRECT MESSAGES</span><button title="New DM" onClick={() => open('dm')}><Plus size={16} /></button></div><div className="searchbox"><Search size={14} /><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Find a conversation" /></div><ChannelList conversations={dms} active={active} userId={userId} onSelect={onSelect} setMobileOpen={setMobileOpen} emptyText="Start a conversation with a classmate." search={search} /></section>
      <section className="side-section"><div className="section-head"><span>GROUP CHATS</span><button title="New group" onClick={() => open('group')}><Plus size={16} /></button></div><ChannelList conversations={groups} active={active} userId={userId} onSelect={onSelect} setMobileOpen={setMobileOpen} emptyText="Your group chats will show up here." /></section>
    </div>
    <div className="user-panel"><div className="avatar">{(profile?.display_name || email || 'U').slice(0, 1).toUpperCase()}</div><div className="user-meta"><strong>{profile?.display_name || 'Your profile'}</strong><span>@{profile?.username || 'loading'}</span></div><button title="Settings" onClick={() => open('settings')}><Settings size={17} /></button><button title="Sign out" onClick={onLogout}><LogOut size={17} /></button></div>
  </aside>;
}
