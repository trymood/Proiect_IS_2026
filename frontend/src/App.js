import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Home from './components/Home';
import Auth from './components/Auth';
import Profile from './components/Profile';
import AdminDashboard from './components/AdminDashboard';
import Groups from './components/Groups';
import PublicProfile from './components/PublicProfile';
import GroupPage from './components/GroupPage';

function App() {
  return (
    <Router>
      <div>
        <Routes>
          {/* Pagina de inceput */}
          <Route path="/" element={<Home />} />
          
          {/* Rutele noastre principale */}
          <Route path="/auth" element={<Auth />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/admin" element={<AdminDashboard />} />
          
          {/* Aici vei adăuga ulterior rutele pentru Feed, Căutare, Comunități etc. */}
          <Route path="/groups" element={<Groups />} />
          <Route path="/user/:id" element={<PublicProfile />} />
          <Route path="/groups/:id" element={<GroupPage />} />
        </Routes>
      </div>
    </Router>
  );
}

export default App;