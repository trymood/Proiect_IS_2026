const express = require('express');
const cors = require('cors');
const path = require('path');
const mariadb = require('mariadb');
const groupsRoutes = require('./routes/groups');
require('dotenv').config();

const app = express();
app.use(cors());
// Mărim limita de mărime a payload-ului la 10 Megabytes pentru poze
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));


// Conexiunea la baza de date
const pool = mariadb.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    connectionLimit: 5
});

// Transmitem pool-ul către rute
app.use((req, res, next) => {
    req.db = pool;
    next();
});

// Importăm rutele
app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/posts', require('./routes/posts'));
app.use('/api/groups', groupsRoutes);

app.listen(5000, () => console.log('Backend SPICE pornit pe portul 5000'));