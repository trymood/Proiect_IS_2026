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

// Configurare Multer pentru salvarea fișierelor
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, uploadDir);
    },
    filename: function (req, file, cb) {
        // Generăm un nume unic folosind data curentă + extensia originală
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + path.extname(file.originalname));
    }
});
const upload = multer({ storage: storage });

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
// GET: FEED PRINCIPAL
// ----------------------------------------
router.get('/feed', authenticateToken, async (req, res) => {
    let conn;
    try {
        conn = await req.db.getConnection();
        const posts = await conn.query(`
            SELECT p.id, p.title, p.content, p.image_url, p.created_at, u.username, u.profile_pic,
            (SELECT COUNT(*) FROM post_likes WHERE post_id = p.id) as likes_count,
            (SELECT COUNT(*) FROM post_likes WHERE post_id = p.id AND user_id = ?) as is_liked,
            (SELECT COUNT(*) FROM saved_posts WHERE post_id = p.id AND user_id = ?) as is_saved
            FROM posts p
            JOIN users u ON p.user_id = u.id
            WHERE p.user_id IN (SELECT followed_id FROM followers WHERE follower_id = ?)
               OR p.user_id = ?
            ORDER BY p.created_at DESC
        `, [req.user.id, req.user.id, req.user.id, req.user.id]);
        
        // Evităm problema cu BigInt 
        const safePosts = posts.map(p => ({
            ...p,
            likes_count: Number(p.likes_count),
            is_liked: Number(p.is_liked) > 0,
            is_saved: Number(p.is_saved) > 0
        }));
        
        res.json(safePosts);
    } catch (err) {
        console.error("Eroare feed:", err);
        res.status(500).json({ error: 'Eroare la încărcarea feed-ului.' });
    } finally {
        if (conn) conn.release();
    }
});
// ----------------------------------------
// GET: CĂUTARE REȚETE (DUPĂ TITLU SAU CONȚINUT/INGREDIENTE)
// ----------------------------------------
router.get('/search', authenticateToken, async (req, res) => {
    const searchQuery = req.query.q;
    if (!searchQuery) return res.json([]);

    let conn;
    try {
        conn = await req.db.getConnection();
        // Folosim % pentru a căuta oriunde în text
        const searchTerm = `%${searchQuery}%`;
        
        const posts = await conn.query(`
            SELECT p.id, p.title, p.content, p.image_url, p.created_at, u.username, u.profile_pic,
            (SELECT COUNT(*) FROM post_likes WHERE post_id = p.id) as likes_count,
            (SELECT COUNT(*) FROM post_likes WHERE post_id = p.id AND user_id = ?) as is_liked,
            (SELECT COUNT(*) FROM saved_posts WHERE post_id = p.id AND user_id = ?) as is_saved
            FROM posts p
            JOIN users u ON p.user_id = u.id
            WHERE p.title LIKE ? OR p.content LIKE ?
            ORDER BY p.created_at DESC
        `, [req.user.id, req.user.id, searchTerm, searchTerm]);
        
        const safePosts = posts.map(p => ({
            ...p,
            likes_count: Number(p.likes_count),
            is_liked: Number(p.is_liked) > 0,
            is_saved: Number(p.is_saved) > 0
        }));
        
        res.json(safePosts);
    } catch (err) {
        console.error("Eroare căutare rețete:", err);
        res.status(500).json({ error: 'Eroare la căutarea rețetelor.' });
    } finally {
        if (conn) conn.release();
    }
});

// ----------------------------------------
// POST: CREARE POSTARE NOUĂ (CU SUPORT PENTRU FIȘIERE)
// ----------------------------------------
// Adăugăm 'upload.single("image")' ca middleware
router.post('/', authenticateToken, upload.single('image'), async (req, res) => {
    // Când folosim fișiere, datele vin din req.body (textul) și req.file (fișierul)
    const { title, description } = req.body;
    
    // Verificăm dacă utilizatorul a încărcat un fișier fizic sau a trimis un URL/text simplu
    let imageUrl = req.body.image || null; 
    if (req.file) {
        imageUrl = `http://localhost:5000/uploads/${req.file.filename}`;
    }

    if (!title || !description) return res.status(400).json({ error: 'Titlul și descrierea sunt obligatorii.' });

    let conn;
    try {
        conn = await req.db.getConnection();
        const result = await conn.query(
            'INSERT INTO posts (user_id, title, content, image_url, created_at) VALUES (?, ?, ?, ?, NOW())',
            [req.user.id, title, description, imageUrl]
        );
        res.status(201).json({ message: 'Postare adăugată!', id: result.insertId.toString() });
    } catch (err) {
        console.error("Eroare salvare postare:", err);
        res.status(500).json({ error: 'Eroare internă.' });
    } finally {
        if (conn) conn.release();
    }
});

// ----------------------------------------
// POST: TOGGLE LIKE
// ----------------------------------------
router.post('/:id/like', authenticateToken, async (req, res) => {
    const postId = req.params.id;
    let conn;
    try {
        conn = await req.db.getConnection();
        const existing = await conn.query("SELECT * FROM post_likes WHERE user_id = ? AND post_id = ?", [req.user.id, postId]);
        
        if (existing.length > 0) {
            await conn.query("DELETE FROM post_likes WHERE user_id = ? AND post_id = ?", [req.user.id, postId]);
            res.json({ message: "Unliked" });
        } else {
            await conn.query("INSERT INTO post_likes (user_id, post_id) VALUES (?, ?)", [req.user.id, postId]);
            res.json({ message: "Liked" });
        }
    } catch (err) {
        res.status(500).json({ error: 'Eroare la like.' });
    } finally {
        if (conn) conn.release();
    }
});

