const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Creăm folderul 'uploads' automat dacă nu există
const uploadDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir);
}

// Configurare Multer pentru salvarea fișierelor de imagini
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

// Middleware pentru autentificare inclus direct în rute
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

// ----------------------------------------
// 1. GET: FEED-UL PRINCIPAL (HOME)
// ----------------------------------------
router.get('/feed', authenticateToken, async (req, res) => {
    let conn;
    try {
        conn = await req.db.getConnection();
        const userId = req.user.id;

        // Selectăm postările utilizatorului logat + ale celor urmăriți, excluzând grupurile
        const posts = await conn.query(`
            SELECT p.id, p.user_id, p.group_id, p.title, p.content, p.image_url, p.created_at, p.post_type,
                   u.username, u.profile_pic,
                   (SELECT COUNT(*) FROM post_likes WHERE post_id = p.id) as likes_count,
                   (SELECT COUNT(*) FROM post_likes WHERE post_id = p.id AND user_id = ?) as is_liked,
                   (SELECT COUNT(*) FROM saved_posts WHERE post_id = p.id AND user_id = ?) as is_saved
            FROM posts p
            JOIN users u ON p.user_id = u.id
            WHERE (p.user_id IN (SELECT following_id FROM followers WHERE follower_id = ?) OR p.user_id = ?)
              AND p.group_id IS NULL
            ORDER BY p.created_at DESC
        `, [userId, userId, userId, userId]);

        const safePosts = posts.map(p => ({
            ...p,
            likes_count: Number(p.likes_count),
            is_liked: Number(p.is_liked) > 0,
            is_saved: Number(p.is_saved) > 0
        }));

        res.json(safePosts);
    } catch (err) {
        console.error("Eroare la preluarea feed-ului:", err);
        res.status(500).json({ error: 'Eroare la preluarea postărilor din feed.' });
    } finally {
        if (conn) conn.release();
    }
});

// ----------------------------------------
// 2. GET: REȚETE SALVATE DE UTILIZATOR
// ----------------------------------------
router.get('/saved', authenticateToken, async (req, res) => {
    let conn;
    try {
        conn = await req.db.getConnection();
        const userId = req.user.id;

        const posts = await conn.query(`
            SELECT p.id, p.user_id, p.group_id, p.title, p.content, p.image_url, p.created_at, p.post_type,
                   u.username, u.profile_pic,
                   cg.name AS group_name,
                   (SELECT COUNT(*) FROM post_likes WHERE post_id = p.id) as likes_count,
                   (SELECT COUNT(*) FROM post_likes WHERE post_id = p.id AND user_id = ?) as is_liked,
                   1 as is_saved
            FROM saved_posts sp
            JOIN posts p ON sp.post_id = p.id
            JOIN users u ON p.user_id = u.id
            LEFT JOIN cooking_groups cg ON p.group_id = cg.id
            WHERE sp.user_id = ?
            ORDER BY sp.saved_at DESC
        `, [userId, userId]);

        const safePosts = posts.map(p => ({
            ...p,
            likes_count: Number(p.likes_count),
            is_liked: Number(p.is_liked) > 0,
            is_saved: true
        }));

        res.json(safePosts);
    } catch (err) {
        console.error("Eroare la rețete salvate:", err);
        res.status(500).json({ error: 'Eroare la încărcarea rețetelor salvate.' });
    } finally {
        if (conn) conn.release();
    }
});

// ----------------------------------------
// 3. GET: CĂUTARE REȚETE
// ----------------------------------------
router.get('/search', authenticateToken, async (req, res) => {
    const q = req.query.q || '';
    let conn;
    try {
        conn = await req.db.getConnection();
        const userId = req.user.id;

        const posts = await conn.query(`
            SELECT p.id, p.user_id, p.group_id, p.title, p.content, p.image_url, p.created_at, p.post_type,
                   u.username, u.profile_pic,
                   (SELECT COUNT(*) FROM post_likes WHERE post_id = p.id) as likes_count,
                   (SELECT COUNT(*) FROM post_likes WHERE post_id = p.id AND user_id = ?) as is_liked,
                   (SELECT COUNT(*) FROM saved_posts WHERE post_id = p.id AND user_id = ?) as is_saved
            FROM posts p
            JOIN users u ON p.user_id = u.id
            WHERE (p.title LIKE ? OR p.content LIKE ?) AND p.group_id IS NULL
            ORDER BY p.created_at DESC
        `, [userId, userId, `%${q}%`, `%${q}%`]);

        const safePosts = posts.map(p => ({
            ...p,
            likes_count: Number(p.likes_count),
            is_liked: Number(p.is_liked) > 0,
            is_saved: Number(p.is_saved) > 0
        }));

        res.json(safePosts);
    } catch (err) {
        res.status(500).json({ error: err.message });
    } finally {
        if (conn) conn.release();
    }
});

