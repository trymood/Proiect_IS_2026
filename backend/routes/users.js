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

// Preluare date profil curent
router.get('/me', verifyToken, async (req, res) => {
    let conn;
    try {
        conn = await req.db.getConnection();
        const rows = await conn.query("SELECT username, email, age, role, profile_pic FROM users WHERE id = ?", [req.user.id]);
        if (rows.length > 0) res.json(rows[0]);
        else res.status(404).json({ error: "Utilizator negăsit" });
    } finally {
        if (conn) conn.release();
    }
});

module.exports = router;