'use strict';
const { Sequelize, DataTypes } = require('sequelize');
const bcrypt = require('bcryptjs');

const sequelize = process.env.DATABASE_URL
  ? new Sequelize(process.env.DATABASE_URL, {
      dialect: 'postgres',
      protocol: 'postgres',
      dialectOptions: {
        ssl: {
          require: true,
          rejectUnauthorized: false
        }
      },
      logging: false
    })
  : new Sequelize({
      dialect: 'sqlite',
      storage: './database.sqlite',
      logging: false
    });

const User = sequelize.define('User', {
  username: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true
  },
  passwordHash: {
    type: DataTypes.STRING,
    allowNull: false
  },
  isAdmin: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  }
});

const ProgressLog = sequelize.define('ProgressLog', {
  title: {
    type: DataTypes.STRING,
    allowNull: false
  },
  category: {
    type: DataTypes.STRING,
    allowNull: false,
    defaultValue: '練習'
  },
  minutes: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 30
  },
  rating: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 3
  },
  memo: {
    type: DataTypes.TEXT,
    allowNull: false,
    defaultValue: ''
  },
  postedBy: {
    type: DataTypes.STRING,
    allowNull: false
  }
});

async function initDB() {
  await sequelize.sync();
  const adminExists = await User.findOne({ where: { username: 'admin' } });
  if (!adminExists) {
    const hash = await bcrypt.hash('admin1234', 10);
    await User.create({
      username: 'admin',
      passwordHash: hash,
      isAdmin: true
    });
  }
}

module.exports = { sequelize, User, ProgressLog, initDB };