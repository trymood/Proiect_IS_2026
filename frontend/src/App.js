import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Home from './components/Home';
import Auth from './components/Auth';
import Profile from './components/Profile';
import AdminDashboard from './components/AdminDashboard';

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
        </Routes>
      </div>
    </Router>
  );
}

export default App;