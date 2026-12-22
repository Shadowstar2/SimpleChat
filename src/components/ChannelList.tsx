import { Channel } from '../lib/supabase';
import { Hash } from 'lucide-react';

type ChannelListProps = {
  channels: Channel[]; active: Channel | null; userId: string;
  onSelect: (channel: Channel) => void; setMobileOpen: (open: boolean) => void;
  emptyText: string; search?: string;
};

export default function ChannelList({ channels, active, userId, onSelect, setMobileOpen, emptyText, search = '' }: ChannelListProps) {
  if (!channels.length) return <div className="side-empty">{emptyText}</div>;
  return <>{channels.filter(channel => !search || JSON.stringify(channel).toLowerCase().includes(search.toLowerCase())).map(channel => {
    const peer = channel.type === 'dm' ? channel.members?.find(member => member.user_id !== userId)?.profile : undefined;
    return <button key={channel.id} className={`nav-item ${channel.type === 'dm' ? 'dm-item' : ''} ${active?.id === channel.id ? 'selected' : ''}`} onClick={() => { onSelect(channel); setMobileOpen(false); }}>
      {channel.type === 'group' ? <><Hash size={16} /><span>{channel.name}</span></> : <><span className="avatar tiny">{(peer?.display_name || peer?.username || '?').slice(0, 1).toUpperCase()}</span><span>{peer?.display_name || peer?.username || 'Direct message'}</span><i /></>}
    </button>;
  })}</>;
}
