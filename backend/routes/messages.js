const express = require('express');
const { verifyToken } = require('../middleware/authMiddleware'); // Aici am pus numele corect!
const router = express.Router();

// Preia lista de persoane cu care ai conversații
router.get('/conversations/list', verifyToken, async (req, res) => {
    let conn;
    try {
        conn = await req.db.getConnection();
        const myId = req.user.id;
        
        // Căutăm toți utilizatorii distincți care ne-au trimis sau cărora le-am trimis mesaje
        const users = await conn.query(`
            SELECT DISTINCT u.id, u.username, u.profile_pic 
            FROM users u
            JOIN messages m ON (u.id = m.sender_id OR u.id = m.receiver_id)
            WHERE (m.sender_id = ? OR m.receiver_id = ?) AND u.id != ?
        `, [myId, myId, myId]);
        
        res.json(users);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Eroare la preluarea conversațiilor." });
    } finally {
        if (conn) conn.release();
    }
});

// Preia istoricul mesajelor dintre 2 utilizatori
router.get('/:otherUserId', verifyToken, async (req, res) => {
    let conn;
    try {
        conn = await req.db.getConnection();
        const myId = req.user.id;
        const otherId = req.params.otherUserId;

        const messages = await conn.query(`
            SELECT * FROM messages 
            WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)
            ORDER BY created_at ASC
        `, [myId, otherId, otherId, myId]);
        
        res.json(messages);
    } catch (err) {
        console.error("Eroare la preluarea istoricului:", err);
        res.status(500).json({ error: "Eroare la preluarea istoricului." });
    } finally {
        if (conn) conn.release();
    }
});

module.exports = router;