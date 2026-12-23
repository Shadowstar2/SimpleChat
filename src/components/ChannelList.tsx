import { Conversation } from '../lib/supabase';
import { Hash } from 'lucide-react';

type ChannelListProps = {
  conversations: Conversation[]; active: Conversation | null; userId: string;
  onSelect: (conversation: Conversation) => void; setMobileOpen: (open: boolean) => void;
  emptyText: string; search?: string;
};

export default function ChannelList({ conversations, active, userId, onSelect, setMobileOpen, emptyText, search = '' }: ChannelListProps) {
  if (!conversations.length) return <div className="side-empty">{emptyText}</div>;
  return <>{conversations.filter(conversation => !search || JSON.stringify(conversation).toLowerCase().includes(search.toLowerCase())).map(conversation => {
    const peer = !conversation.is_group ? conversation.members?.find(member => member.user_id !== userId)?.profile : undefined;
    return <button key={conversation.id} className={`nav-item ${!conversation.is_group ? 'dm-item' : ''} ${active?.id === conversation.id ? 'selected' : ''}`} onClick={() => { onSelect(conversation); setMobileOpen(false); }}>
      {conversation.is_group ? <><Hash size={16} /><span>{conversation.name}</span></> : <><span className="avatar tiny">{(peer?.display_name || peer?.username || '?').slice(0, 1).toUpperCase()}</span><span>{peer?.display_name || peer?.username || 'Direct message'}</span><i /></>}
    </button>;
  })}</>;
}
