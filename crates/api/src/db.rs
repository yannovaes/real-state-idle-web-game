use std::path::Path;
use std::sync::{Arc, Mutex};

use engine::GameMode;
use rusqlite::{Connection, ErrorCode, OptionalExtension, params};
use serde::Serialize;

const SCHEMA_SQL: &str = r#"
CREATE TABLE IF NOT EXISTS users (
    id            TEXT PRIMARY KEY,
    username      TEXT NOT NULL UNIQUE COLLATE NOCASE,
    email         TEXT UNIQUE COLLATE NOCASE,
    password_hash TEXT,
    is_guest      INTEGER NOT NULL DEFAULT 0 CHECK (is_guest IN (0, 1)),
    created_at    INTEGER NOT NULL
) STRICT;

CREATE TABLE IF NOT EXISTS scores (
    id               TEXT PRIMARY KEY,
    match_id         TEXT NOT NULL UNIQUE,
    user_id          TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    mode             TEXT NOT NULL CHECK (mode IN ('standard', 'daily', 'rush_5m')),
    challenge_date   TEXT,
    seed_hex         TEXT NOT NULL,
    final_net_worth  INTEGER NOT NULL,
    final_cycle      INTEGER NOT NULL CHECK (final_cycle BETWEEN 1 AND 1000),
    outcome          TEXT NOT NULL CHECK (outcome IN ('won', 'lost', 'bankrupt')),
    actions_count    INTEGER NOT NULL,
    created_at       INTEGER NOT NULL
) STRICT;

CREATE INDEX IF NOT EXISTS idx_scores_standard
    ON scores (final_net_worth DESC, created_at ASC)
    WHERE mode = 'standard';

CREATE INDEX IF NOT EXISTS idx_scores_daily
    ON scores (challenge_date, final_net_worth DESC, created_at ASC)
    WHERE mode = 'daily';

CREATE INDEX IF NOT EXISTS idx_scores_rush_5m
    ON scores (final_cycle ASC, final_net_worth DESC, created_at ASC)
    WHERE mode = 'rush_5m' AND outcome = 'won';

CREATE TABLE IF NOT EXISTS player_seeds (
    user_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    seed_hex       TEXT NOT NULL,
    match_id       TEXT NOT NULL UNIQUE,
    mode           TEXT NOT NULL CHECK (mode IN ('standard', 'daily', 'rush_5m')),
    challenge_date TEXT,
    created_at     INTEGER NOT NULL,
    PRIMARY KEY (user_id, seed_hex)
) STRICT;
"#;

#[derive(Debug)]
pub enum DbError {
    UniqueViolation(String),
    Other(String),
}

#[derive(Debug, Clone)]
pub struct UserRecord {
    pub id: String,
    pub username: String,
    pub email: Option<String>,
    pub password_hash: Option<String>,
    pub is_guest: bool,
    pub created_at: i64,
}

#[derive(Debug, Clone)]
pub struct SeedClaim {
    pub user_id: String,
    pub seed_hex: String,
    pub match_id: String,
    pub mode: GameMode,
    pub challenge_date: Option<String>,
    pub created_at: i64,
}

#[derive(Debug, Clone)]
pub struct NewScore {
    pub id: String,
    pub match_id: String,
    pub user_id: String,
    pub mode: GameMode,
    pub challenge_date: Option<String>,
    pub seed_hex: String,
    pub final_net_worth: i64,
    pub final_cycle: i64,
    pub outcome: &'static str,
    pub actions_count: i64,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct LeaderboardEntry {
    pub rank: usize,
    pub score_id: String,
    pub username: String,
    pub is_guest: bool,
    pub final_net_worth_cents: i64,
    pub final_cycle: i64,
    pub outcome: String,
    pub actions_count: i64,
    pub created_at: i64,
}

#[derive(Clone)]
pub struct DbHandle {
    conn: Arc<Mutex<Connection>>,
}

impl DbHandle {
    pub fn open(path: &str) -> Result<Self, rusqlite::Error> {
        if let Some(parent) = Path::new(path).parent() {
            if !parent.as_os_str().is_empty() {
                let _ = std::fs::create_dir_all(parent);
            }
        }
        let conn = Connection::open(path)?;
        Self::init_connection(conn)
    }