// ----------------------------------------
// POST: TOGGLE SAVE RECIPE
// ----------------------------------------
router.post('/:id/save', authenticateToken, async (req, res) => {
    const postId = req.params.id;
    let conn;
    try {
        conn = await req.db.getConnection();
        const existing = await conn.query("SELECT * FROM saved_posts WHERE user_id = ? AND post_id = ?", [req.user.id, postId]);
        
        if (existing.length > 0) {
            await conn.query("DELETE FROM saved_posts WHERE user_id = ? AND post_id = ?", [req.user.id, postId]);
            res.json({ message: "Unsaved" });
        } else {
            await conn.query("INSERT INTO saved_posts (user_id, post_id) VALUES (?, ?)", [req.user.id, postId]);
            res.json({ message: "Saved" });
        }
    } catch (err) {
        res.status(500).json({ error: 'Eroare la salvare.' });
    } finally {
        if (conn) conn.release();
    }
});


// ----------------------------------------
// GET: POSTĂRI PENTRU UN PROFIL SPECIFIC (CU STATISTICI DE INTERACȚIUNE)
// ----------------------------------------
router.get('/user/:targetId?', authenticateToken, async (req, res) => {
    const targetUserId = req.params.targetId || req.user.id;
    let conn;
    try {
        conn = await req.db.getConnection();
        // Adăugăm sub-interogările pentru counts, la fel ca la feed
        const posts = await conn.query(`
            SELECT p.id, p.title, p.content, p.image_url, p.created_at,
            (SELECT COUNT(*) FROM post_likes WHERE post_id = p.id) as likes_count,
            (SELECT COUNT(*) FROM post_likes WHERE post_id = p.id AND user_id = ?) as is_liked,
            (SELECT COUNT(*) FROM saved_posts WHERE post_id = p.id AND user_id = ?) as is_saved
            FROM posts p
            WHERE p.user_id = ? 
            ORDER BY p.created_at DESC
        `, [req.user.id, req.user.id, targetUserId]);
        
        // Evităm problema cu BigInt conversion
        const safePosts = posts.map(p => ({
            ...p,
            likes_count: Number(p.likes_count),
            is_liked: Number(p.is_liked) > 0,
            is_saved: Number(p.is_saved) > 0
        }));
        
        res.json(safePosts);
    } catch (err) {
        console.error("Eroare postări profil:", err);
        res.status(500).json({ error: 'Eroare la preluarea postărilor.' });
    } finally {
        if (conn) conn.release();
    }
});
// ----------------------------------------
// GET: PRELUARE COMENTARII PENTRU O POSTARE
// ----------------------------------------
router.get('/:id/comments', authenticateToken, async (req, res) => {
    const postId = req.params.id;
    let conn;
    try {
        conn = await req.db.getConnection();
        const comments = await conn.query(`
            SELECT c.id, c.content, c.created_at, u.username, u.profile_pic
            FROM comments c
            JOIN users u ON c.user_id = u.id
            WHERE c.post_id = ?
            ORDER BY c.created_at ASC
        `, [postId]);
        res.json(comments);
    } catch (err) {
        console.error("Eroare preluare comentarii:", err);
        res.status(500).json({ error: 'Eroare la preluarea comentariilor.' });
    } finally {
        if (conn) conn.release();
    }
});

// ----------------------------------------
// POST: ADĂUGARE COMENTARIU
// ----------------------------------------
router.post('/:id/comments', authenticateToken, async (req, res) => {
    const postId = req.params.id;
    const { content } = req.body;
    
    if (!content || !content.trim()) {
        return res.status(400).json({ error: 'Comentariul nu poate fi gol.' });
    }

    let conn;
    try {
        conn = await req.db.getConnection();
        await conn.query(
            "INSERT INTO comments (post_id, user_id, content, created_at) VALUES (?, ?, ?, NOW())",
            [postId, req.user.id, content]
        );
        res.status(201).json({ message: "Comentariu adăugat!" });
    } catch (err) {
        console.error("Eroare adăugare comentariu:", err);
        res.status(500).json({ error: 'Eroare internă la adăugarea comentariului.' });
    } finally {
        if (conn) conn.release();
    }
});

// ----------------------------------------
// GET: PRELUARE O SINGURĂ POSTARE DUPĂ ID (DETALII REȚETĂ)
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

        // Conversie sigură BigInt -> Number
        const post = posts[0];
        post.likes_count = Number(post.likes_count);
        post.is_liked = Number(post.is_liked) > 0;
        post.is_saved = Number(post.is_saved) > 0;

        res.json(post);
    } catch (err) {
        console.error("Eroare preluare rețetă unică:", err);
        res.status(500).json({ error: 'Eroare la încărcarea detaliilor rețetei.' });
    } finally {
        if (conn) conn.release();
    }
});
module.exports = router;