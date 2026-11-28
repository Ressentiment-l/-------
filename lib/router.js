'use strict';
const express = require('express');
const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');
const { User, ProgressLog } = require('./db');
const { createSession, destroySession, requireAuth, verifyCsrf } = require('./auth');

const router = express.Router();
const CATEGORIES = ['練習', '学習', '制作', 'タスク'];

function clampInt(value, min, max, fallback) {
  const num = parseInt(value, 10);
  if (Number.isNaN(num)) return fallback;
  return Math.min(Math.max(num, min), max);
}

router.get('/', (req, res) => {
  res.redirect('/logs');
});

router.get('/login', (req, res) => {
  const theme = req.cookies.theme || 'light';
  res.render('login', { error: null, message: null, theme });
});

router.post('/register', async (req, res) => {
  const theme = req.cookies.theme || 'light';
  const username = (req.body.username || '').trim();
  const password = req.body.password || '';

  if (username.length < 2 || username.length > 20 || password.length < 4) {
    return res.render('login', {
      error: 'ユーザー名は2〜20文字、パスワードは4文字以上で入力してください。',
      message: null,
      theme
    });
  }

  try {
    const existing = await User.findOne({ where: { username } });
    if (existing) {
      return res.render('login', {
        error: 'そのユーザー名は既に使用されています。',
        message: null,
        theme
      });
    }
    const passwordHash = await bcrypt.hash(password, 10);
    await User.create({ username, passwordHash, isAdmin: false });
    res.render('login', {
      error: null,
      message: '登録が完了しました！下のフォームからログインしてください。',
      theme
    });
  } catch (err) {
    console.error(err);
    res.status(500).send('サーバーエラーが発生しました');
  }
});

router.post('/login', async (req, res) => {
  const theme = req.cookies.theme || 'light';
  const username = (req.body.username || '').trim();
  const password = req.body.password || '';

  const user = await User.findOne({ where: { username } });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.render('login', {
      error: 'ユーザー名またはパスワードが間違っています。',
      message: null,
      theme
    });
  }

  const { sessionId } = createSession(user.username);
  res.cookie('session_id', sessionId, {
    httpOnly: true,
    sameSite: 'lax'
  });
  res.redirect('/logs');
});

router.get('/logout', (req, res) => {
  destroySession(req.cookies.session_id);
  res.clearCookie('session_id');
  res.redirect('/login');
});

router.get('/change-theme', (req, res) => {
  const current = req.cookies.theme || 'light';
  const nextTheme = current === 'dark' ? 'light' : 'dark';
  res.cookie('theme', nextTheme, { maxAge: 30 * 24 * 60 * 60 * 1000 });
  res.redirect('/logs');
});

// 一覧・検索・絞り込み・サマリー集計（Read）
router.get('/logs', requireAuth, async (req, res) => {
  const theme = req.cookies.theme || 'light';
  const keyword = (req.query.q || '').trim();
  const selectedCategory = req.query.category || '';

  const where = {};
  if (keyword) {
    where[Op.or] = [
      { title: { [Op.like]: `%${keyword}%` } },
      { memo: { [Op.like]: `%${keyword}%` } }
    ];
  }
  if (selectedCategory && CATEGORIES.includes(selectedCategory)) {
    where.category = selectedCategory;
  }

  const logs = await ProgressLog.findAll({
    where,
    order: [['id', 'DESC']]
  });

  const totalCount = logs.length;
  const totalMinutes = logs.reduce((sum, item) => sum + item.minutes, 0);
  const avgRating = totalCount > 0
    ? (logs.reduce((sum, item) => sum + item.rating, 0) / totalCount).toFixed(1)
    : '0.0';

  res.render('logs', {
    logs,
    user: req.user,
    csrfToken: req.csrfToken,
    categories: CATEGORIES,
    keyword,
    selectedCategory,
    stats: { totalCount, totalMinutes, avgRating },
    theme
  });
});

// 新規記録作成（Create）
router.post('/logs', requireAuth, verifyCsrf, async (req, res) => {
  const title = (req.body.title || '').trim();
  const category = CATEGORIES.includes(req.body.category) ? req.body.category : '練習';
  const minutes = clampInt(req.body.minutes, 1, 1440, 30);
  const rating = clampInt(req.body.rating, 1, 5, 3);
  const memo = (req.body.memo || '').trim();

  if (title && title.length <= 100 && memo.length <= 500) {
    await ProgressLog.create({
      title,
      category,
      minutes,
      rating,
      memo,
      postedBy: req.user.username
    });
  }
  res.redirect('/logs');
});

// 編集画面表示
router.get('/logs/:id/edit', requireAuth, async (req, res) => {
  const theme = req.cookies.theme || 'light';
  const log = await ProgressLog.findByPk(req.params.id);

  if (!log) {
    return res.status(404).send('記録が見つかりません');
  }
  if (log.postedBy !== req.user.username && !req.user.isAdmin) {
    return res.status(403).send('編集権限がありません');
  }

  res.render('edit', {
    log,
    user: req.user,
    csrfToken: req.csrfToken,
    categories: CATEGORIES,
    theme
  });
});

// 記録更新処理（Update）
router.post('/logs/:id/update', requireAuth, verifyCsrf, async (req, res) => {
  const log = await ProgressLog.findByPk(req.params.id);
  if (!log) {
    return res.status(404).send('記録が見つかりません');
  }
  if (log.postedBy !== req.user.username && !req.user.isAdmin) {
    return res.status(403).send('編集権限がありません');
  }

  const title = (req.body.title || '').trim();
  const category = CATEGORIES.includes(req.body.category) ? req.body.category : log.category;
  const minutes = clampInt(req.body.minutes, 1, 1440, log.minutes);
  const rating = clampInt(req.body.rating, 1, 5, log.rating);
  const memo = (req.body.memo || '').trim();

  if (title && title.length <= 100 && memo.length <= 500) {
    log.title = title;
    log.category = category;
    log.minutes = minutes;
    log.rating = rating;
    log.memo = memo;
    await log.save();
  }
  res.redirect('/logs');
});

// 記録削除処理（Delete）
router.post('/logs/:id/delete', requireAuth, verifyCsrf, async (req, res) => {
  const log = await ProgressLog.findByPk(req.params.id);
  if (!log) {
    return res.status(404).send('記録が見つかりません');
  }
  if (log.postedBy !== req.user.username && !req.user.isAdmin) {
    return res.status(403).send('削除権限がありません');
  }

  await log.destroy();
  res.redirect('/logs');
});

module.exports = router;