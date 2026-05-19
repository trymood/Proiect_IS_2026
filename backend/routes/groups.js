const express = require('express');
const router = express.Router(); 
const jwt = require('jsonwebtoken');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// 1. Configurarea folderului pentru poze
const uploadDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir);
}

// 2. Configurarea Multer
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, uploadDir);
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + path.extname(file.originalname));
    }
});
const upload = multer({ storage: storage });

// 3. Middleware-ul de autentificare
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (token == null) return res.status(401).json({ error: 'Token lipsa' });

    jwt.verify(token, process.env.JWT_SECRET || 'secret_key', (err, user) => {
        if (err) return res.status(403).json({ error: 'Token invalid' });
        req.user = user;
        next();
    });
};

// ==========================================
// RUTE PENTRU GRUPURI (COMUNITĂȚI)
// ==========================================

// GET: Preluare toate grupurile
router.get('/', authenticateToken, async (req, res) => {
    let conn;
    try {
        conn = await req.db.getConnection();
        const groups = await conn.query(`
            SELECT g.id, g.name, g.description, u.username as creator_name,
            (SELECT COUNT(*) FROM group_members WHERE group_id = g.id AND user_id = ?) as is_member
            FROM cooking_groups g
            JOIN users u ON g.created_by = u.id
            ORDER BY g.created_at DESC
        `, [req.user.id]);
        
        const formattedGroups = groups.map(g => ({
            ...g,
            is_member: Number(g.is_member) > 0 ? 1 : 0
        }));
        
        res.json(formattedGroups);
    } catch (err) {
        console.error("Eroare preluare grupuri:", err);
        res.status(500).json({ error: "Eroare la preluarea grupurilor." });
    } finally {
        if (conn) conn.release();
    }
});

// POST: Creare grup nou (Doar experți/admini)
router.post('/', authenticateToken, async (req, res) => {
    const { name, description } = req.body;

    if (!name) {
        return res.status(400).json({ error: "Numele grupului este obligatoriu!" });
    }

    let conn;
    try {
        conn = await req.db.getConnection();
        
        // MODIFICARE AICI: Am folosit created_by în loc de creator_id
        const result = await conn.query(
            "INSERT INTO cooking_groups (name, description, created_by, created_at) VALUES (?, ?, ?, NOW())",
            [name, description, req.user.id]
        );
        
        const newGroupId = result.insertId.toString();

        await conn.query(
            "INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES (?, ?, 'ADMIN', NOW())",
            [newGroupId, req.user.id]
        );

        res.status(201).json({ message: "Grup creat cu succes", id: newGroupId });
    } catch (err) {
        console.error("Eroare la crearea grupului:", err);
        res.status(500).json({ error: "Eroare internă la crearea grupului." });
    } finally {
        if (conn) conn.release();
    }
});

// GET: Preluare detalii un singur grup
router.get('/:id', authenticateToken, async (req, res) => {
    let conn;
    try {
        conn = await req.db.getConnection();
        const groups = await conn.query(`
            SELECT g.*, u.username as creator_name,
            (SELECT COUNT(*) FROM group_members WHERE group_id = g.id AND user_id = ?) as isMember,
            (SELECT role FROM group_members WHERE group_id = g.id AND user_id = ?) as memberRole
            FROM cooking_groups g
            JOIN users u ON g.created_by = u.id
            WHERE g.id = ?
        `, [req.user.id, req.user.id, req.params.id]);

        if (groups.length === 0) return res.status(404).json({ error: "Grupul nu a fost găsit." });

        const group = groups[0];
        group.isMember = Number(group.isMember) > 0;
        
        res.json(group);
    } catch (err) {
        console.error("Eroare detalii grup:", err);
        res.status(500).json({ error: "Eroare internă." });
    } finally {
        if (conn) conn.release();
    }
});

// POST: Alăturare la un grup
router.post('/:id/join', authenticateToken, async (req, res) => {
    let conn;
    try {
        conn = await req.db.getConnection();
        await conn.query(
            "INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES (?, ?, 'MEMBER', NOW())",
            [req.params.id, req.user.id]
        );
        res.json({ message: "Te-ai alăturat grupului cu succes!" });
    } catch (err) {
        console.error("Eroare alăturare grup:", err);
        res.status(500).json({ error: "Eroare la alăturare." });
    } finally {
        if (conn) conn.release();
    }
});