    #[cfg(test)]
    pub fn open_in_memory() -> Result<Self, rusqlite::Error> {
        let conn = Connection::open_in_memory()?;
        Self::init_connection(conn)
    }

    fn init_connection(conn: Connection) -> Result<Self, rusqlite::Error> {
        conn.execute_batch(
            "
            PRAGMA journal_mode = WAL;
            PRAGMA busy_timeout = 5000;
            PRAGMA synchronous = NORMAL;
            PRAGMA foreign_keys = ON;
            ",
        )?;
        conn.execute_batch(SCHEMA_SQL)?;
        // Migração automática caso o banco SQLite já exista com o CHECK antigo (standard/daily, 1..40).
        let existing_sql: Option<String> = conn
            .query_row(
                "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'scores'",
                [],
                |r| r.get(0),
            )
            .ok();
        if let Some(table_sql) = existing_sql {
            if !table_sql.contains("rush_5m") {
                conn.execute_batch(
                    "PRAGMA foreign_keys = OFF;
                     BEGIN;
                     ALTER TABLE scores RENAME TO scores_legacy;
                     CREATE TABLE scores (
                         id               TEXT PRIMARY KEY,
                         match_id         TEXT NOT NULL UNIQUE,
                         user_id          TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                         mode             TEXT NOT NULL CHECK (mode IN ('standard', 'daily', 'rush_5m')),
                         challenge_date   TEXT,
                         seed_hex         TEXT NOT NULL,
                         final_net_worth  INTEGER NOT NULL,
                         final_cycle      INTEGER NOT NULL CHECK (final_cycle BETWEEN 1 AND 1000),
                         outcome          TEXT NOT NULL CHECK (outcome IN ('won', 'lost', 'bankrupt')),
                         actions_count    INTEGER NOT NULL,
                         created_at       INTEGER NOT NULL
                     ) STRICT;
                     INSERT INTO scores SELECT * FROM scores_legacy;
                     DROP TABLE scores_legacy;
                     COMMIT;
                     PRAGMA foreign_keys = ON;",
                )?;
                conn.execute_batch(SCHEMA_SQL)?;
            }
        }
        // Garante índice único (user_id, seed_hex) em scores, limpando duplicatas legadas de dev se existirem
        let has_user_seed_idx: bool = conn
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type = 'index' AND name = 'idx_scores_user_seed')",
                [],
                |r| r.get::<_, i64>(0),
            )
            .map(|v| v != 0)
            .unwrap_or(false);

        if !has_user_seed_idx {
            conn.execute_batch(
                "BEGIN;
                 DELETE FROM scores
                 WHERE id NOT IN (
                     SELECT id FROM (
                         SELECT id,
                                ROW_NUMBER() OVER (
                                    PARTITION BY user_id, seed_hex
                                    ORDER BY final_net_worth DESC, created_at ASC, id ASC
                                ) AS rn
                         FROM scores
                     )
                     WHERE rn = 1
                 );
                 CREATE UNIQUE INDEX IF NOT EXISTS idx_scores_user_seed
                     ON scores (user_id, seed_hex);
                 INSERT OR IGNORE INTO player_seeds (
                     user_id, seed_hex, match_id, mode, challenge_date, created_at
                 )
                 SELECT user_id, seed_hex, match_id, mode, challenge_date, created_at
                 FROM scores;
                 COMMIT;",
            )?;
        }

