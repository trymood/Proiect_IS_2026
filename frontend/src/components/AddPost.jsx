import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import '../App.css';

export default function AddPost() {
    const navigate = useNavigate();
    const token = localStorage.getItem('spice_token');
    
    const [postData, setPostData] = useState({ title: '', description: '' });
    const [imageFile, setImageFile] = useState(null); // Aici ținem fișierul fizic pentru backend
    const [imagePreview, setImagePreview] = useState(null); // Aici ținem preview-ul pentru frontend
    const [error, setError] = useState('');

    useEffect(() => {
        if (!token) {
            navigate('/auth');
        }
    }, [token, navigate]);

    const handleImageChange = (e) => {
        const file = e.target.files[0];
        if (file) {
            setImageFile(file); // Salvăm fișierul real pentru trimitere

            // Păstrăm logica ta de FileReader DOAR pentru a arăta utilizatorului un preview pe ecran
            const reader = new FileReader();
            reader.onloadend = () => {
                setImagePreview(reader.result);
            };
            reader.readAsDataURL(file);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        try {
            // Folosim FormData în loc de JSON pentru a putea trimite fișiere
            const formData = new FormData();
            formData.append('title', postData.title);
            formData.append('description', postData.description);
            
            if (imageFile) {
                formData.append('image', imageFile); 
            }

            // Trimitem cererea cu header-ul special 'multipart/form-data'
            await axios.post('http://localhost:5000/api/posts', formData, {
                headers: { 
                    Authorization: `Bearer ${token}`,
                    'Content-Type': 'multipart/form-data' 
                }
            });
            
            // Fara alerte! Redirectionam instantaneu inapoi pe Feed (Home)
            navigate('/');
        } catch (err) {
            setError(err.response?.data?.error || 'Error adding post.');
        }
    };

    return (
        <div>
            <header className="navbar">
                <div className="nav-container">
                    <h1 className="logo" style={{ cursor: 'pointer' }} onClick={() => navigate('/')}>SPICE</h1>
                    <button className="btn-primary" onClick={() => navigate('/')}>Back to Home</button>
                </div>
            </header>

            <div className="auth-body" style={{ minHeight: 'calc(100vh - 70px)', alignItems: 'flex-start', paddingTop: '50px' }}>
                <div className="auth-container" style={{ maxWidth: '600px' }}>
                    <div className="auth-card" style={{ textAlign: 'left' }}>
                        <h2>Create New Post</h2>
                        <p className="auth-subtitle">Share your latest culinary creation</p>

                        {error && <div style={{ color: 'red', marginBottom: '15px' }}>{error}</div>}

                        <form className="auth-form" onSubmit={handleSubmit}>
                            <div className="form-group">
                                <label>Recipe Title</label>
                                <input 
                                    type="text" 
                                    className="form-control" 
                                    required 
                                    value={postData.title}
                                    onChange={(e) => setPostData({...postData, title: e.target.value})} 
                                />
                            </div>

                            <div className="form-group">
                                <label>Description & Steps</label>
                                <textarea 
                                    className="form-control" 
                                    rows="4" 
                                    required
                                    value={postData.description}
                                    onChange={(e) => setPostData({...postData, description: e.target.value})} 
                                ></textarea>
                            </div>

                            <div className="form-group">
                                <label>Upload Image</label>
                                <input 
                                    type="file" 
                                    className="form-control" 
                                    accept="image/*" 
                                    onChange={handleImageChange} 
                                />
                                {/* Afișăm preview-ul imaginii dacă există */}
                                {imagePreview && (
                                    <div style={{ marginTop: '10px' }}>
                                        <img src={imagePreview} alt="Preview" style={{ width: '100%', maxHeight: '200px', objectFit: 'cover', borderRadius: '10px' }} />
                                    </div>
                                )}
                            </div>

                            <button type="submit" className="btn-primary auth-btn">Publish Recipe</button>
                        </form>
                    </div>
                </div>
            </div>
        </div>
    );
}