// GET: Preluare postări dintr-un grup (ACTUALIZAT CU LIKES ȘI SAVES)
router.get('/:id/posts', authenticateToken, async (req, res) => {
    let conn;
    try {
        conn = await req.db.getConnection();
        const posts = await conn.query(`
            SELECT gp.id, gp.title, gp.content, gp.post_type, gp.image_url, gp.created_at, u.username, u.profile_pic,
            (SELECT COUNT(*) FROM post_likes WHERE post_id = gp.id) as likes_count,
            (SELECT COUNT(*) FROM post_likes WHERE post_id = gp.id AND user_id = ?) as is_liked,
            (SELECT COUNT(*) FROM saved_posts WHERE post_id = gp.id AND user_id = ?) as is_saved
            FROM posts gp
            JOIN users u ON gp.user_id = u.id
            WHERE gp.group_id = ?
            ORDER BY gp.created_at DESC
        `, [req.user.id, req.user.id, req.params.id]);
        
        // Convertim corect datele din BigInt
        const safePosts = posts.map(p => ({
            ...p,
            likes_count: Number(p.likes_count),
            is_liked: Number(p.is_liked) > 0,
            is_saved: Number(p.is_saved) > 0
        }));
        
        res.json(safePosts);
    } catch (err) {
        console.error("Eroare postari grup:", err);
        res.status(500).json({ error: "Eroare internă." });
    } finally {
        if (conn) conn.release();
    }
});

// POST: Creare postare în grup (Cu suport pentru imagini)
router.post('/:id/posts', authenticateToken, upload.single('image'), async (req, res) => {
    const groupId = req.params.id;
    const { title, content, post_type } = req.body;
    
    let imageUrl = null;
    if (req.file) {
        imageUrl = `http://${req.hostname}:5000/uploads/${req.file.filename}`;
    }

    let conn;
    try {
        conn = await req.db.getConnection();
        
        // MODIFICARE AICI: Am schimbat 'group_posts' în 'posts'
        await conn.query(
            "INSERT INTO posts (group_id, user_id, title, content, post_type, image_url, created_at) VALUES (?, ?, ?, ?, ?, ?, NOW())",
            [groupId, req.user.id, title, content, post_type || 'GENERAL', imageUrl]
        );
        res.status(201).json({ message: "Postare adăugată cu succes" });
    } catch (err) {
        console.error("Eroare creare postare in grup:", err);
        res.status(500).json({ error: "Eroare la adăugarea postării în grup" });
    } finally {
        if (conn) conn.release();
    }
});

// GET: Succesori eligibili (Părăsire grup ca ADMIN)
router.get('/:id/eligible-successors', authenticateToken, async (req, res) => {
    let conn;
    try {
        conn = await req.db.getConnection();
        const successors = await conn.query(`
            SELECT u.id, u.username 
            FROM group_members gm
            JOIN users u ON gm.user_id = u.id
            WHERE gm.group_id = ? AND gm.user_id != ? AND (u.role = 'EXPERT' OR u.role = 'ADMINISTRATOR')
        `, [req.params.id, req.user.id]);
        
        res.json(successors);
    } catch (err) {
        console.error("Eroare succesori:", err);
        res.status(500).json({ error: "Eroare la preluarea succesorilor." });
    } finally {
        if (conn) conn.release();
    }
});

// POST: Părăsește grupul (cu posibilitate de transfer admin)
router.post('/:id/leave', authenticateToken, async (req, res) => {
    const successorId = req.body.successorId;
    let conn;
    try {
        conn = await req.db.getConnection();
        await conn.beginTransaction();

        // Dacă e admin și predă ștafeta
        if (successorId) {
            await conn.query("UPDATE group_members SET role = 'ADMIN' WHERE group_id = ? AND user_id = ?", [req.params.id, successorId]);
        }

        // Ștergem userul din grup
        await conn.query("DELETE FROM group_members WHERE group_id = ? AND user_id = ?", [req.params.id, req.user.id]);

        await conn.commit();
        res.json({ message: "Ai părăsit grupul." });
    } catch (err) {
        if (conn) await conn.rollback();
        console.error("Eroare părăsire grup:", err);
        res.status(500).json({ error: "Eroare la părăsirea grupului." });
    } finally {
        if (conn) conn.release();
    }
});


module.exports = router;