// ----------------------------------------
// 4. POST: CREARE POSTARE NOUĂ (GLOBALĂ)
// ----------------------------------------
router.post('/create', authenticateToken, upload.single('image'), async (req, res) => {
    const { title, content, post_type } = req.body;
    const userId = req.user.id;
    let imageUrl = null;

    if (req.file) {
        imageUrl = `http://${req.hostname}:5000/uploads/${req.file.filename}`;
    }

    let conn;
    try {
        conn = await req.db.getConnection();
        await conn.query(
            "INSERT INTO posts (user_id, title, content, image_url, post_type) VALUES (?, ?, ?, ?, ?)",
            [userId, title, content, imageUrl, post_type || 'GENERAL']
        );
        res.json({ success: true, message: 'Postare creata cu succes!' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    } finally {
        if (conn) conn.release();
    }
});

// ----------------------------------------
// 5. GET: POSTĂRILE MELE (PROPRII)
// ----------------------------------------
router.get('/user', authenticateToken, async (req, res) => {
    let conn;
    try {
        conn = await req.db.getConnection();
        const userId = req.user.id;

        const posts = await conn.query(`
            SELECT p.id, p.title, p.content, p.image_url, p.created_at, u.username, u.profile_pic, p.user_id,
            (SELECT COUNT(*) FROM post_likes WHERE post_id = p.id) as likes_count,
            (SELECT COUNT(*) FROM post_likes WHERE post_id = p.id AND user_id = ?) as is_liked,
            (SELECT COUNT(*) FROM saved_posts WHERE post_id = p.id AND user_id = ?) as is_saved
            FROM posts p
            JOIN users u ON p.user_id = u.id
            WHERE p.user_id = ? AND p.group_id IS NULL
            ORDER BY p.created_at DESC
        `, [userId, userId, userId]);

        const safePosts = posts.map(p => ({
            ...p,
            likes_count: Number(p.likes_count),
            is_liked: Number(p.is_liked) > 0,
            is_saved: Number(p.is_saved) > 0
        }));

        res.json(safePosts);
    } catch (err) {
        res.status(500).json({ error: err.message });
    } finally {
        if (conn) conn.release();
    }
});

// ----------------------------------------
// 6. GET: POSTĂRILE UNUI ANUMIT UTILIZATOR DUPĂ ID
// ----------------------------------------
router.get('/user/:id', authenticateToken, async (req, res) => {
    let conn;
    try {
        conn = await req.db.getConnection();
        const targetUserId = req.params.id;
        const currentUserId = req.user.id;

        const posts = await conn.query(`
            SELECT p.id, p.title, p.content, p.image_url, p.created_at, u.username, u.profile_pic, p.user_id,
            (SELECT COUNT(*) FROM post_likes WHERE post_id = p.id) as likes_count,
            (SELECT COUNT(*) FROM post_likes WHERE post_id = p.id AND user_id = ?) as is_liked,
            (SELECT COUNT(*) FROM saved_posts WHERE post_id = p.id AND user_id = ?) as is_saved
            FROM posts p
            JOIN users u ON p.user_id = u.id
            WHERE p.user_id = ? AND p.group_id IS NULL
            ORDER BY p.created_at DESC
        `, [currentUserId, currentUserId, targetUserId]);

        const safePosts = posts.map(p => ({
            ...p,
            likes_count: Number(p.likes_count),
            is_liked: Number(p.is_liked) > 0,
            is_saved: Number(p.is_saved) > 0
        }));

        res.json(safePosts);
    } catch (err) {
        res.status(500).json({ error: err.message });
    } finally {
        if (conn) conn.release();
    }
});

// ----------------------------------------
// 7. GET: O SINGURĂ POSTARE (DETALII REȚETĂ)
// ----------------------------------------
router.get('/single/:id', authenticateToken, async (req, res) => {
    const postId = req.params.id;
    let conn;
    try {
        conn = await req.db.getConnection();
        const posts = await conn.query(`
            SELECT p.id, p.title, p.content, p.image_url, p.created_at, u.username, u.profile_pic, p.user_id,
            (SELECT COUNT(*) FROM post_likes WHERE post_id = p.id) as likes_count,
            (SELECT COUNT(*) FROM post_likes WHERE post_id = p.id AND user_id = ?) as is_liked,
            (SELECT COUNT(*) FROM saved_posts WHERE post_id = p.id AND user_id = ?) as is_saved
            FROM posts p
            JOIN users u ON p.user_id = u.id
            WHERE p.id = ?
        `, [req.user.id, req.user.id, postId]);

        if (posts.length === 0) {
            return res.status(404).json({ error: 'Rețeta nu a fost găsită.' });
        }

        const post = posts[0];
        post.likes_count = Number(post.likes_count);
        post.is_liked = Number(post.is_liked) > 0;
        post.is_saved = Number(post.is_saved) > 0;

        res.json(post);
    } catch (err) {
        res.status(500).json({ error: err.message });
    } finally {
        if (conn) conn.release();
    }
});

// ----------------------------------------
// 8. POST: LIKE / UNLIKE POSTARE
// ----------------------------------------
router.post('/:id/like', authenticateToken, async (req, res) => {
    const postId = req.params.id;
    const userId = req.user.id;
    let conn;
    try {
        conn = await req.db.getConnection();
        const existing = await conn.query("SELECT * FROM post_likes WHERE post_id = ? AND user_id = ?", [postId, userId]);
        
        if (existing.length > 0) {
            await conn.query("DELETE FROM post_likes WHERE post_id = ? AND user_id = ?", [postId, userId]);
            res.json({ is_liked: false });
        } else {
            await conn.query("INSERT INTO post_likes (post_id, user_id) VALUES (?, ?)", [postId, userId]);
            res.json({ is_liked: true });
        }
    } catch (err) {
        res.status(500).json({ error: err.message });
    } finally {
        if (conn) conn.release();
    }
});

// ----------------------------------------
// 9. POST: SAVE / UNSAVE REȚETĂ
// ----------------------------------------
router.post('/:id/save', authenticateToken, async (req, res) => {
    const postId = req.params.id;
    const userId = req.user.id;
    let conn;
    try {
        conn = await req.db.getConnection();
        const existing = await conn.query("SELECT * FROM saved_posts WHERE post_id = ? AND user_id = ?", [postId, userId]);
        
        if (existing.length > 0) {
            await conn.query("DELETE FROM saved_posts WHERE post_id = ? AND user_id = ?", [postId, userId]);
            res.json({ is_saved: false });
        } else {
            await conn.query("INSERT INTO saved_posts (post_id, user_id) VALUES (?, ?)", [postId, userId]);
            res.json({ is_saved: true });
        }
    } catch (err) {
        res.status(500).json({ error: err.message });
    } finally {
        if (conn) conn.release();
    }
});

// ----------------------------------------
// 10. GET: COMENTARIILE UNEI POSTĂRI
// ----------------------------------------
router.get('/:id/comments', authenticateToken, async (req, res) => {
    const postId = req.params.id;
    let conn;
    try {
        conn = await req.db.getConnection();
        const comments = await conn.query(`
            SELECT pc.id, pc.content, pc.created_at, pc.user_id, u.username, u.profile_pic
            FROM comments pc
            JOIN users u ON pc.user_id = u.id
            WHERE pc.post_id = ?
            ORDER BY pc.created_at ASC
        `, [postId]);
        res.json(comments);
    } catch (err) {
        res.status(500).json({ error: err.message });
    } finally {
        if (conn) conn.release();
    }
});

// ----------------------------------------
// 11. POST: ADĂUGARE COMENTARIU NOU
// ----------------------------------------
router.post('/:id/comments', authenticateToken, async (req, res) => {
    const postId = req.params.id;
    const userId = req.user.id;
    const { content } = req.body;

    if (!content || !content.trim()) {
        return res.status(400).json({ error: 'Comentariul nu poate fi gol.' });
    }

    let conn;
    try {
        conn = await req.db.getConnection();
        await conn.query(
            "INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)",
            [postId, userId, content]
        );
        res.json({ success: true, message: 'Comentariu adaugat cu succes!' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    } finally {
        if (conn) conn.release();
    }
});

module.exports = router;
