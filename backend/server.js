const express = require('express');
const http = require('http'); 
const { Server } = require('socket.io'); 
const cors = require('cors');
const path = require('path');
const mariadb = require('mariadb');
require('dotenv').config();

const app = express();
const server = http.createServer(app); // Serverul HTTP care va ține și Express și WebSockets

// Configurare Socket.io (permitem conexiuni de oriunde din rețea)
const io = new Server(server, {
    cors: { origin: "*", methods: ["GET", "POST"] }
});

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

const pool = mariadb.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    connectionLimit: 5
});

app.use((req, res, next) => {
    req.db = pool;
    next();
});

// Rutele tale clasice
app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/groups', require('./routes/groups'));
app.use('/api/posts', require('./routes/posts'));
app.use('/api/messages', require('./routes/messages'));

// --- LOGICA PENTRU WEBSOCKETS (LIVE CHAT) ---
const activeUsers = new Map(); // Ținem minte ce utilizator (ID) are ce conexiune activă (Socket ID)

io.on('connection', (socket) => {
    console.log('Un dispozitiv s-a conectat:', socket.id);

    // Când un user intră în aplicație, se "înregistrează" cu ID-ul lui
    socket.on('register', (userId) => {
        activeUsers.set(userId, socket.id);
        console.log(`Userul ${userId} este ONLINE.`);
    });

    // Când se trimite un mesaj
    socket.on('send_message', async (data) => {
        const { sender_id, receiver_id, content } = data;
        let conn;
        try {
            // 1. Salvăm mesajul în baza de date
            conn = await pool.getConnection();
            const result = await conn.query(
                "INSERT INTO messages (sender_id, receiver_id, content) VALUES (?, ?, ?)",
                [sender_id, receiver_id, content]
            );
            
            const newMessage = { id: Number(result.insertId), sender_id, receiver_id, content, created_at: new Date() };

            // 2. Trimitem mesajul ÎN TIMP REAL destinatarului (dacă este online)
            const receiverSocketId = activeUsers.get(receiver_id);
            if (receiverSocketId) {
                io.to(receiverSocketId).emit('receive_message', newMessage);
            }
            // 3. Îi trimitem confirmarea înapoi expeditorului pentru a-l afișa pe ecranul lui
            socket.emit('receive_message', newMessage);

        } catch (err) {
            console.error("Eroare la salvarea mesajului live:", err);
        } finally {
            if (conn) conn.release();
        }
    });

    socket.on('disconnect', () => {
        // Ștergem userul din lista de activi când închide aplicația
        for (let [userId, socketId] of activeUsers.entries()) {
            if (socketId === socket.id) {
                activeUsers.delete(userId);
                break;
            }
        }
        console.log('Dispozitiv deconectat:', socket.id);
    });
});

// ATENȚIE: Pornim 'server', nu 'app'!
server.listen(5000, () => console.log('Backend SPICE & Live Chat pornit pe portul 5000'));