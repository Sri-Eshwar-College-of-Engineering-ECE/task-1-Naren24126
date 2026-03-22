import React, { createContext, useContext, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';

// --- Auth Context ---
const AuthCtx = createContext(null);
const useAuth = () => useContext(AuthCtx);

function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const t = localStorage.getItem('accessToken');
    return t ? JSON.parse(atob(t.split('.')[1])) : null;
  });

  const login = async (email, password) => {
    const res = await fetch('/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const { accessToken, refreshToken } = await res.json();
    localStorage.setItem('accessToken', accessToken);
    localStorage.setItem('refreshToken', refreshToken);
    setUser(JSON.parse(atob(accessToken.split('.')[1])));
  };

  const logout = () => {
    localStorage.clear();
    setUser(null);
  };

  return <AuthCtx.Provider value={{ user, login, logout }}>{children}</AuthCtx.Provider>;
}

// --- Protected Route ---
const Protected = ({ children, roles }) => {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/dashboard" />;
  return children;
};

// --- Pages (stubs) ---
const Login        = () => { const { login } = useAuth(); return <div>Login Page</div>; };
const Dashboard    = () => <div>Dashboard</div>;
const Appointments = () => <div>Appointments</div>;
const Records      = () => <div>Medical Records</div>;
const Profile      = () => <div>Patient Profile</div>;
const AdminPanel   = () => <div>Admin Panel</div>;

// --- App Router ---
export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/dashboard"    element={<Protected><Dashboard /></Protected>} />
          <Route path="/appointments" element={<Protected><Appointments /></Protected>} />
          <Route path="/records"      element={<Protected roles={['patient','doctor']}><Records /></Protected>} />
          <Route path="/profile"      element={<Protected><Profile /></Protected>} />
          <Route path="/admin"        element={<Protected roles={['admin']}><AdminPanel /></Protected>} />
          <Route path="*"             element={<Navigate to="/dashboard" />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
