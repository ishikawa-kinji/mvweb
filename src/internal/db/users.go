package db

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"
)

// Role represents a global user role.
const (
	RoleAdmin  = "admin"
	RoleEditor = "editor"
	RoleViewer = "viewer"
)

// IsValidRole returns true if role is one of admin, editor, viewer.
func IsValidRole(role string) bool {
	return role == RoleAdmin || role == RoleEditor || role == RoleViewer
}

// User represents a row in the users table.
type User struct {
	ID           int64  `json:"id"`
	Username     string `json:"username"`
	DisplayName  string `json:"displayName"`
	Email        string `json:"email"`
	PasswordHash string `json:"-"`
	Role         string `json:"role"`
	IsActive     bool   `json:"isActive"`
	CreatedAt    string `json:"createdAt"`
	UpdatedAt    string `json:"updatedAt"`
	ProjectCount int    `json:"projectCount"`
}

// CreateUserParams holds fields for creating a new user.
type CreateUserParams struct {
	Username     string
	DisplayName  string
	Email        string
	PasswordHash string
	Role         string
	IsActive     bool
}

// UpdateUserParams holds mutable fields for updating a user.
type UpdateUserParams struct {
	DisplayName string
	Email       string
	Role        string
	IsActive    bool
}

// CreateUser inserts a new user row.
func (s *Store) CreateUser(ctx context.Context, p CreateUserParams) (*User, error) {
	if !IsValidRole(p.Role) {
		return nil, fmt.Errorf("invalid role %q", p.Role)
	}
	username := strings.TrimSpace(p.Username)
	if username == "" {
		return nil, errors.New("username must not be empty")
	}
	displayName := strings.TrimSpace(p.DisplayName)
	if displayName == "" {
		displayName = username
	}
	email := strings.TrimSpace(p.Email)
	now := nowUTC()
	activeInt := 0
	if p.IsActive {
		activeInt = 1
	}

	res, err := s.sql.ExecContext(ctx, `
		INSERT INTO users (username, display_name, email, password_hash, role, is_active, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)
	`, username, displayName, email, p.PasswordHash, p.Role, activeInt, now, now)
	if err != nil {
		if isUniqueConstraintErr(err) {
			return nil, ErrConflict
		}
		return nil, err
	}
	id, err := res.LastInsertId()
	if err != nil {
		return nil, err
	}
	return s.GetUserByID(ctx, id)
}

// GetUserByID retrieves a user by primary key.
func (s *Store) GetUserByID(ctx context.Context, id int64) (*User, error) {
	row := s.sql.QueryRowContext(ctx, `
		SELECT u.id, u.username, u.display_name, u.email, u.password_hash, u.role, u.is_active, u.created_at, u.updated_at,
		       (SELECT COUNT(1) FROM project_permissions pp WHERE pp.user_id = u.id)
		FROM users u
		WHERE u.id = ?
	`, id)
	return scanUser(row)
}

// GetUserByUsername retrieves a user by username (case-sensitive).
func (s *Store) GetUserByUsername(ctx context.Context, username string) (*User, error) {
	row := s.sql.QueryRowContext(ctx, `
		SELECT u.id, u.username, u.display_name, u.email, u.password_hash, u.role, u.is_active, u.created_at, u.updated_at,
		       (SELECT COUNT(1) FROM project_permissions pp WHERE pp.user_id = u.id)
		FROM users u
		WHERE u.username = ?
	`, strings.TrimSpace(username))
	return scanUser(row)
}

