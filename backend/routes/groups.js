const express = require('express');
const { verifyToken } = require('../middleware/authMiddleware');
const router = express.Router();

// ----------------------------------------
// PRELUAREA TUTUROR GRUPURILOR (CU STATUS MEMBRU)
// ----------------------------------------
router.get('/', verifyToken, async (req, res) => {
    let conn;
    try {
        conn = await req.db.getConnection();
        const groups = await conn.query(`
            SELECT g.id, g.name, g.description, g.created_at, u.username as creator_name,
            (SELECT COUNT(*) FROM group_members WHERE group_id = g.id AND user_id = ?) as is_member
            FROM cooking_groups g
            JOIN users u ON g.created_by = u.id
            ORDER BY g.created_at DESC
        `, [req.user.id]);

        // MODIFICAREA SALVATOARE: Convertim is_member din BigInt in Number normal
        const safeGroups = groups.map(g => ({
            ...g,
            is_member: Number(g.is_member)
        }));

        res.json(safeGroups);
    } catch (err) {
        console.error("Eroare la preluarea listei de grupuri:", err);
        res.status(500).json({ error: "Eroare de server." });
    } finally {
        if (conn) conn.release();
    }
});


// ----------------------------------------
// CREAREA UNUI GRUP NOU (DOAR EXPERT / ADMIN)
// ----------------------------------------
router.post('/', verifyToken, async (req, res) => {
    const { name, description } = req.body;
    
    if (!name) {
        return res.status(400).json({ error: "Numele grupului este obligatoriu." });
    }

    let conn;
    try {
        conn = await req.db.getConnection();
        
        // --- VERIFICARE ROL ---
        const userCheck = await conn.query("SELECT role FROM users WHERE id = ?", [req.user.id]);
        if (userCheck.length === 0) return res.status(404).json({ error: "Utilizator negăsit." });
        
        const role = userCheck[0].role;
        if (role !== 'EXPERT' && role !== 'ADMINISTRATOR') {
            return res.status(403).json({ error: "Doar Bucătarii Experți pot crea grupuri!" });
        }
        
        // 1. Inserăm grupul în tabel
        const result = await conn.query(
            "INSERT INTO cooking_groups (name, description, created_by) VALUES (?, ?, ?)",
            [name, description, req.user.id]
        );
        
        // Preluăm ID-ul ca Number pentru a evita eroarea de BigInt
        const rawGroupId = result.insertId || (result[0] && result[0].insertId);
        const newGroupId = Number(rawGroupId);
        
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
// ALĂTURARE LA UN GRUP (JOIN)
// ----------------------------------------
router.post('/:id/join', verifyToken, async (req, res) => {
    const { id } = req.params;
    let conn;
    try {
        conn = await req.db.getConnection();
        
        const groupExists = await conn.query("SELECT id FROM cooking_groups WHERE id = ?", [id]);
        if (groupExists.length === 0) return res.status(404).json({ error: "Grupul nu există." });

        await conn.query(
            "INSERT INTO group_members (group_id, user_id, role) VALUES (?, ?, 'MEMBER')",
            [id, req.user.id]
        );
        
        res.status(200).json({ message: "Te-ai alăturat grupului cu succes!" });
    } catch (err) {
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
// PRELUARE DETALII GRUP ȘI VERIFICARE MEMBRU
// ----------------------------------------
router.get('/:id', verifyToken, async (req, res) => {
    const { id } = req.params;
    let conn;
    try {
        conn = await req.db.getConnection();
        
        // Detalii grup
        const groups = await conn.query(
            "SELECT g.*, u.username as creator_name FROM cooking_groups g JOIN users u ON g.created_by = u.id WHERE g.id = ?", 
            [id]
        );
        if (groups.length === 0) return res.status(404).json({ error: "Grupul nu a fost găsit." });
        
        // Verificăm dacă userul curent este membru
        const membership = await conn.query(
            "SELECT role FROM group_members WHERE group_id = ? AND user_id = ?", 
            [id, req.user.id]
        );
        
        const groupData = groups[0];
        groupData.isMember = membership.length > 0;
        groupData.memberRole = membership.length > 0 ? membership[0].role : null;
        
        res.json(groupData);
    } catch (err) {
        res.status(500).json({ error: "Eroare la preluarea grupului." });
    } finally {
        if (conn) conn.release();
    }
});

// ----------------------------------------
// PRELUARE POSTĂRI DIN GRUP
// ----------------------------------------
router.get('/:id/posts', verifyToken, async (req, res) => {
    const { id } = req.params;
    let conn;
    try {
        conn = await req.db.getConnection();
        const posts = await conn.query(`
            SELECT p.id, p.title, p.content, p.image_url, p.post_type, p.created_at, u.username, u.profile_pic
            FROM posts p
            JOIN users u ON p.user_id = u.id
            WHERE p.group_id = ?
            ORDER BY p.created_at DESC
        `, [id]);
        res.json(posts);
    } catch (err) {
        console.error("Eroare la preluarea postărilor:", err);
        res.status(500).json({ error: "Eroare la preluarea postărilor." });
    } finally {
        if (conn) conn.release();
    }
});

// ----------------------------------------
// CREARE POSTARE ÎN GRUP
// ----------------------------------------
router.post('/:id/posts', verifyToken, async (req, res) => {
    const { id } = req.params;
    // Preluăm noile câmpuri din formular
    const { title, content, post_type, image_url } = req.body;
    
    let conn;
    try {
        conn = await req.db.getConnection();
        
        const membership = await conn.query("SELECT role FROM group_members WHERE group_id = ? AND user_id = ?", [id, req.user.id]);
        
        if (membership.length === 0) return res.status(403).json({ error: "Trebuie să fii membru pentru a posta!" });

        // Dacă utilizatorul nu pune titlu sau tag, punem niște valori default
        const finalTitle = title || 'Fără titlu';
        const finalType = post_type || 'GENERAL';
        const finalImage = image_url || null;

        await conn.query(
            "INSERT INTO posts (user_id, group_id, title, content, post_type, image_url) VALUES (?, ?, ?, ?, ?, ?)",
            [req.user.id, id, finalTitle, content, finalType, finalImage]
        );
        res.status(201).json({ message: "Postare adăugată!" });
    } catch (err) {
        console.error("🔥 Eroare SQL la postare:", err);
        res.status(500).json({ error: "Eroare la adăugarea postării." });
    } finally {
        if (conn) conn.release();
    }
});

// ----------------------------------------
// PRELUARE SUCCESORI ELIGIBILI (EXPERT/ADMIN IN GRUP)
// ----------------------------------------
router.get('/:id/eligible-successors', verifyToken, async (req, res) => {
    const { id } = req.params;
    let conn;
    try {
        conn = await req.db.getConnection();
        const successors = await conn.query(`
            SELECT u.id, u.username
            FROM group_members gm
            JOIN users u ON gm.user_id = u.id
            WHERE gm.group_id = ? 
              AND gm.user_id != ? 
              AND u.role IN ('EXPERT', 'ADMINISTRATOR')
        `, [id, req.user.id]);
        res.json(successors);
    } catch (err) {
        console.error("Eroare succesori:", err);
        res.status(500).json({ error: "Eroare la preluarea succesorilor." });
    } finally {
        if (conn) conn.release();
    }
});

// ----------------------------------------
// PĂRĂSIRE GRUP (SI TRANSFER ADMIN)
// ----------------------------------------
router.post('/:id/leave', verifyToken, async (req, res) => {
    const { id } = req.params;
    const { successorId } = req.body; // Primit din frontend
    let conn;
    try {
        conn = await req.db.getConnection();
        const membership = await conn.query("SELECT role FROM group_members WHERE group_id = ? AND user_id = ?", [id, req.user.id]);

        if (membership.length === 0) return res.status(400).json({ error: "Nu ești membru al acestui grup." });

        if (membership[0].role === 'ADMIN') {
            if (!successorId) {
                return res.status(400).json({ error: "Ești administratorul. Trebuie să alegi un succesor expert!" });
            }

            // Verificăm dacă succesorul ales este în grup și este expert
            const succCheck = await conn.query(`
                SELECT u.role FROM group_members gm JOIN users u ON gm.user_id = u.id 
                WHERE gm.group_id = ? AND gm.user_id = ?
            `, [id, successorId]);

            if (succCheck.length === 0 || !['EXPERT', 'ADMINISTRATOR'].includes(succCheck[0].role)) {
                return res.status(400).json({ error: "Succesorul este invalid sau nu este expert." });
            }

            // TRANZACȚIE: Dacă una din aceste 3 comenzi pică, se anulează toate
            await conn.beginTransaction();
            try {
                // 1. Facem noul utilizator ADMIN
                await conn.query("UPDATE group_members SET role = 'ADMIN' WHERE group_id = ? AND user_id = ?", [id, successorId]);
                // 2. Schimbăm proprietarul grupului în cooking_groups
                await conn.query("UPDATE cooking_groups SET created_by = ? WHERE id = ?", [successorId, id]);
                // 3. Ștergem vechiul admin din membri
                await conn.query("DELETE FROM group_members WHERE group_id = ? AND user_id = ?", [id, req.user.id]);
                
                await conn.commit(); // Salvăm modificările
            } catch (txErr) {
                await conn.rollback(); // Anulăm dacă e eroare
                throw txErr;
            }

        } else {
            // Dacă e doar membru simplu
            await conn.query("DELETE FROM group_members WHERE group_id = ? AND user_id = ?", [id, req.user.id]);
        }
        
        res.status(200).json({ message: "Ai părăsit comunitatea." });
    } catch (err) {
        console.error("🔥 Eroare la părăsirea grupului:", err);
        res.status(500).json({ error: "Eroare internă la părăsirea grupului." });
    } finally {
        if (conn) conn.release();
    }
});
module.exports = router;    