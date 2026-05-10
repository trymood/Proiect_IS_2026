import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useNavigate, Link } from 'react-router-dom';
import '../App.css';


export default function Home() {
    const [currentUser, setCurrentUser] = useState(null);
    const navigate = useNavigate();
    
    const token = localStorage.getItem('spice_token');
    const authConfig = { headers: { Authorization: `Bearer ${token}` } };

    // Încărcăm datele utilizatorului la pornirea paginii
    useEffect(() => {
        if (token) {
            axios.get('http://localhost:5000/api/users/me', authConfig)
                .then(res => {
                    setCurrentUser(res.data);
                })
                .catch(err => {
                    console.error("Eroare la preluarea datelor utilizatorului:", err);
                    // Dacă token-ul este expirat sau invalid, îl ștergem
                    if (err.response && err.response.status === 401) {
                        handleLogout();
                    }
                });
        }
    }, [token]);

    const handleLogout = () => {
        localStorage.removeItem('spice_token');
        localStorage.removeItem('userRole');
        localStorage.removeItem('userId');
        setCurrentUser(null);
        navigate('/auth');
    };

    return (
        <div>
            {/* BARA DE NAVIGARE */}
            <header className="navbar">
                <div className="nav-container">
                    <h1 className="logo" style={{ cursor: 'pointer' }} onClick={() => navigate('/')}>SPICE</h1>
                    <input type="text" className="search-bar" placeholder="Search recipes, chefs, ingredients..." />
                    <nav className="nav-links">
                        <a href="#" className="nav-item">Feed</a>
                        <a href="#" className="nav-item">My Recipes</a>
                        {token ? (
                            <button className="btn-primary" onClick={() => alert('Funcționalitatea de postare este în lucru!')}>Post Recipe</button>
                        ) : (
                            <button className="btn-primary" onClick={() => navigate('/auth')}>Login / Register</button>
                        )}
                    </nav>
                </div>
            </header>

            <div className="app-container">
                {/* MENIUL LATERAL STÂNGA */}
                <aside className="sidebar-left">
                    <div className="profile-card">
                        {/* Avatar dinamic: dacă există poză, o punem ca background */}
                        <div className="profile-avatar" style={{ 
                            backgroundImage: currentUser?.profile_pic ? `url(${currentUser.profile_pic})` : 'none',
                            backgroundSize: 'cover',
                            backgroundPosition: 'center',
                            backgroundColor: '#ccc',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '12px',
                            color: '#666'
                        }}>
                            {!currentUser?.profile_pic && "No Pic"}
                        </div>

                        {/* Nume dinamic */}
                        <h2>{currentUser ? currentUser.username : 'Vizitator'}</h2>
                        
                        {token ? (
                            <p className="view-profile-button" onClick={() => navigate('/profile')}>View profile</p>
                        ) : (
                            <p className="view-profile-button" onClick={() => navigate('/auth')}>Loghează-te</p>
                        )}

                        <ul className="sidebar-menu">
                            <li><a href="#">Saved Recipes</a></li>
                            <li><a href="#">Messages</a></li>
                          <li>
        <Link to="/Groups" style={{ color: 'inherit', textDecoration: 'none' }}>
            Communities TEST
        </Link>
    </li>   
                            {token && (
                                <li><a href="#" onClick={handleLogout} style={{ color: 'red', fontWeight: 'bold' }}>Logout</a></li>
                            )}
                        </ul>
                    </div>
                </aside>

                {/* FEED-UL PRINCIPAL */}
                <main className="feed">
                    {token && (
                        <div className="create-post">
                            <input type="text" placeholder={`What are you cooking today, ${currentUser?.username || 'Chef'}?`} />
                            <button className="btn-secondary">Add Photo</button>
                        </div>
                    )}

                    {/* POSTĂRI STATICE (Exemple) */}
                    <article className="post">
                        <div className="post-header">
                            <div className="post-avatar"></div>
                            <div className="post-meta">
                                <h3>Maria's Kitchen</h3>
                                <span className="timestamp">2 hours ago</span>
                            </div>
                        </div>
                        <div className="post-content">
                            <h2 className="recipe-title">Rustic Garlic & Herb Focaccia</h2>
                            <p className="recipe-desc">Finally nailed the perfect crumb on this focaccia! The trick is letting the dough ferment in the fridge for 24 hours.</p>
                            <div className="post-image">
                                <span>[Imagine: Focaccia proaspătă]</span>
                            </div>
                        </div>
                        <div className="post-actions">
                            <button className="action-btn">Like (124)</button>
                            <button className="action-btn">Comment (18)</button>
                            <button className="action-btn">Save Recipe</button>
                        </div>
                    </article>
                </main>
            </div>
        </div>
    );
}