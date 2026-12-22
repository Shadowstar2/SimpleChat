import { MessageCircle } from 'lucide-react';

export default function ConfigMissing() {
  return (
    <div className="config">
      <div className="brand"><span className="brand-icon"><MessageCircle /></span><b>simplechat</b></div>
      <h1>Almost there.</h1>
      <p>Add your Supabase project URL and anon key to <code>.env</code>, run the SQL migration, then restart the app.</p>
    </div>
  );
}
