const express = require('express');
const { verifyToken } = require('../middleware/authMiddleware');
const router = express.Router();

// ----------------------------------------
// PRELUAREA TUTUROR GRUPURILOR
// ----------------------------------------
router.get('/', verifyToken, async (req, res) => {
    let conn;
    try {
        conn = await req.db.getConnection();
        const groups = await conn.query(`
            SELECT g.id, g.name, g.description, g.cover_pic, g.created_at, u.username as creator_name
            FROM cooking_groups g
            JOIN users u ON g.created_by = u.id
            ORDER BY g.created_at DESC
        `);
        res.json(groups);
    } catch (err) {
        console.error("Eroare la preluarea grupurilor:", err);
        res.status(500).json({ error: "Eroare de server la preluarea listei de grupuri." });
    } finally {
        if (conn) conn.release();
    }
});

// ----------------------------------------
// CREAREA UNUI GRUP NOU
// ----------------------------------------
router.post('/', verifyToken, async (req, res) => {
    const { name, description, cover_pic } = req.body;
    
    if (!name) {
        return res.status(400).json({ error: "Numele grupului este obligatoriu." });
    }

    let conn;
    try {
        conn = await req.db.getConnection();
        
        // 1. Inserăm grupul în tabel
        const result = await conn.query(
            "INSERT INTO cooking_groups (name, description, created_by, cover_pic) VALUES (?, ?, ?, ?)",
            [name, description, req.user.id, cover_pic || null]
        );
        
        // Preluăm ID-ul noului grup (în funcție de driver-ul SQL folosit, de obicei e result.insertId)
        // Dacă folosești MariaDB, result.insertId funcționează perfect.
        const newGroupId = result.insertId || result[0]?.insertId;
        
        // 2. Adăugăm creatorul ca ADMIN în tabelul de membri
        await conn.query(
            "INSERT INTO group_members (group_id, user_id, role) VALUES (?, ?, 'ADMIN')",
            [newGroupId, req.user.id]
        );
        
        res.status(201).json({ message: "Grupul a fost creat cu succes!", groupId: newGroupId });
    } catch (err) {
        console.error("Eroare la crearea grupului:", err);
        res.status(500).json({ error: "Eroare internă la crearea grupului." });
    } finally {
        if (conn) conn.release();
    }
});

// ----------------------------------------
// PRELUARE DETALII GRUP SPECIFIC
// ----------------------------------------
router.get('/:id', verifyToken, async (req, res) => {
    const { id } = req.params;
    let conn;
    try {
        conn = await req.db.getConnection();
        
        // Luăm detaliile grupului
        const groups = await conn.query(`
            SELECT g.id, g.name, g.description, g.cover_pic, g.created_at, u.username as creator_name
            FROM cooking_groups g
            JOIN users u ON g.created_by = u.id
            WHERE g.id = ?
        `, [id]);
        
        if (groups.length === 0) return res.status(404).json({ error: "Grupul nu a fost găsit." });
        
        // Luăm și numărul de membri
        const membersCountResult = await conn.query(
            "SELECT COUNT(*) as count FROM group_members WHERE group_id = ?", 
            [id]
        );
        
        const groupDetails = groups[0];
        groupDetails.member_count = membersCountResult[0].count; // sau membersCountResult[0][0].count în funcție de driver
        
        res.json(groupDetails);
    } catch (err) {
        console.error("Eroare la preluarea grupului:", err);
        res.status(500).json({ error: "Eroare la preluarea datelor grupului." });
    } finally {
        if (conn) conn.release();
    }
});

// ----------------------------------------
// ALĂTURARE LA UN GRUP (JOIN)
// ----------------------------------------
router.post('/:id/join', verifyToken, async (req, res) => {
    const { id } = req.params;
    let conn;
    try {
        conn = await req.db.getConnection();
        
        // Verificăm întâi dacă grupul există
        const groupExists = await conn.query("SELECT id FROM cooking_groups WHERE id = ?", [id]);
        if (groupExists.length === 0) return res.status(404).json({ error: "Grupul nu există." });

        // Încercăm să inserăm utilizatorul ca MEMBER
        await conn.query(
            "INSERT INTO group_members (group_id, user_id, role) VALUES (?, ?, 'MEMBER')",
            [id, req.user.id]
        );
        
        res.status(200).json({ message: "Te-ai alăturat grupului cu succes!" });
    } catch (err) {
        // Dacă primește eroare de duplicate entry (codul MariaDB/MySQL), înseamnă că e deja membru
        if (err.code === 'ER_DUP_ENTRY') {
            return res.status(400).json({ error: "Ești deja membru al acestui grup." });
        }
        console.error("Eroare la join group:", err);
        res.status(500).json({ error: "Eroare internă a serverului." });
    } finally {
        if (conn) conn.release();
    }
});

// ----------------------------------------
// PĂRĂSIRE GRUP (LEAVE)
// ----------------------------------------
router.delete('/:id/leave', verifyToken, async (req, res) => {
    const { id } = req.params;
    let conn;
    try {
        conn = await req.db.getConnection();
        
        // Ștergem înregistrarea utilizatorului din acel grup
        const result = await conn.query(
            "DELETE FROM group_members WHERE group_id = ? AND user_id = ?",
            [id, req.user.id]
        );

        // Verificăm dacă a fost șters ceva (dacă rândurile afectate > 0)
        // La mysql2 e result.affectedRows, la mariadb poate fi direct în obiect.
        if (result.affectedRows === 0) {
            return res.status(400).json({ error: "Nu ești membru al acestui grup." });
        }
        
        res.json({ message: "Ai părăsit grupul." });
    } catch (err) {
        console.error("Eroare la leave group:", err);
        res.status(500).json({ error: "Eroare la părăsirea grupului." });
    } finally {
        if (conn) conn.release();
    }
});

module.exports = router;