        Ok(Self {
            conn: Arc::new(Mutex::new(conn)),
        })
    }

    pub async fn create_user(&self, user: UserRecord) -> Result<(), DbError> {
        let conn = self.conn.clone();
        tokio::task::spawn_blocking(move || {
            let guard = conn.lock().map_err(|_| DbError::Other("mutex_poisoned".into()))?;
            guard
                .execute(
                    "INSERT INTO users (id, username, email, password_hash, is_guest, created_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                    params![
                        user.id,
                        user.username,
                        user.email,
                        user.password_hash,
                        if user.is_guest { 1i64 } else { 0i64 },
                        user.created_at,
                    ],
                )
                .map_err(map_sqlite_err)?;
            Ok(())
        })
        .await
        .map_err(|e| DbError::Other(e.to_string()))?
    }

    pub async fn find_user_by_login(&self, identifier: String) -> Result<Option<UserRecord>, DbError> {
        let conn = self.conn.clone();
        tokio::task::spawn_blocking(move || {
            let guard = conn.lock().map_err(|_| DbError::Other("mutex_poisoned".into()))?;
            let mut stmt = guard
                .prepare(
                    "SELECT id, username, email, password_hash, is_guest, created_at
                     FROM users
                     WHERE is_guest = 0 AND (username = ?1 OR email = ?1)
                     LIMIT 1",
                )
                .map_err(map_sqlite_err)?;
            let row = stmt
                .query_row(params![identifier], row_to_user)
                .optional()
                .map_err(map_sqlite_err)?;
            Ok(row)
        })
        .await
        .map_err(|e| DbError::Other(e.to_string()))?
    }

    pub async fn find_user_by_id(&self, user_id: String) -> Result<Option<UserRecord>, DbError> {
        let conn = self.conn.clone();
        tokio::task::spawn_blocking(move || {
            let guard = conn.lock().map_err(|_| DbError::Other("mutex_poisoned".into()))?;
            let mut stmt = guard
                .prepare(
                    "SELECT id, username, email, password_hash, is_guest, created_at
                     FROM users
                     WHERE id = ?1
                     LIMIT 1",
                )
                .map_err(map_sqlite_err)?;
            let row = stmt
                .query_row(params![user_id], row_to_user)
                .optional()
                .map_err(map_sqlite_err)?;
            Ok(row)
        })
        .await
        .map_err(|e| DbError::Other(e.to_string()))?
    }

    pub async fn claim_seed(&self, claim: SeedClaim) -> Result<(), DbError> {
        let conn = self.conn.clone();
        tokio::task::spawn_blocking(move || {
            let guard = conn.lock().map_err(|_| DbError::Other("mutex_poisoned".into()))?;
            let mode_str = match claim.mode {
                GameMode::Standard => "standard",
                GameMode::Daily => "daily",
                GameMode::Rush5m => "rush_5m",
            };
            guard
                .execute(
                    "INSERT INTO player_seeds (
                        user_id, seed_hex, match_id, mode, challenge_date, created_at
                     ) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                    params![
                        claim.user_id,
                        claim.seed_hex,
                        claim.match_id,
                        mode_str,
                        claim.challenge_date,
                        claim.created_at,
                    ],
                )
                .map_err(map_sqlite_err)?;
            Ok(())
        })
        .await
        .map_err(|e| DbError::Other(e.to_string()))?
    }

    pub async fn insert_score(&self, score: NewScore) -> Result<(), DbError> {
        let conn = self.conn.clone();
        tokio::task::spawn_blocking(move || {
            let guard = conn.lock().map_err(|_| DbError::Other("mutex_poisoned".into()))?;
            let mode_str = match score.mode {
                GameMode::Standard => "standard",
                GameMode::Daily => "daily",
                GameMode::Rush5m => "rush_5m",
            };
            guard
                .execute(
                    "INSERT INTO scores (
                        id, match_id, user_id, mode, challenge_date, seed_hex,
                        final_net_worth, final_cycle, outcome, actions_count, created_at
                     ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
                    params![
                        score.id,
                        score.match_id,
                        score.user_id,
                        mode_str,
                        score.challenge_date,
                        score.seed_hex,
                        score.final_net_worth,
                        score.final_cycle,
                        score.outcome,
                        score.actions_count,
                        score.created_at,
                    ],
                )
                .map_err(map_sqlite_err)?;
            Ok(())
        })
        .await
        .map_err(|e| DbError::Other(e.to_string()))?
    }

    pub async fn get_leaderboard(
        &self,
        mode: GameMode,
        challenge_date: Option<String>,
        limit: i64,
    ) -> Result<Vec<LeaderboardEntry>, DbError> {
        let conn = self.conn.clone();
        tokio::task::spawn_blocking(move || {
            let guard = conn.lock().map_err(|_| DbError::Other("mutex_poisoned".into()))?;
            let mut rows_out = Vec::new();

            match mode {
                GameMode::Standard => {
                    let mut stmt = guard
                        .prepare(
                            "SELECT id, username, is_guest, final_net_worth,
                                    final_cycle, outcome, actions_count, created_at
                             FROM (
                                 SELECT s.id, u.username, u.is_guest, s.final_net_worth,
                                        s.final_cycle, s.outcome, s.actions_count, s.created_at,
                                        ROW_NUMBER() OVER (
                                            PARTITION BY s.user_id
                                            ORDER BY s.final_net_worth DESC, s.created_at ASC
                                        ) AS rn
                                 FROM scores s
                                 JOIN users u ON u.id = s.user_id
                                 WHERE s.mode = 'standard'
                             )
                             WHERE rn = 1
                             ORDER BY final_net_worth DESC, created_at ASC
                             LIMIT ?1",
                        )
                        .map_err(map_sqlite_err)?;

                    let mapped = stmt
                        .query_map(params![limit], |row| {
                            Ok((
                                row.get::<_, String>(0)?,
                                row.get::<_, String>(1)?,
                                row.get::<_, i64>(2)? != 0,
                                row.get::<_, i64>(3)?,
                                row.get::<_, i64>(4)?,
                                row.get::<_, String>(5)?,
                                row.get::<_, i64>(6)?,
                                row.get::<_, i64>(7)?,
                            ))
                        })
                        .map_err(map_sqlite_err)?;

                    for (idx, item) in mapped.enumerate() {
                        let (id, username, is_guest, nw, cycle, outcome, actions, created_at) =
                            item.map_err(map_sqlite_err)?;
                        rows_out.push(LeaderboardEntry {
                            rank: idx + 1,
                            score_id: id,
                            username,
                            is_guest,
                            final_net_worth_cents: nw,
                            final_cycle: cycle,
                            outcome,
                            actions_count: actions,
                            created_at,
                        });
                    }
                }
                GameMode::Daily => {
                    let date = challenge_date.unwrap_or_default();
                    let mut stmt = guard
                        .prepare(
                            "SELECT id, username, is_guest, final_net_worth,
                                    final_cycle, outcome, actions_count, created_at
                             FROM (
                                 SELECT s.id, u.username, u.is_guest, s.final_net_worth,
                                        s.final_cycle, s.outcome, s.actions_count, s.created_at,
                                        ROW_NUMBER() OVER (
                                            PARTITION BY s.user_id
                                            ORDER BY s.final_net_worth DESC, s.created_at ASC
                                        ) AS rn
                                 FROM scores s
                                 JOIN users u ON u.id = s.user_id
                                 WHERE s.mode = 'daily' AND s.challenge_date = ?1
                             )
                             WHERE rn = 1
                             ORDER BY final_net_worth DESC, created_at ASC
                             LIMIT ?2",
                        )
                        .map_err(map_sqlite_err)?;

                    let mapped = stmt
                        .query_map(params![date, limit], |row| {
                            Ok((
                                row.get::<_, String>(0)?,
                                row.get::<_, String>(1)?,
                                row.get::<_, i64>(2)? != 0,
                                row.get::<_, i64>(3)?,
                                row.get::<_, i64>(4)?,
                                row.get::<_, String>(5)?,
                                row.get::<_, i64>(6)?,
                                row.get::<_, i64>(7)?,
                            ))
                        })
                        .map_err(map_sqlite_err)?;

                    for (idx, item) in mapped.enumerate() {
                        let (id, username, is_guest, nw, cycle, outcome, actions, created_at) =
                            item.map_err(map_sqlite_err)?;
                        rows_out.push(LeaderboardEntry {
                            rank: idx + 1,
                            score_id: id,
                            username,
                            is_guest,
                            final_net_worth_cents: nw,
                            final_cycle: cycle,
                            outcome,
                            actions_count: actions,
                            created_at,
                        });
                    }
                }
                GameMode::Rush5m => {
                    let mut stmt = guard
                        .prepare(
                            "SELECT id, username, is_guest, final_net_worth,
                                    final_cycle, outcome, actions_count, created_at
                             FROM (
                                 SELECT s.id, u.username, u.is_guest, s.final_net_worth,
                                        s.final_cycle, s.outcome, s.actions_count, s.created_at,
                                        ROW_NUMBER() OVER (
                                            PARTITION BY s.user_id
                                            ORDER BY s.final_cycle ASC, s.final_net_worth DESC, s.created_at ASC
                                        ) AS rn
                                 FROM scores s
                                 JOIN users u ON u.id = s.user_id
                                 WHERE s.mode = 'rush_5m' AND s.outcome = 'won'
                             )
                             WHERE rn = 1
                             ORDER BY final_cycle ASC, final_net_worth DESC, created_at ASC
                             LIMIT ?1",
                        )
                        .map_err(map_sqlite_err)?;

                    let mapped = stmt
                        .query_map(params![limit], |row| {
                            Ok((
                                row.get::<_, String>(0)?,
                                row.get::<_, String>(1)?,
                                row.get::<_, i64>(2)? != 0,
                                row.get::<_, i64>(3)?,
                                row.get::<_, i64>(4)?,
                                row.get::<_, String>(5)?,
                                row.get::<_, i64>(6)?,
                                row.get::<_, i64>(7)?,
                            ))
                        })
                        .map_err(map_sqlite_err)?;

                    for (idx, item) in mapped.enumerate() {
                        let (id, username, is_guest, nw, cycle, outcome, actions, created_at) =
                            item.map_err(map_sqlite_err)?;
                        rows_out.push(LeaderboardEntry {
                            rank: idx + 1,
                            score_id: id,
                            username,
                            is_guest,
                            final_net_worth_cents: nw,
                            final_cycle: cycle,
                            outcome,
                            actions_count: actions,
                            created_at,
                        });
                    }
                }
            }

            Ok(rows_out)
        })
        .await
        .map_err(|e| DbError::Other(e.to_string()))?
    }
}