// ListUsers returns all users sorted by username.
func (s *Store) ListUsers(ctx context.Context) ([]User, error) {
	rows, err := s.sql.QueryContext(ctx, `
		SELECT u.id, u.username, u.display_name, u.email, u.password_hash, u.role, u.is_active, u.created_at, u.updated_at,
		       (SELECT COUNT(1) FROM project_permissions pp WHERE pp.user_id = u.id)
		FROM users u
		ORDER BY LOWER(u.username) ASC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	users := []User{}
	for rows.Next() {
		u, err := scanUser(rows)
		if err != nil {
			return nil, err
		}
		users = append(users, *u)
	}
	return users, rows.Err()
}

// UpdateUser updates a user's display name, email, role, and active status.
// Protects against demoting or deactivating the last active admin.
func (s *Store) UpdateUser(ctx context.Context, id int64, p UpdateUserParams) (*User, error) {
	if !IsValidRole(p.Role) {
		return nil, fmt.Errorf("invalid role %q", p.Role)
	}

	tx, err := s.sql.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }()

	var currentRole string
	var currentActive int
	err = tx.QueryRowContext(ctx, `SELECT role, is_active FROM users WHERE id = ?`, id).Scan(&currentRole, &currentActive)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}

	if currentRole == RoleAdmin && currentActive == 1 && (p.Role != RoleAdmin || !p.IsActive) {
		var count int
		if err := tx.QueryRowContext(ctx, `SELECT COUNT(1) FROM users WHERE role = 'admin' AND is_active = 1`).Scan(&count); err != nil {
			return nil, err
		}
		if count <= 1 {
			return nil, ErrLastAdmin
		}
	}

	activeInt := 0
	if p.IsActive {
		activeInt = 1
	}
	_, err = tx.ExecContext(ctx, `
		UPDATE users
		SET display_name = ?, email = ?, role = ?, is_active = ?, updated_at = ?
		WHERE id = ?
	`, strings.TrimSpace(p.DisplayName), strings.TrimSpace(p.Email), p.Role, activeInt, nowUTC(), id)
	if err != nil {
		return nil, err
	}

	// Revoke sessions if user was deactivated.
	if !p.IsActive {
		if _, err := tx.ExecContext(ctx, `DELETE FROM sessions WHERE user_id = ?`, id); err != nil {
			return nil, err
		}
	}

	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return s.GetUserByID(ctx, id)
}

// UpdateUserPassword replaces a user's password hash.
func (s *Store) UpdateUserPassword(ctx context.Context, id int64, passwordHash string) error {
	res, err := s.sql.ExecContext(ctx, `
		UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?
	`, passwordHash, nowUTC(), id)
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return ErrNotFound
	}
	return nil
}

// DeleteUser removes a user unless they are the last active admin.
func (s *Store) DeleteUser(ctx context.Context, id int64) error {
	tx, err := s.sql.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()

	var currentRole string
	var currentActive int
	err = tx.QueryRowContext(ctx, `SELECT role, is_active FROM users WHERE id = ?`, id).Scan(&currentRole, &currentActive)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return ErrNotFound
		}
		return err
	}

	if currentRole == RoleAdmin && currentActive == 1 {
		var count int
		if err := tx.QueryRowContext(ctx, `SELECT COUNT(1) FROM users WHERE role = 'admin' AND is_active = 1`).Scan(&count); err != nil {
			return err
		}
		if count <= 1 {
			return ErrLastAdmin
		}
	}

	if _, err := tx.ExecContext(ctx, `DELETE FROM users WHERE id = ?`, id); err != nil {
		return err
	}
	return tx.Commit()
}

// CountActiveAdmins returns the number of active users with role 'admin'.
func (s *Store) CountActiveAdmins(ctx context.Context) (int, error) {
	var count int
	err := s.sql.QueryRowContext(ctx, `SELECT COUNT(1) FROM users WHERE role = 'admin' AND is_active = 1`).Scan(&count)
	return count, err
}

type rowScanner interface {
	Scan(dest ...any) error
}

func scanUser(r rowScanner) (*User, error) {
	var u User
	var activeInt int
	if err := r.Scan(
		&u.ID,
		&u.Username,
		&u.DisplayName,
		&u.Email,
		&u.PasswordHash,
		&u.Role,
		&activeInt,
		&u.CreatedAt,
		&u.UpdatedAt,
		&u.ProjectCount,
	); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	u.IsActive = activeInt == 1
	return &u, nil
}
