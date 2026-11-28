'use strict';
const crypto = require('crypto');
const { User } = require('./db');

const sessions = new Map();

function createSession(username) {
  const sessionId = crypto.randomBytes(24).toString('hex');
  const csrfToken = crypto.randomBytes(24).toString('hex');
  sessions.set(sessionId, { username, csrfToken });
  return { sessionId, csrfToken };
}

function getSession(sessionId) {
  if (!sessionId) return null;
  return sessions.get(sessionId) || null;
}

function destroySession(sessionId) {
  sessions.delete(sessionId);
}

async function requireAuth(req, res, next) {
  const sessionId = req.cookies.session_id;
  const session = getSession(sessionId);
  if (!session) {
    return res.redirect('/login');
  }
  const user = await User.findOne({ where: { username: session.username } });
  if (!user) {
    destroySession(sessionId);
    return res.redirect('/login');
  }
  req.user = user;
  req.csrfToken = session.csrfToken;
  next();
}

function verifyCsrf(req, res, next) {
  const token = req.body.csrfToken;
  if (!token || token !== req.csrfToken) {
    return res.status(403).send('不正なリクエストです（CSRF検証エラー）');
  }
  next();
}

module.exports = {
  createSession,
  getSession,
  destroySession,
  requireAuth,
  verifyCsrf
};