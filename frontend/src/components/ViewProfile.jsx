import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import '../App.css';

export default function ViewProfile() {
    const [userData, setUserData] = useState(null);
    const [userPosts, setUserPosts] = useState([]);
    const navigate = useNavigate();

    const token = localStorage.getItem('spice_token');
    const authConfig = { headers: { Authorization: `Bearer ${token}` } };

    useEffect(() => {
        if (!token) {
            navigate('/auth');
            return;
        } 
        
        // Fetch user data
        axios.get('http://localhost:5000/api/users/me', authConfig)
            .then(res => setUserData(res.data))
            .catch(err => console.error("Eroare la incarcarea datelor", err));

        // Fetch user posts (Ensure your backend supports this route)
        axios.get('http://localhost:5000/api/posts/user', authConfig)
            .then(res => setUserPosts(res.data))
            .catch(err => console.error("Eroare la incarcarea postarilor", err));

    }, [token, navigate]);

    if (!userData) {
        return <div style={{ padding: '20px', textAlign: 'center' }}>Se incarca...</div>;
    }

    return (
        <div>
            <header className="navbar">
                <div className="nav-container">
                    <h1 className="logo" style={{ cursor: 'pointer' }} onClick={() => navigate('/')}>SPICE</h1>
                    <nav className="nav-links">
                        <a href="#" className="nav-item" onClick={() => navigate('/')}>Feed</a>
                        <button className="btn-primary" onClick={() => navigate('/')}>Back to Home</button>
                    </nav>
                </div>
            </header>

            <div className="app-container" style={{ display: 'block', maxWidth: '800px', margin: '2rem auto' }}>
                <div className="profile-card" style={{ textAlign: 'center', padding: '2rem', marginBottom: '2rem' }}>
                    <div className="profile-avatar" style={{ 
                        margin: '0 auto 1.5rem auto',
                        width: '120px',
                        height: '120px',
                        backgroundImage: userData.profile_pic ? `url(${userData.profile_pic})` : 'none',
                        backgroundSize: 'cover',
                        backgroundPosition: 'center',
                        backgroundColor: '#ccc',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '14px',
                        color: '#666'
                    }}>
                        {!userData.profile_pic && "No Pic"}
                    </div>

                    <h2 style={{ marginBottom: '10px' }}>{userData.username}</h2>
                    <p style={{ color: 'var(--text-muted)', marginBottom: '5px' }}>Email: {userData.email}</p>
                    <p style={{ color: 'var(--text-muted)', marginBottom: '20px' }}>Varsta: {userData.age}</p>

                    <button 
                        className="btn-secondary" 
                        onClick={() => navigate('/profile')}
                        style={{ width: '100%', maxWidth: '250px' }}
                    >
                        Profile Settings
                    </button>
                </div>

                <h3>My Recipes</h3>
                <hr style={{ border: 'none', borderBottom: '1px solid #ccc', margin: '1rem 0' }} />
                
                {userPosts.length === 0 ? (
                    <p style={{ textAlign: 'center', color: 'var(--text-muted)' }}>You haven't posted any recipes yet.</p>
                ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '20px' }}>
                        {userPosts.map(post => (
                            <article key={post.id} className="post" style={{ marginBottom: 0 }}>
                                <div className="post-content" style={{ paddingTop: '1.2rem' }}>
                                    <h2 className="recipe-title">{post.title}</h2>
                                    <p className="recipe-desc">{post.description}</p>
                                    {post.image && (
                                        <div className="post-image" style={{ backgroundImage: `url(${post.image})`, backgroundSize: 'cover', backgroundPosition: 'center' }}></div>
                                    )}
                                </div>
                            </article>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}