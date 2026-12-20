package db

import (
	"context"
	"database/sql"
	"errors"
	"time"
)

// Session represents a row in the sessions table.
type Session struct {
	ID         int64
	TokenHash  string
	UserID     int64
	ExpiresAt  time.Time
	CreatedAt  time.Time
	LastSeenAt time.Time
}

// CreateSession inserts a new session row for tokenHash and userID.
func (s *Store) CreateSession(ctx context.Context, tokenHash string, userID int64, expiresAt time.Time) error {
	now := nowUTC()
	_, err := s.sql.ExecContext(ctx, `
		INSERT INTO sessions (token_hash, user_id, expires_at, created_at, last_seen_at)
		VALUES (?, ?, ?, ?, ?)
	`, tokenHash, userID, expiresAt.UTC().Format(time.RFC3339Nano), now, now)
	return err
}

// GetSessionWithUserByTokenHash returns the session and active user for tokenHash.
// Returns ErrNotFound if missing, expired, or user is inactive.
func (s *Store) GetSessionWithUserByTokenHash(ctx context.Context, tokenHash string) (*Session, *User, error) {
	var sess Session
	var expiresStr, createdStr, lastSeenStr string
	var u User
	var activeInt int

	err := s.sql.QueryRowContext(ctx, `
		SELECT s.id, s.token_hash, s.user_id, s.expires_at, s.created_at, s.last_seen_at,
		       u.id, u.username, u.display_name, u.email, u.password_hash, u.role, u.is_active, u.created_at, u.updated_at,
		       (SELECT COUNT(1) FROM project_permissions pp WHERE pp.user_id = u.id)
		FROM sessions s
		INNER JOIN users u ON u.id = s.user_id
		WHERE s.token_hash = ?
	`, tokenHash).Scan(
		&sess.ID, &sess.TokenHash, &sess.UserID, &expiresStr, &createdStr, &lastSeenStr,
		&u.ID, &u.Username, &u.DisplayName, &u.Email, &u.PasswordHash, &u.Role, &activeInt, &u.CreatedAt, &u.UpdatedAt, &u.ProjectCount,
	)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, nil, ErrNotFound
		}
		return nil, nil, err
	}

	expiresAt, err := time.Parse(time.RFC3339Nano, expiresStr)
	if err != nil {
		return nil, nil, err
	}
	createdAt, _ := time.Parse(time.RFC3339Nano, createdStr)
	lastSeenAt, _ := time.Parse(time.RFC3339Nano, lastSeenStr)
	sess.ExpiresAt = expiresAt
	sess.CreatedAt = createdAt
	sess.LastSeenAt = lastSeenAt
	u.IsActive = activeInt == 1

	if !u.IsActive || time.Now().UTC().After(expiresAt) {
		_ = s.DeleteSessionByTokenHash(ctx, tokenHash)
		return nil, nil, ErrNotFound
	}

	return &sess, &u, nil
}

// TouchSession updates last_seen_at for a session.
func (s *Store) TouchSession(ctx context.Context, tokenHash string) error {
	_, err := s.sql.ExecContext(ctx, `UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?`, nowUTC(), tokenHash)
	return err
}

// DeleteSessionByTokenHash removes a session by token hash.
func (s *Store) DeleteSessionByTokenHash(ctx context.Context, tokenHash string) error {
	_, err := s.sql.ExecContext(ctx, `DELETE FROM sessions WHERE token_hash = ?`, tokenHash)
	return err
}

// DeleteSessionsByUserID removes all sessions belonging to a user.
func (s *Store) DeleteSessionsByUserID(ctx context.Context, userID int64) error {
	_, err := s.sql.ExecContext(ctx, `DELETE FROM sessions WHERE user_id = ?`, userID)
	return err
}

// DeleteExpiredSessions cleans up expired sessions and returns the count removed.
func (s *Store) DeleteExpiredSessions(ctx context.Context) (int64, error) {
	res, err := s.sql.ExecContext(ctx, `DELETE FROM sessions WHERE expires_at <= ?`, nowUTC())
	if err != nil {
		return 0, err
	}
	return res.RowsAffected()
}
