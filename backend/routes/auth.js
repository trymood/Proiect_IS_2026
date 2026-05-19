const express = require('express');
const bcrypt = require('bcryptjs'); // Varianta sigură, independentă de OS
const jwt = require('jsonwebtoken');
const router = express.Router();

// ----------------------------------------
// RUTA DE ÎNREGISTRARE (REGISTER)
// ----------------------------------------
router.post('/register', async (req, res) => {
    const { username, email, password, age } = req.body;
    let conn;
    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        conn = await req.db.getConnection();
        
        await conn.query(
            "INSERT INTO users (username, email, password_hash, age) VALUES (?, ?, ?, ?)",
            [username, email, hashedPassword, age]
        );
        
        res.status(201).json({ message: "Cont creat cu succes! Te poți autentifica." });
    } catch (err) {
        // Aici afișăm eroarea REALĂ în logurile backend-ului
        console.error("🔥 Eroare la INREGISTRARE:", err); 
        
        // Dacă utilizatorul sau emailul există deja
        if (err.code === 'ER_DUP_ENTRY') {
            return res.status(400).json({ error: "Acest email sau nume de utilizator există deja în sistem!" });
        }
        res.status(500).json({ error: "Eroare internă a serverului la înregistrare." });
    } finally {
        if (conn) conn.release();
    }
});

// ----------------------------------------
// RUTA DE AUTENTIFICARE (LOGIN)
// ----------------------------------------
router.post('/login', async (req, res) => {
    const { email, password } = req.body;
    let conn;
    try {
        conn = await req.db.getConnection();
        const rows = await conn.query("SELECT * FROM users WHERE email = ? AND deleted_at IS NULL", [email]);
        
        if (rows.length === 0) return res.status(400).json({ error: "Utilizator inexistent." });
        const user = rows[0];

        if (user.is_blocked) return res.status(403).json({ error: "Cont blocat temporar (Soft Block)." });

        const validPassword = await bcrypt.compare(password, user.password_hash);
        if (!validPassword) {
            const noAttempts = user.failed_attempts + 1;
            let isBlocked = noAttempts >= 5;
            await conn.query("UPDATE users SET failed_attempts = ?, is_blocked = ? WHERE id = ?", [noAttempts, isBlocked, user.id]);
            return res.status(400).json({ error: "Parolă incorectă." });
        }

        // Resetăm încercările la login succes
        await conn.query("UPDATE users SET failed_attempts = 0 WHERE id = ?", [user.id]);
        
        const token = jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '24h' });
        res.json({ token, user: { id: user.id, username: user.username, role: user.role } });
    } catch (err) {
        // Aici evităm ca serverul să crape și returnăm eroarea elegant!
        console.error("🔥 Eroare la LOGIN:", err);
        res.status(500).json({ error: "Eroare internă a serverului la autentificare." });
    } finally {
        if (conn) conn.release();
    }
});

// ----------------------------------------
// RUTĂ MAGICĂ PENTRU RESETARE / CREARE ADMIN
// ----------------------------------------
router.get('/magic-reset', async (req, res) => {
    let conn;
    try {
        const hashedPassword = await bcrypt.hash('admin123', 10);
        conn = await req.db.getConnection();
        
        // Încercăm să actualizăm parola
        const result = await conn.query(
            "UPDATE users SET password_hash = ?, failed_attempts = 0, is_blocked = 0 WHERE email = 'admin@spice.ro'", 
            [hashedPassword]
        );
        
        // Dacă rândurile afectate sunt 0, înseamnă că adminul a fost șters! Îl creăm de la zero.
        if (result.affectedRows === 0) {
            await conn.query(
                "INSERT INTO users (username, email, password_hash, role, is_verified) VALUES ('admin', 'admin@spice.ro', ?, 'ADMINISTRATOR', TRUE)",
                [hashedPassword]
            );
            return res.send("<h1>GATA! Contul de admin a fost CREAT de la zero. Parola este: <b>admin123</b></h1><p>Te poți întoarce pe platformă să te loghezi.</p>");
        }
        
        res.send("<h1>GATA! Parola adminului a fost resetată la: <b>admin123</b></h1><p>Te poți întoarce pe platformă să te loghezi.</p>");
    } catch (err) {
        console.error(err);
        res.status(500).send("Eroare la resetare/creare admin.");
    } finally {
        if (conn) conn.release();
    }
});

module.exports = router;