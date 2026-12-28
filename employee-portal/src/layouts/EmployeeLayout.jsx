import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import {
  FiBell,
  FiCalendar,
  FiClock,
  FiHome,
  FiLogOut,
  FiMenu,
  FiUser,
  FiX
} from 'react-icons/fi';
import { useAuth } from '../context/AuthContext.jsx';
import api from '../services/api';
import { photoUrl } from '../utils/errors';

const links = [
  { to: '/employee/dashboard', label: 'Dashboard', icon: FiHome },
  { to: '/employee/profile', label: 'My Profile', icon: FiUser },
  { to: '/employee/attendance', label: 'Attendance', icon: FiClock },
  { to: '/employee/leaves/apply', label: 'Apply for Leave', icon: FiCalendar },
  { to: '/employee/leaves/history', label: 'Leave History', icon: FiCalendar },
  { to: '/employee/notifications', label: 'Notifications', icon: FiBell }
];

const titles = {
  '/employee/dashboard': 'Dashboard',
  '/employee/profile': 'My Profile',
  '/employee/attendance': 'Attendance',
  '/employee/leaves': 'Leave History',
  '/employee/leaves/history': 'Leave History',
  '/employee/leaves/apply': 'Apply for Leave',
  '/employee/notifications': 'Notifications'
};

export default function EmployeeLayout() {
  const { employee, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const todayLabel = new Date().toLocaleDateString(undefined, {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });

  useEffect(() => {
    setOpen(false);
    setMenuOpen(false);
    api.get('/employee/notifications')
      .then((response) => setUnread(response.data.data.unread || 0))
      .catch(() => setUnread(0));
  }, [location.pathname]);

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="portal-shell">
      <aside className={`portal-sidebar ${open ? 'is-open' : ''}`} aria-label="Employee menu">
        <div className="portal-brand">
          <span>EMS</span>
          <div>
            <strong>Employee Portal</strong>
            <small>Self-service</small>
          </div>
          <button className="portal-sidebar-close" type="button" aria-label="Close menu" onClick={() => setOpen(false)}>
            <FiX />
          </button>
        </div>
        <nav>
          {links.map((link) => {
            const Icon = link.icon;
            return (
              <NavLink key={link.to} to={link.to} className={({ isActive }) => (isActive ? 'is-active' : '')}>
                <Icon aria-hidden="true" />
                <span>{link.label}</span>
              </NavLink>
            );
          })}
        </nav>
        <button className="portal-logout" type="button" onClick={handleLogout}>
          <FiLogOut aria-hidden="true" />
          <span>Logout</span>
        </button>
      </aside>
      {open ? <button className="portal-backdrop" type="button" aria-label="Close menu" onClick={() => setOpen(false)} /> : null}
      <div className="portal-main">
        <header className="portal-topbar">
          <div className="portal-topbar-brand">
            <button className="icon-button d-lg-none" type="button" aria-label="Open menu" onClick={() => setOpen(true)}>
              <FiMenu />
            </button>
            <div>
              <p className="eyebrow">Employee Management System</p>
              <h1>{titles[location.pathname] || 'Employee Portal'}</h1>
            </div>
          </div>
          <div className="portal-topbar-actions">
            <NavLink to="/employee/notifications" className="icon-button" aria-label="Notifications">
              <FiBell />
              {unread > 0 ? <span className="notify-count">{unread}</span> : null}
            </NavLink>
            <span className="portal-date">{todayLabel}</span>
            <div className="portal-menu">
              <button className="portal-user" type="button" onClick={() => setMenuOpen((value) => !value)} aria-expanded={menuOpen} aria-label="Account menu">
                <img src={photoUrl(employee)} alt="" />
                <span>{employee.name}</span>
              </button>
              {menuOpen ? (
                <div className="portal-menu-panel">
                  <NavLink to="/employee/profile" onClick={() => setMenuOpen(false)}>My Profile</NavLink>
                  <button type="button" onClick={handleLogout}>Logout</button>
                </div>
              ) : null}
            </div>
          </div>
        </header>
        <main className="portal-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
