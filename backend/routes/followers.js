const express = require('express');
const { verifyToken } = require('../middleware/authMiddleware');
const router = express.Router();

// ----------------------------------------
// FOLLOW - URMĂREȘTE UN UTILIZATOR
// ----------------------------------------
router.post('/:id/follow', verifyToken, async (req, res) => {
    const followedId = req.params.id; // ID-ul celui pe care vrem să-l urmărim
    const followerId = req.user.id;   // ID-ul utilizatorului logat

    // 1. Verificăm să nu își dea follow singur
    if (followerId == followedId) {
        return res.status(400).json({ error: "Nu te poți urmări pe tine însuți." });
    }

    let conn;
    try {
        conn = await req.db.getConnection();

        // 2. Verificăm dacă utilizatorul pe care vrea să-l urmărească există
        const userExists = await conn.query("SELECT id FROM users WHERE id = ? AND deleted_at IS NULL", [followedId]);
        if (userExists.length === 0) {
            return res.status(404).json({ error: "Utilizatorul pe care încerci să-l urmărești nu există." });
        }

        // 3. Adăugăm înregistrarea în tabel
        await conn.query(
            "INSERT INTO followers (follower_id, followed_id) VALUES (?, ?)",
            [followerId, followedId]
        );

        res.status(200).json({ message: "Acum urmărești acest utilizator!" });
    } catch (err) {
        // Dacă primește eroare de cheie duplicată, înseamnă că deja îl urmărește
        if (err.code === 'ER_DUP_ENTRY') {
            return res.status(400).json({ error: "Urmărești deja acest utilizator." });
        }
        console.error("Eroare la follow:", err);
        res.status(500).json({ error: "Eroare internă a serverului." });
    } finally {
        if (conn) conn.release();
    }
});

// ----------------------------------------
// UNFOLLOW - NU MAI URMĂRI UN UTILIZATOR
// ----------------------------------------
router.delete('/:id/unfollow', verifyToken, async (req, res) => {
    const followedId = req.params.id;
    const followerId = req.user.id;

    let conn;
    try {
        conn = await req.db.getConnection();

        const result = await conn.query(
            "DELETE FROM followers WHERE follower_id = ? AND followed_id = ?",
            [followerId, followedId]
        );

        // Verificăm dacă chiar s-a șters ceva
        if (result.affectedRows === 0) {
            return res.status(400).json({ error: "Nu urmărești acest utilizator." });
        }

        res.json({ message: "Nu mai urmărești acest utilizator." });
    } catch (err) {
        console.error("Eroare la unfollow:", err);
        res.status(500).json({ error: "Eroare la anularea urmăririi." });
    } finally {
        if (conn) conn.release();
    }
});

// ----------------------------------------
// PREIA LISTA DE URMĂRITORI (FOLLOWERI)
// Cine urmărește acest utilizator?
// ----------------------------------------
router.get('/:id/followers', verifyToken, async (req, res) => {
    const userId = req.params.id;
    let conn;
    try {
        conn = await req.db.getConnection();
        
        const followers = await conn.query(`
            SELECT u.id, u.username, u.profile_pic, u.role
            FROM followers f
            JOIN users u ON f.follower_id = u.id
            WHERE f.followed_id = ?
            ORDER BY f.created_at DESC
        `, [userId]);

        res.json(followers);
    } catch (err) {
        console.error("Eroare la preluarea urmăritorilor:", err);
        res.status(500).json({ error: "Eroare la preluarea listei de urmăritori." });
    } finally {
        if (conn) conn.release();
    }
});

// ----------------------------------------
// PREIA LISTA DE URMĂRIȚI (FOLLOWING)
// Pe cine urmărește acest utilizator?
// ----------------------------------------
router.get('/:id/following', verifyToken, async (req, res) => {
    const userId = req.params.id;
    let conn;
    try {
        conn = await req.db.getConnection();
        
        const following = await conn.query(`
            SELECT u.id, u.username, u.profile_pic, u.role
            FROM followers f
            JOIN users u ON f.followed_id = u.id
            WHERE f.follower_id = ?
            ORDER BY f.created_at DESC
        `, [userId]);

        res.json(following);
    } catch (err) {
        console.error("Eroare la preluarea listei 'following':", err);
        res.status(500).json({ error: "Eroare la preluarea listei de utilizatori urmăriți." });
    } finally {
        if (conn) conn.release();
    }
});

module.exports = router;