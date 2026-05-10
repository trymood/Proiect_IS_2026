import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useParams, useNavigate } from 'react-router-dom';
import '../App.css';

export default function PublicProfile() {
    const { id } = useParams(); // Preluăm ID-ul utilizatorului din URL
    const navigate = useNavigate();
    const [user, setUser] = useState(null);
    const [isFollowing, setIsFollowing] = useState(false);
    
    const token = localStorage.getItem('spice_token');
    const currentUserId = localStorage.getItem('userId');
    const authConfig = { headers: { Authorization: `Bearer ${token}` } };

    useEffect(() => {
        if (!token) {
            navigate('/auth');
            return;
        }
        fetchUserData();
        checkIfFollowing();
    }, [id, token]);

    const fetchUserData = async () => {
        try {
            // Folosim ruta de admin adaptată sau o rută nouă publică pentru profil
            // Aici presupunem că ai o rută GET /api/users/:id publică sau protejată
            const res = await axios.get(`http://localhost:5000/api/admin/users/${id}`, authConfig);
            setUser(res.data);
        } catch (err) {
            console.error("Eroare la încărcarea profilului:", err);
        }
    };

    const checkIfFollowing = async () => {
        try {
            const res = await axios.get(`http://localhost:5000/api/users/${id}/followers`, authConfig);
            // Verificăm dacă currentUserId se află în lista de followeri ai acestui user
            const following = res.data.some(follower => follower.id.toString() === currentUserId);
            setIsFollowing(following);
        } catch (err) {
            console.error("Eroare la verificarea followerilor:", err);
        }
    };

    const handleFollowToggle = async () => {
        try {
            if (isFollowing) {
                await axios.delete(`http://localhost:5000/api/users/${id}/unfollow`, authConfig);
                setIsFollowing(false);
            } else {
                await axios.post(`http://localhost:5000/api/users/${id}/follow`, {}, authConfig);
                setIsFollowing(true);
            }
        } catch (err) {
            alert(err.response?.data?.error || "Eroare la acțiunea de follow.");
        }
    };

    if (!user) return <div style={{ textAlign: 'center', marginTop: '50px' }}>Se încarcă...</div>;

    return (
        <div>
            <header className="navbar">
                <div className="nav-container">
                    <h1 className="logo" style={{ cursor: 'pointer' }} onClick={() => navigate('/')}>SPICE</h1>
                    <nav className="nav-links">
                        <span className="nav-item" style={{ cursor: 'pointer' }} onClick={() => navigate('/')}>Înapoi la Feed</span>
                    </nav>
                </div>
            </header>

            <div className="app-container" style={{ display: 'block', maxWidth: '600px' }}>
                <div className="profile-card" style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
                    <div className="profile-avatar" style={{ 
                        width: '100px', height: '100px',
                        backgroundImage: user.profile_pic ? `url(${user.profile_pic})` : 'none',
                        backgroundSize: 'cover',
                        backgroundPosition: 'center'
                    }}>
                        {!user.profile_pic && <span style={{display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%', fontSize: '14px'}}>No Pic</span>}
                    </div>
                    
                    <div style={{ flex: 1 }}>
                        <h2>{user.username}</h2>
                        <p className="text-muted">Rol: {user.role}</p>
                    </div>

                    {/* Nu afișăm butonul de follow dacă ne uităm la propriul nostru profil */}
                    {currentUserId !== id && (
                        <button 
                            className={isFollowing ? "btn-secondary" : "btn-primary"} 
                            onClick={handleFollowToggle}
                        >
                            {isFollowing ? 'Nu mai urmări' : 'Urmărește'}
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}