import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useParams, useNavigate } from 'react-router-dom';
import '../App.css';

export default function GroupPage() {
    const { id } = useParams();
    const navigate = useNavigate();
    const [group, setGroup] = useState(null);
    const [posts, setPosts] = useState([]);
    
    // Variabile pentru creare postare
    const [newTitle, setNewTitle] = useState('');
    const [newContent, setNewContent] = useState('');
    const [newType, setNewType] = useState('GENERAL');
    const [newImageUrl, setNewImageUrl] = useState('');

    // Variabile pentru Transfer Grup
    const [showTransferModal, setShowTransferModal] = useState(false);
    const [successors, setSuccessors] = useState([]);
    const [selectedSuccessorId, setSelectedSuccessorId] = useState('');

    const token = localStorage.getItem('spice_token');
    const authConfig = { headers: { Authorization: `Bearer ${token}` } };

    useEffect(() => {
        if (!token) {
            navigate('/auth');
            return;
        }
        fetchGroupData();
        fetchPosts();
    }, [id, token]);

    const fetchGroupData = async () => {
        try {
            const res = await axios.get(`http://localhost:5000/api/groups/${id}`, authConfig);
            setGroup(res.data);
        } catch (err) {
            console.error("Eroare grup:", err);
        }
    };

    const fetchPosts = async () => {
        try {
            const res = await axios.get(`http://localhost:5000/api/groups/${id}/posts`, authConfig);
            setPosts(res.data);
        } catch (err) {
            console.error("Eroare postări:", err);
        }
    };

    const handleCreatePost = async (e) => {
        e.preventDefault();
        if (!newContent.trim()) return;
        try {
            await axios.post(`http://localhost:5000/api/groups/${id}/posts`, { 
                title: newTitle, content: newContent, post_type: newType, image_url: newImageUrl
            }, authConfig);
            setNewTitle(''); setNewContent(''); setNewType('GENERAL'); setNewImageUrl('');
            fetchPosts();
        } catch (err) {
            alert(err.response?.data?.error || "Eroare la postare.");
        }
    };

    const handleJoinGroup = async () => {
        try {
            await axios.post(`http://localhost:5000/api/groups/${id}/join`, {}, authConfig);
            fetchGroupData();
        } catch (err) {
            alert(err.response?.data?.error || "Eroare la alăturare.");
        }
    };

    // FUNCTIILE PENTRU PARASIRE SI TRANSFER
    const handleInitiateLeave = async () => {
        if (group.memberRole === 'ADMIN') {
            try {
                const res = await axios.get(`http://localhost:5000/api/groups/${id}/eligible-successors`, authConfig);
                if (res.data.length === 0) {
                    alert("Nu poți părăsi grupul deoarece nu există alți experți aici cărora să le predai grupul.");
                    return;
                }
                setSuccessors(res.data);
                setShowTransferModal(true);
            } catch (err) {
                alert("Eroare la verificarea succesorilor.");
            }
        } else {
            if (window.confirm("Ești sigur că vrei să părăsești această comunitate?")) {
                executeLeaveRequest(null);
            }
        }
    };

    const executeLeaveRequest = async (successorId) => {
        try {
            await axios.post(`http://localhost:5000/api/groups/${id}/leave`, { successorId }, authConfig);
            setShowTransferModal(false);
            fetchGroupData(); // Actualizează interfața (nu mai ești membru)
        } catch (err) {
            alert(err.response?.data?.error || "Eroare la părăsirea grupului.");
        }
    };

    const getTagColor = (type) => {
        switch(type) {
            case 'RETETA': return '#ff6b6b'; 
            case 'SFAT_CULINAR': return '#4ecdc4'; 
            case 'INTREBARE': return '#feca57'; 
            default: return '#c8d6e5'; 
        }
    };

    if (!group) return <div style={{ textAlign: 'center', marginTop: '50px' }}>Se încarcă...</div>;

    return (
        <div>
            <header className="navbar">
                <div className="nav-container">
                    <h1 className="logo" onClick={() => navigate('/')} style={{ cursor: 'pointer' }}>SPICE</h1>
                    <button className="btn-primary" onClick={() => navigate('/groups')}>Înapoi la Grupuri</button>
                </div>
            </header>

            <div className="app-container">
                <aside className="sidebar-left">
                    <div className="profile-card">
                        <h2>🥘 {group.name}</h2>
                        <p className="text-muted" style={{ marginBottom: '15px' }}>Creat de: {group.creator_name}</p>
                        <p>{group.description}</p>
                        
                        {/* Buton JOIN dacă nu e membru */}
                        {!group.isMember && (
                            <button className="btn-secondary" style={{ marginTop: '20px', width: '100%' }} onClick={handleJoinGroup}>
                                Alătură-te Grupului
                            </button>
                        )}

                        {/* Butonul Leave vizibil ACUM PENTRU TOTI MEMBRII (dacă nu au deschis deja meniul) */}
                        {group.isMember && !showTransferModal && (
                            <button className="btn-small" style={{ marginTop: '20px', backgroundColor: '#eee', color: '#666', width: '100%' }} onClick={handleInitiateLeave}>
                                Părăsește Comunitatea
                            </button>
                        )}

                        {/* Meniul de Transfer ptr Admin */}
                        {showTransferModal && (
                            <div style={{ marginTop: '20px', padding: '15px', backgroundColor: '#fff3cd', borderRadius: '10px', border: '1px solid #ffeeba' }}>
                                <h4 style={{ margin: '0 0 10px 0', color: '#856404' }}>Predă Ștafeta</h4>
                                <p style={{ fontSize: '12px', color: '#856404', marginBottom: '10px' }}>
                                    Alege un expert căruia îi vei preda rolul de Admin înainte de a pleca.
                                </p>
                                <select 
                                    value={selectedSuccessorId}
                                    onChange={(e) => setSelectedSuccessorId(e.target.value)}
                                    style={{ width: '100%', padding: '8px', marginBottom: '10px', borderRadius: '5px' }}
                                >
                                    <option value="">-- Alege expert --</option>
                                    {successors.map(s => <option key={s.id} value={s.id}>{s.username}</option>)}
                                </select>
                                <div style={{ display: 'flex', gap: '5px' }}>
                                    <button 
                                        className="btn-primary" 
                                        style={{ flex: 1, backgroundColor: '#d9534f', padding: '5px' }} 
                                        onClick={() => {
                                            if(!selectedSuccessorId) return alert("Selectează pe cineva!");
                                            executeLeaveRequest(selectedSuccessorId);
                                        }}>Pleacă</button>
                                    <button className="btn-secondary" style={{ flex: 1, padding: '5px' }} onClick={() => setShowTransferModal(false)}>Anulează</button>
                                </div>
                            </div>
                        )}

                        {group.isMember && (
                            <div style={{ marginTop: '20px', color: 'var(--secondary-color)', fontWeight: 'bold' }}>✓ Ești membru ({group.memberRole})</div>
                        )}
                    </div>
                </aside>

                <main className="feed">
                    {/* (Codul pentru formularul de postare și listarea postărilor rămâne exact la fel cum era) */}
                    {group.isMember && (
                        <div className="create-post" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '10px' }}>
                            <div style={{ display: 'flex', gap: '10px', width: '100%' }}>
                                <input type="text" placeholder="Titlul postării..." value={newTitle} onChange={(e) => setNewTitle(e.target.value)} style={{ flex: 2 }} />
                                <select value={newType} onChange={(e) => setNewType(e.target.value)} style={{ flex: 1, padding: '10px', borderRadius: '20px', border: '1px solid #ccc' }}>
                                    <option value="GENERAL">General</option>
                                    <option value="RETETA">Rețetă</option>
                                    <option value="SFAT_CULINAR">Sfaturi & Trucuri</option>
                                    <option value="INTREBARE">Întrebare</option>
                                </select>
                            </div>
                            <input type="text" placeholder="Link către o imagine (URL) - opțional" value={newImageUrl} onChange={(e) => setNewImageUrl(e.target.value)} style={{ width: '100%' }} />
                            <textarea placeholder="Scrie detalii..." value={newContent} onChange={(e) => setNewContent(e.target.value)} style={{ width: '100%', padding: '10px', borderRadius: '10px', border: '1px solid #ccc', minHeight: '80px', fontFamily: 'inherit' }} />
                            <button className="btn-primary" onClick={handleCreatePost} style={{ alignSelf: 'flex-end' }}>Postează</button>
                        </div>
                    )}

                    {posts.length === 0 ? (
                        <p style={{ textAlign: 'center', color: '#666' }}>Nu există postări. Fii tu primul!</p>
                    ) : (
                        posts.map((post) => (
                            <article key={post.id} className="post">
                                <div className="post-header">
                                    <div className="post-avatar" style={{ backgroundImage: post.profile_pic ? 'url(' + post.profile_pic + ')' : 'none', backgroundSize: 'cover' }}></div>
                                    <div className="post-meta">
                                        <h3>{post.username}</h3>
                                        <span className="timestamp">{new Date(post.created_at).toLocaleString('ro-RO')}</span>
                                    </div>
                                    <div style={{ marginLeft: 'auto' }}>
                                        <span style={{ backgroundColor: getTagColor(post.post_type), color: '#fff', padding: '4px 8px', borderRadius: '12px', fontSize: '12px', fontWeight: 'bold' }}>
                                            {post.post_type.replace('_', ' ')}
                                        </span>
                                    </div>
                                </div>
                                <div className="post-content">
                                    <h2 className="recipe-title" style={{ marginTop: '0' }}>{post.title}</h2>
                                    <p className="recipe-desc">{post.content}</p>
                                    {post.image_url && (
                                        <div className="post-image" style={{ marginTop: '15px' }}>
                                            <img src={post.image_url} alt="Postare" style={{ width: '100%', borderRadius: '10px', objectFit: 'cover', maxHeight: '400px' }} />
                                        </div>
                                    )}
                                </div>
                            </article>
                        ))
                    )}
                </main>
            </div>
        </div>
    );
}