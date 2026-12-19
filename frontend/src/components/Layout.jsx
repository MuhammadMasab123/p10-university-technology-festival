import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const ROLE_LINKS = {
  Participant: [
    ['/participant', 'Participant Dashboard'],
    ['/my-entries', 'My Entries'],
    ['/my-sessions', 'My Sessions'],
    ['/statements', 'Statements'],
    ['/my-teams', 'My Teams'],
    ['/invitations', 'Invitations'],
    ['/notices', 'Notices'],
    ['/profile', 'My Profile']
  ],
  Organizer: [
    ['/organizer', 'Organizer Dashboard'],
    ['/organizer/events', 'Manage Events'],
    ['/notices', 'Notices']
  ],
  Administrator: [
    ['/admin', 'Admin Dashboard'],
    ['/admin/users', 'Users'],
    ['/admin/operations', 'Operations']
  ],
  Judge: [['/judge', 'Judge']]
};

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const navClass = ({ isActive }) =>
    `rounded-full px-3 py-2 text-sm font-semibold transition ${isActive ? 'bg-white text-slate-950' : 'text-slate-300 hover:bg-white/10 hover:text-white'}`;

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,rgba(34,211,238,.18),transparent_35%),radial-gradient(circle_at_top_right,rgba(139,92,246,.2),transparent_35%)]">
      <header className="sticky top-0 z-40 border-b border-white/10 bg-ink/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-3" aria-label="P10 Festival Home">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-accent to-violet font-black">P10</span>
            <span>
              <span className="block font-extrabold tracking-tight">University Technology Festival</span>
              <span className="block text-xs text-slate-400">Profile ID: P10 · Asia/Karachi · PKR</span>
            </span>
          </Link>
          <nav className="flex flex-wrap items-center gap-1" aria-label="Main navigation">
            <NavLink className={navClass} to="/" end>Home</NavLink>
            <NavLink className={navClass} to="/events">Events</NavLink>
            <NavLink className={navClass} to="/program">Program</NavLink>
            <NavLink className={navClass} to="/results">Results</NavLink>
            {user && (ROLE_LINKS[user.role] || []).map(([to, label]) => (
              <NavLink key={to} className={navClass} to={to} end={to === '/organizer' || to === '/admin'}>
                {label}
              </NavLink>
            ))}
            {!user && <NavLink className={navClass} to="/sign-in">Sign In</NavLink>}
            {!user && <Link className="btn-primary !px-4 !py-2" to="/register">Register</Link>}
            {user && (
              <>
                <span className="hidden rounded-full border border-white/10 px-3 py-2 text-sm text-slate-300 md:inline">
                  {user.name} · {user.role}
                </span>
                <button
                  className="btn-secondary !px-4 !py-2"
                  onClick={() => { logout(); navigate('/'); }}
                >
                  <LogOut size={16} /> Sign Out
                </button>
              </>
            )}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8"><Outlet /></main>
      <footer className="border-t border-white/10 py-8 text-center text-sm text-slate-400">
        P10 · University Technology Festival · Asia/Karachi
      </footer>
    </div>
  );
}
