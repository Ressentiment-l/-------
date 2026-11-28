'use strict';
const express = require('express');
const cookieParser = require('cookie-parser');
const path = require('path');
const { initDB } = require('./lib/db');
const router = require('./lib/router');

const app = express();
const PORT = process.env.PORT || 8000;

app.set('views', path.join(__dirname, 'views'));
app.set('view engine', 'pug');

app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

app.use('/', router);

app.use((req, res) => {
  res.status(404).send('ページが見つかりません');
});

initDB().then(() => {
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}).catch((err) => {
  console.error('DB初期化エラー:', err);
});
