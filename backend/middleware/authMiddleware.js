const jwt = require('jsonwebtoken');

const verifyToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    if (!authHeader) return res.status(403).send("Token lipsă!");

    const token = authHeader.split(' ')[1]; // Format: Bearer <token>
    jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
        if (err) return res.status(401).send("Token invalid!");
        req.user = decoded; // conține id și role
        next();
    });
};

const isAdmin = (req, res, next) => {
    if (req.user.role !== 'ADMINISTRATOR') return res.status(403).send("Acces interzis!");
    next();
};

module.exports = { verifyToken, isAdmin };