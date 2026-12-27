# Chit-Chat

A real-time chat app: React, Node.js, Express, Socket.io, MongoDB, Redis and JWT.

**Live demo:** https://chit-chat-ikuo.onrender.com (free server, the first load can take about 30 seconds)

![Chat screen](./images/chatsection.png)

## How it works

- **Login:** the server signs a JWT with the user id. Every API call and the Socket.io handshake must send it. The sender of a message always comes from the token, never from the request body.
- **Logout:** a JWT stays valid until it expires, so logout saves the token id in Redis until that time. Every server instance checks it, and open sockets with that token are closed.
- **Sending a message:** it is saved in MongoDB first, then pushed to the other user over Socket.io.
- **More than one server:** Redis pub/sub (the Socket.io Redis adapter) delivers messages between users connected to different instances.
- **Chat history:** cached in Redis for 1 hour. The cache key has a version number that goes up on every new message, so an old copy is never served. MongoDB reads use an index on `users` and `createdAt`.
- **If Redis goes down:** history is read from MongoDB and users on the same instance still get messages live. Logouts made earlier on another instance are not checked until Redis is back.

## Run it locally

You need [Node.js](https://nodejs.org/en/download) 18 or newer, [MongoDB](https://www.mongodb.com/docs/manual/administration/install-community/), and [Redis](https://redis.io/docs/latest/operate/oss_and_stack/install/) (optional).

```shell
git clone https://github.com/adityasipani/chit-chat.git
cd chit-chat/server
cp .env.example .env      # then set JWT_SECRET (openssl rand -hex 32)
npm install
npm start
```

In a second terminal:

```shell
cd chit-chat/client
npm install --legacy-peer-deps
npm start
```

Open http://localhost:3000.

## Tests

With MongoDB and Redis running:

```shell
cd server
npm test
```

The tests start two copies of the server and check login, forged and expired tokens, chat privacy, delivery between instances, the cache and logout.

## Environment variables (server)

| Name | Required | Use |
|---|---|---|
| `MONGO_URL` | yes | MongoDB connection string |
| `JWT_SECRET` | yes | Signs the tokens, at least 32 characters |
| `REDIS_URL` | no | Redis connection string |
| `JWT_EXPIRES_IN` | no | Token lifetime, default `7d` |
| `CLIENT_ORIGIN` | no | Allowed browser origin when the client runs separately |
| `PORT` | no | Default `5000` |
