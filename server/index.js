require('dotenv').config();
const path = require('path');
const http = require('http');
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const { Server } = require('socket.io');
const { createAdapter } = require('@socket.io/redis-adapter');
const authRoutes = require('./routes/auth');
const messageRoutes = require('./routes/messages');
const { connectRedis, getRedis } = require('./config/redis');
const { requireSocketAuth } = require('./middleware/auth');

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  console.error('JWT_SECRET is missing or shorter than 32 characters');
  process.exit(1);
}

const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:3000';

const app = express();
app.use(cors({ origin: CLIENT_ORIGIN }));
app.use(express.json());

mongoose
  .connect(process.env.MONGO_URL, {
    useNewUrlParser: true,
    useUnifiedTopology: true,
  })
  .then(() => console.log('DB connected'))
  .catch((err) => console.log('DB error:', err.message));

app.get('/api/health', (req, res) =>
  res.json({
    db: mongoose.connection.readyState === 1 ? 'up' : 'down',
    redis: getRedis() ? 'up' : 'off',
  })
);
app.use('/api/auth', authRoutes);
app.use('/api/messages', messageRoutes);

app.use(express.static(path.join(__dirname, '../client/build')));
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../client/build/index.html'));
});

app.use((err, req, res, next) => {
  console.error(err.message);
  if (res.headersSent) return next(err);
  res
    .status(err.status || 500)
    .json({ msg: 'Something went wrong', status: false });
});

async function start() {
  const server = http.createServer(app);
  const io = new Server(server, { cors: { origin: CLIENT_ORIGIN } });
  app.set('io', io);

  // Redis pub/sub lets several server instances deliver each other's messages.
  const pub = await connectRedis();
  if (pub) {
    const sub = pub.duplicate({ disableOfflineQueue: false });
    sub.on('error', (err) => console.error('Redis sub error:', err.message));
    sub.connect().catch((err) => console.error('Redis sub:', err.message));
    // If Redis drops, users on this instance still get messages directly.
    const publish = pub.publish.bind(pub);
    pub.publish = (...args) =>
      publish(...args).catch((err) =>
        console.error('Redis publish:', err.message)
      );
    io.adapter(createAdapter(pub, sub));
  }

  io.use(requireSocketAuth);
  io.on('connection', (socket) => {
    socket.join([`user:${socket.userId}`, `token:${socket.tokenId}`]);
  });

  server.listen(process.env.PORT || 5000, () =>
    console.log(`Server started on ${process.env.PORT || 5000}`)
  );
}

start();
