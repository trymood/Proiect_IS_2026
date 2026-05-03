const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');

// Middleware pentru verificarea token-ului
// Daca ai deja acest middleware exportat din alt fisier (ex: middleware/auth.js), il poti importa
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

// POST: Creare postare noua
router.post('/', authenticateToken, async (req, res) => {
    const { title, description, image } = req.body;
    const userId = req.user.id;

    if (!title || !description) {
        return res.status(400).json({ error: 'Titlul si descrierea sunt obligatorii.' });
    }

    try {
        const result = await req.db.query(
            'INSERT INTO posts (user_id, title, description, image, created_at) VALUES (?, ?, ?, ?, NOW())',
            [userId, title, description, image]
        );
        res.status(201).json({ message: 'Postare adaugata cu succes', id: result.insertId.toString() });
    } catch (err) {
        console.error("Eroare la adaugarea postarii:", err);
        res.status(500).json({ error: 'Eroare interna la salvarea postarii.' });
    }
});

// GET: Preluarea postarilor pentru utilizatorul logat (afisate pe profil)
router.get('/user', authenticateToken, async (req, res) => {
    const userId = req.user.id;

    try {
        const posts = await req.db.query(
            'SELECT * FROM posts WHERE user_id = ? ORDER BY created_at DESC',
            [userId]
        );
        
        // MariaDB returneaza rezultatele ca un array
        res.json(posts);
    } catch (err) {
        console.error("Eroare la preluarea postarilor:", err);
        res.status(500).json({ error: 'Eroare interna la preluarea postarilor.' });
    }
});

module.exports = router;