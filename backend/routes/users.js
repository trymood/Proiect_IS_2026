const express = require('express');
const bcrypt = require('bcryptjs');
const { verifyToken } = require('../middleware/authMiddleware');
const router = express.Router();

// Actualizare Profil (Include Parolă și Poză)
router.put('/profile', verifyToken, async (req, res) => {
    const { username, age, password, profile_pic } = req.body;
    let conn;
    try {
        conn = await req.db.getConnection();
        
        let query = "UPDATE users SET username = ?, age = ?, profile_pic = ? WHERE id = ?";
        let params = [username, age, profile_pic, req.user.id];

        // Dacă utilizatorul dorește să schimbe parola
        if (password && password.trim() !== "") {
            const hashedPassword = await bcrypt.hash(password, 10);
            query = "UPDATE users SET username = ?, age = ?, profile_pic = ?, password_hash = ? WHERE id = ?";
            params = [username, age, profile_pic, hashedPassword, req.user.id];
        }

        await conn.query(query, params);
        res.json({ message: "Profil actualizat cu succes!" });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Eroare la actualizarea profilului." });
    } finally {
        if (conn) conn.release();
    }
});

// Preluare date profil curent (CU STATISTICI)
router.get('/me', verifyToken, async (req, res) => {
    let conn;
    try {
        conn = await req.db.getConnection();
        const rows = await conn.query("SELECT id, username, email, age, role, profile_pic FROM users WHERE id = ?", [req.user.id]);
        
        if (rows.length === 0) return res.status(404).json({ error: "Utilizator negăsit" });
        
        const userData = rows[0];

        // CORECTAT: Folosim following_id
        const followersCount = await conn.query("SELECT COUNT(*) as count FROM followers WHERE following_id = ?", [req.user.id]);
        const followingCount = await conn.query("SELECT COUNT(*) as count FROM followers WHERE follower_id = ?", [req.user.id]);

        userData.followers = Number(followersCount[0].count);
        userData.following = Number(followingCount[0].count);

        res.json(userData);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Eroare la preluarea datelor tale." });
    } finally {
        if (conn) conn.release();
    }
});

// CĂUTARE UTILIZATORI (SEARCH)
router.get('/search/users', verifyToken, async (req, res) => {
    const searchQuery = req.query.q; 
    if (!searchQuery) return res.json([]);

    let conn;
    try {
        conn = await req.db.getConnection();
        const users = await conn.query(
            "SELECT id, username, profile_pic, role FROM users WHERE username LIKE ? LIMIT 20",
            [`%${searchQuery}%`]
        );
        res.json(users);
    } catch (err) {
        console.error("Eroare la căutare:", err);
        res.status(500).json({ error: "Eroare la căutarea utilizatorilor." });
    } finally {
        if (conn) conn.release();
    }
});

// PRELUARE PROFIL PUBLIC DUPĂ ID
router.get('/:id', verifyToken, async (req, res) => {
    const targetUserId = req.params.id;
    let conn;
    try {
        conn = await req.db.getConnection();
        
        const users = await conn.query(
            "SELECT id, username, age, role, profile_pic FROM users WHERE id = ?", 
            [targetUserId]
        );
        
        if (users.length === 0) return res.status(404).json({ error: "Utilizator negăsit" });
        const userData = users[0];

        // CORECTAT: Folosim following_id
        const followCheck = await conn.query(
            "SELECT 1 FROM followers WHERE follower_id = ? AND following_id = ?",
            [req.user.id, targetUserId]
        );
        userData.is_following = followCheck.length > 0;

        const followersCount = await conn.query("SELECT COUNT(*) as count FROM followers WHERE following_id = ?", [targetUserId]);
        const followingCount = await conn.query("SELECT COUNT(*) as count FROM followers WHERE follower_id = ?", [targetUserId]);

        userData.followers = Number(followersCount[0].count);
        userData.following = Number(followingCount[0].count);

        res.json(userData);
    } catch (err) {
        console.error("Eroare profil public:", err);
        res.status(500).json({ error: "Eroare la preluarea profilului." });
    } finally {
        if (conn) conn.release();
    }
});

// FOLLOW USER
router.post('/:id/follow', verifyToken, async (req, res) => {
    const targetUserId = req.params.id;
    if (req.user.id == targetUserId) return res.status(400).json({ error: "Nu te poți urmări pe tine însuți!" });
    
    let conn;
    try {
        conn = await req.db.getConnection();
        // CORECTAT: Folosim following_id
        await conn.query("INSERT IGNORE INTO followers (follower_id, following_id) VALUES (?, ?)", [req.user.id, targetUserId]);
        res.json({ message: "Urmărești acest utilizator." });
    } catch (err) {
        console.error("Eroare follow:", err);
        res.status(500).json({ error: "Eroare la follow." });
    } finally {
        if (conn) conn.release();
    }
});

// UNFOLLOW USER
router.post('/:id/unfollow', verifyToken, async (req, res) => {
    const targetUserId = req.params.id;
    let conn;
    try {
        conn = await req.db.getConnection();
        // CORECTAT: Folosim following_id
        await conn.query("DELETE FROM followers WHERE follower_id = ? AND following_id = ?", [req.user.id, targetUserId]);
        res.json({ message: "Nu mai urmărești acest utilizator." });
    } catch (err) {
        console.error("Eroare unfollow:", err);
        res.status(500).json({ error: "Eroare la unfollow." });
    } finally {
        if (conn) conn.release();
    }
});
module.exports = router;