fn row_to_user(row: &rusqlite::Row<'_>) -> rusqlite::Result<UserRecord> {
    Ok(UserRecord {
        id: row.get(0)?,
        username: row.get(1)?,
        email: row.get(2)?,
        password_hash: row.get(3)?,
        is_guest: row.get::<_, i64>(4)? != 0,
        created_at: row.get(5)?,
    })
}

fn map_sqlite_err(err: rusqlite::Error) -> DbError {
    if let rusqlite::Error::SqliteFailure(sqlite_err, ref msg) = err {
        if sqlite_err.code == ErrorCode::ConstraintViolation
            && matches!(sqlite_err.extended_code.get(), 1555 | 2067)
        {
            return DbError::UniqueViolation(msg.clone().unwrap_or_default());
        }
    }
    DbError::Other(err.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn schema_strict_e_unique_match_id_funcionam() {
        let db = DbHandle::open_in_memory().expect("db em memória");
        db.create_user(UserRecord {
            id: "u1".into(),
            username: "YanDev".into(),
            email: Some("yan@yansdev.com.br".into()),
            password_hash: Some("hash".into()),
            is_guest: false,
            created_at: 1_700_000_000,
        })
        .await
        .unwrap();

        // Username case-insensitive duplicado deve falhar
        let dup = db
            .create_user(UserRecord {
                id: "u2".into(),
                username: "yandev".into(),
                email: None,
                password_hash: None,
                is_guest: true,
                created_at: 1_700_000_001,
            })
            .await;
        assert!(matches!(dup, Err(DbError::UniqueViolation(_))));

        let score = NewScore {
            id: "s1".into(),
            match_id: "m1".into(),
            user_id: "u1".into(),
            mode: GameMode::Standard,
            challenge_date: None,
            seed_hex: "000000000000002a".into(),
            final_net_worth: 65_000_000,
            final_cycle: 40,
            outcome: "won",
            actions_count: 55,
            created_at: 1_700_000_010,
        };
        db.insert_score(score.clone()).await.unwrap();

        // Segundo envio do mesmo match_id deve dar UniqueViolation
        let mut dup_score = score;
        dup_score.id = "s2".into();
        assert!(matches!(
            db.insert_score(dup_score).await,
            Err(DbError::UniqueViolation(_))
        ));

        let board = db.get_leaderboard(GameMode::Standard, None, 10).await.unwrap();
        assert_eq!(board.len(), 1);
        assert_eq!(board[0].username, "YanDev");
        assert_eq!(board[0].rank, 1);

        // Segunda partida melhor do mesmo usuário substitui a anterior no ranking (sem duplicar)
        db.insert_score(NewScore {
            id: "s3".into(),
            match_id: "m2".into(),
            user_id: "u1".into(),
            mode: GameMode::Standard,
            challenge_date: None,
            seed_hex: "000000000000002b".into(),
            final_net_worth: 95_000_000,
            final_cycle: 40,
            outcome: "won",
            actions_count: 60,
            created_at: 1_700_000_020,
        })
        .await
        .unwrap();
        let board2 = db.get_leaderboard(GameMode::Standard, None, 10).await.unwrap();
        assert_eq!(board2.len(), 1);
        assert_eq!(board2[0].final_net_worth_cents, 95_000_000);
    }
}

#[cfg(test)]
mod seed_lock_tests {
    use super::*;

    #[tokio::test]
    async fn mesma_seed_bloqueada_por_jogador() {
        let db = DbHandle::open_in_memory().expect("db em memória");
        for (id, name) in [("u1", "PlayerA"), ("u2", "PlayerB")] {
            db.create_user(UserRecord {
                id: id.into(),
                username: name.into(),
                email: None,
                password_hash: None,
                is_guest: false,
                created_at: 1_700_000_000,
            })
            .await
            .unwrap();
        }

        // PlayerA reserva a seed do dia
        db.claim_seed(SeedClaim {
            user_id: "u1".into(),
            seed_hex: "000000000000cafe".into(),
            match_id: "m1".into(),
            mode: GameMode::Daily,
            challenge_date: Some("2026-12-25".into()),
            created_at: 1_700_000_001,
        })
        .await
        .unwrap();

        // PlayerA tenta reservar a mesma seed novamente -> bloqueado
        let dup_claim = db
            .claim_seed(SeedClaim {
                user_id: "u1".into(),
                seed_hex: "000000000000cafe".into(),
                match_id: "m2".into(),
                mode: GameMode::Daily,
                challenge_date: Some("2026-12-25".into()),
                created_at: 1_700_000_002,
            })
            .await;
        assert!(matches!(dup_claim, Err(DbError::UniqueViolation(_))));

        // PlayerB pode jogar a mesma seed do dia normalmente
        db.claim_seed(SeedClaim {
            user_id: "u2".into(),
            seed_hex: "000000000000cafe".into(),
            match_id: "m3".into(),
            mode: GameMode::Daily,
            challenge_date: Some("2026-12-25".into()),
            created_at: 1_700_000_003,
        })
        .await
        .unwrap();

        // Também trava no envio de scores para mesma (user_id, seed_hex) com match_id diferente
        db.insert_score(NewScore {
            id: "s1".into(),
            match_id: "m1".into(),
            user_id: "u1".into(),
            mode: GameMode::Daily,
            challenge_date: Some("2026-12-25".into()),
            seed_hex: "000000000000cafe".into(),
            final_net_worth: 80_000_000,
            final_cycle: 40,
            outcome: "won",
            actions_count: 50,
            created_at: 1_700_000_010,
        })
        .await
        .unwrap();

        let dup_score = db
            .insert_score(NewScore {
                id: "s2".into(),
                match_id: "m999".into(),
                user_id: "u1".into(),
                mode: GameMode::Daily,
                challenge_date: Some("2026-12-25".into()),
                seed_hex: "000000000000cafe".into(),
                final_net_worth: 99_000_000,
                final_cycle: 40,
                outcome: "won",
                actions_count: 50,
                created_at: 1_700_000_020,
            })
            .await;
        assert!(matches!(dup_score, Err(DbError::UniqueViolation(_))));
    }
}
