import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Home from './components/Home';
import Auth from './components/Auth';
import Profile from './components/Profile';
import ViewProfile from './components/ViewProfile'; // Adaugat importul
import AdminDashboard from './components/AdminDashboard';

function App() {
  return (
    <Router>
      <div>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/auth" element={<Auth />} />
          <Route path="/view-profile" element={<ViewProfile />} /> {/* Ruta noua pentru vizualizare */}
          <Route path="/profile" element={<Profile />} /> {/* Ruta existenta pentru setari */}
          <Route path="/admin" element={<AdminDashboard />} />
        </Routes>
      </div>
    </Router>
  );
}

export default App;