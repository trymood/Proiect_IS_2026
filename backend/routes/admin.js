const express = require('express');
const bcrypt = require('bcryptjs');
const { verifyToken, isAdmin } = require('../middleware/authMiddleware');
const router = express.Router();

// Preluarea tuturor cererilor de upgrade "PENDING"
router.get('/upgrade-requests', verifyToken, isAdmin, async (req, res) => {
    let conn;
    try {
        conn = await req.db.getConnection();
        const requests = await conn.query("SELECT * FROM role_upgrade_requests WHERE status = 'PENDING'");
        res.json(requests);
    } catch (err) {
        res.status(500).json({ error: "Eroare server la preluarea cererilor." });
    } finally {
        if (conn) conn.release();
    }
});

// Aprobarea sau respingerea unei cereri de upgrade
router.put('/upgrade-requests/:id', verifyToken, isAdmin, async (req, res) => {
    const { id } = req.params;
    const { status } = req.body; // 'APPROVED' sau 'REJECTED'
    let conn;
    
    try {
        conn = await req.db.getConnection();
        
        // 1. Actualizăm statusul cererii
        await conn.query(
            "UPDATE role_upgrade_requests SET status = ?, reviewed_at = CURRENT_TIMESTAMP WHERE id = ?", 
            [status, id]
        );

        // 2. Dacă a fost aprobată, schimbăm rolul utilizatorului în EXPERT
        if (status === 'APPROVED') {
            const request = await conn.query("SELECT user_id FROM role_upgrade_requests WHERE id = ?", [id]);
            if (request.length > 0) {
                await conn.query("UPDATE users SET role = 'EXPERT' WHERE id = ?", [request[0].user_id]);
            }
        }
        
        res.json({ message: `Cererea a fost marcată ca ${status}.` });
    } catch (err) {
        res.status(500).json({ error: "Eroare la procesarea cererii." });
    } finally {
        if (conn) conn.release();
    }
});

// Preluarea listei complete de utilizatori (doar pentru ADMIN)
router.get('/users', verifyToken, isAdmin, async (req, res) => {
    let conn;
    try {
        conn = await req.db.getConnection();
        // Selectăm datele importante, excluzând hash-ul parolei pentru securitate
        const users = await conn.query(
            "SELECT id, username, email, age, role, is_verified, is_blocked, created_at FROM users WHERE deleted_at IS NULL"
        );
        res.json(users);
    } catch (err) {
        console.error("Eroare la preluarea utilizatorilor:", err);
        res.status(500).json({ error: "Eroare de server la preluarea listei de utilizatori." });
    } finally {
        if (conn) conn.release();
    }
});

// Obținere detalii utilizator specific
router.get('/users/:id', verifyToken, isAdmin, async (req, res) => {
    const { id } = req.params;
    let conn;
    try {
        conn = await req.db.getConnection();
        const users = await conn.query(
            "SELECT id, username, email, age, role, is_verified, is_blocked, created_at FROM users WHERE id = ? AND deleted_at IS NULL",
            [id]
        );
        if (users.length === 0) return res.status(404).json({ error: "Utilizator nu gasit." });
        res.json(users[0]);
    } catch (err) {
        res.status(500).json({ error: "Eroare la preluarea datelor utilizatorului." });
    } finally {
        if (conn) conn.release();
    }
});

// Blocare/Deblocare utilizator
router.put('/users/:id/toggle-block', verifyToken, isAdmin, async (req, res) => {
    const { id } = req.params;
    const { is_blocked } = req.body;
    let conn;
    try {
        conn = await req.db.getConnection();
        
        // Verificăm că nu blochează pe admin
        const users = await conn.query("SELECT role FROM users WHERE id = ?", [id]);
        if (users.length === 0) return res.status(404).json({ error: "Utilizator nu gasit." });
        if (users[0].role === 'ADMINISTRATOR') {
            return res.status(403).json({ error: "Nu poti bloca un administrator." });
        }
        
        await conn.query("UPDATE users SET is_blocked = ? WHERE id = ?", [is_blocked, id]);
        const action = is_blocked ? "blocat" : "deblocat";
        res.json({ message: `Utilizatorul a fost ${action} cu succes.` });
    } catch (err) {
        res.status(500).json({ error: "Eroare la modificarea stării blocării." });
    } finally {
        if (conn) conn.release();
    }
});

// Schimbare parolă pentru utilizator (de către admin)
router.put('/users/:id/change-password', verifyToken, isAdmin, async (req, res) => {
    const { id } = req.params;
    const { newPassword } = req.body;
    
    if (!newPassword || newPassword.length < 6) {
        return res.status(400).json({ error: "Parola trebuie sa aiba cel putin 6 caractere." });
    }
    
    let conn;
    try {
        conn = await req.db.getConnection();
        
        // Verificăm că utilizatorul există
        const users = await conn.query("SELECT id FROM users WHERE id = ? AND deleted_at IS NULL", [id]);
        if (users.length === 0) return res.status(404).json({ error: "Utilizator nu gasit." });
        
        const hashedPassword = await bcrypt.hash(newPassword, 10);
        await conn.query("UPDATE users SET password_hash = ?, failed_attempts = 0 WHERE id = ?", [hashedPassword, id]);
        
        res.json({ message: "Parola a fost schimbata cu succes." });
    } catch (err) {
        res.status(500).json({ error: "Eroare la schimbarea parolei." });
    } finally {
        if (conn) conn.release();
    }
});

// Modificare date utilizator (email, age, username, role)
router.put('/users/:id/update', verifyToken, isAdmin, async (req, res) => {
    const { id } = req.params;
    const { username, email, age, role } = req.body;
    let conn;
    try {
        conn = await req.db.getConnection();
        
        // Verificăm că utilizatorul există
        const users = await conn.query("SELECT id FROM users WHERE id = ? AND deleted_at IS NULL", [id]);
        if (users.length === 0) return res.status(404).json({ error: "Utilizator nu gasit." });
        
        // Verificăm că nu schimbă rolul unui admin
        if (role && role !== 'AMATOR' && role !== 'EXPERT' && role !== 'ADMINISTRATOR') {
            return res.status(400).json({ error: "Rol invalid." });
        }
        
        // Construim UPDATE query dinamic
        let updateQuery = "UPDATE users SET ";
        const params = [];
        const updates = [];
        
        if (username !== undefined) { updates.push("username = ?"); params.push(username); }
        if (email !== undefined) { updates.push("email = ?"); params.push(email); }
        if (age !== undefined) { updates.push("age = ?"); params.push(age); }
        if (role !== undefined) { updates.push("role = ?"); params.push(role); }
        
        if (updates.length === 0) return res.status(400).json({ error: "Niciun camp pentru actualizare." });
        
        updateQuery += updates.join(", ") + " WHERE id = ?";
        params.push(id);
        
        await conn.query(updateQuery, params);
        res.json({ message: "Datele utilizatorului au fost actualizate." });
    } catch (err) {
        if (err.message.includes("Duplicate entry")) {
            return res.status(400).json({ error: "Email sau username deja folosit." });
        }
        res.status(500).json({ error: "Eroare la actualizarea datelor." });
    } finally {
        if (conn) conn.release();
    }
});

module.exports = router;
