const session = require('express-session');

const SESSION_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

class SQLiteSessionStore extends session.Store {
  constructor(db, cookieOptions) {
    super();
    this.cookieOptions = cookieOptions;
    this.read = db.prepare('SELECT user_id, expires_at FROM sessions WHERE id = ? AND expires_at > ?');
    this.write = db.prepare(`
      INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)
      ON CONFLICT (id) DO UPDATE SET user_id = excluded.user_id, expires_at = excluded.expires_at
    `);
    this.remove = db.prepare('DELETE FROM sessions WHERE id = ?');
    this.removeExpired = db.prepare('DELETE FROM sessions WHERE expires_at <= ?');
  }

  get(id, callback) {
    let data;
    try {
      const row = this.read.get(id, Date.now());
      if (row) {
        data = {
          userId: row.user_id,
          cookie: {
            ...this.cookieOptions,
            expires: new Date(row.expires_at),
            originalMaxAge: SESSION_MAX_AGE
          }
        };
      }
    } catch (error) {
      return callback(error);
    }
    callback(null, data);
  }

  set(id, data, callback) {
    try {
      this.removeExpired.run(Date.now());
      this.write.run(id, data.userId, new Date(data.cookie.expires).getTime());
    } catch (error) {
      return callback(error);
    }
    callback();
  }

  destroy(id, callback) {
    try {
      this.remove.run(id);
    } catch (error) {
      return callback(error);
    }
    callback();
  }
}

module.exports = { SQLiteSessionStore, SESSION_MAX_AGE };
