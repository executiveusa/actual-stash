import { useState, useEffect } from 'react';
import { api, type User } from './api';
import { Dashboard } from './components/Dashboard';
import { Landing } from './hero/Landing';

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const force3d = new URLSearchParams(window.location.search).get('3d') === '1';
    api
      .me()
      .then(({ user: u }) => {
        // When ?3d=1 is explicitly requested, stay on the 3D landing so the user
        // can experience the scroll & PIN cabin-opening animation fresh.
        if (!force3d) setUser(u);
      })
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  const handleLogout = async () => {
    await api.logout().catch(() => {});
    setUser(null);
  };

  if (loading) {
    return (
      <div className="loading">
        <h1 className="login-logo">Stash</h1>
        <div className="spinner" />
      </div>
    );
  }

  if (!user) {
    return <Landing onAuthenticated={(u) => setUser(u)} />;
  }

  return <Dashboard user={user} onLogout={handleLogout} />;
}
