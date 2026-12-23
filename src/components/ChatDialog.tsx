import { FormEvent } from 'react';
import { X } from 'lucide-react';

type Modal = 'group' | 'dm' | 'settings' | null;
type ChatDialogProps = {
  modal: Exclude<Modal, null>;
  setModal: (modal: Modal) => void;
  username: string; setUsername: (value: string) => void;
  displayName: string; setDisplayName: (value: string) => void;
  password: string; setPassword: (value: string) => void;
  authError: string;
  onSaveSettings: (event: FormEvent) => void;
  onCreateConversation: (event: FormEvent) => void;
};

export default function ChatDialog({ modal, setModal, username, setUsername, displayName, setDisplayName, password, setPassword, authError, onSaveSettings, onCreateConversation }: ChatDialogProps) {
  return <div className="modal-backdrop" onMouseDown={event => event.target === event.currentTarget && setModal(null)}>
    <section className="modal"><div className="modal-head"><div><h2>{modal === 'group' ? 'Bring people together' : modal === 'dm' ? 'Find your classmate' : 'Your profile'}</h2><p>{modal === 'settings' ? 'Make your name yours and manage sign-in.' : modal === 'dm' ? 'Look up a classmate by their username.' : 'Start a new place to chat.'}</p></div><button className="icon-btn" onClick={() => setModal(null)}><X size={18} /></button></div>
      {modal === 'settings' ? <form className="stack" onSubmit={onSaveSettings}>
        <label>Username<input required value={username} onChange={event => setUsername(event.target.value)} maxLength={20} /><small>Letters, numbers, and underscores · 3–20 characters</small></label>
        <label>Display name<input required value={displayName} onChange={event => setDisplayName(event.target.value)} maxLength={32} /><small>Shown to people in your chats</small></label>
        <div className="form-rule" /><div className="setting-note">Set a password to sign in with your username on future visits.</div>
        <label>New password<input type="password" value={password} onChange={event => setPassword(event.target.value)} minLength={6} placeholder="Leave blank to keep current password" /></label>
        {authError && <div className="notice">{authError}</div>}
        <div className="modal-actions"><button type="button" className="secondary" onClick={() => setModal(null)}>Cancel</button><button className="primary">Save changes</button></div><div className="modal-version">SimpleChat v1.0.0</div>
      </form> : <form className="stack" onSubmit={onCreateConversation}>
        <label>{modal === 'dm' ? 'Classmate username' : 'Group name'}<input name={modal === 'dm' ? 'target' : 'name'} required placeholder={modal === 'dm' ? 'e.g. alex_2' : 'e.g. Biology study group'} autoFocus /></label>
        {modal === 'group' && <label>Invite by username <span className="optional">optional</span><input name="members" placeholder="@alex, @sam, @jordan" /><small>Separate usernames with commas.</small></label>}
        {authError && <div className="notice">{authError}</div>}
        <div className="modal-actions"><button type="button" className="secondary" onClick={() => setModal(null)}>Cancel</button><button className="primary">{modal === 'dm' ? 'Start conversation' : 'Create group'}</button></div>
      </form>}
    </section>
  </div>;
}

