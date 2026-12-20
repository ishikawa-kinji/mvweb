package db

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"
)

// ProjectPermission grants a user access to a project, with an optional role override.
type ProjectPermission struct {
	ProjectID    string `json:"projectId"`
	RoleOverride string `json:"roleOverride,omitempty"`
}

// GetUserPermissions returns all project permissions assigned to userID.
func (s *Store) GetUserPermissions(ctx context.Context, userID int64) ([]ProjectPermission, error) {
	rows, err := s.sql.QueryContext(ctx, `
		SELECT project_id, role_override
		FROM project_permissions
		WHERE user_id = ?
		ORDER BY project_id ASC
	`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	perms := []ProjectPermission{}
	for rows.Next() {
		var projectID string
		var override sql.NullString
		if err := rows.Scan(&projectID, &override); err != nil {
			return nil, err
		}
		p := ProjectPermission{ProjectID: projectID}
		if override.Valid {
			p.RoleOverride = override.String
		}
		perms = append(perms, p)
	}
	return perms, rows.Err()
}

// SetUserPermissions replaces all project permissions for userID in a single transaction.
func (s *Store) SetUserPermissions(ctx context.Context, userID int64, perms []ProjectPermission) error {
	// Validate user exists first.
	if _, err := s.GetUserByID(ctx, userID); err != nil {
		return err
	}

	tx, err := s.sql.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()

	if _, err := tx.ExecContext(ctx, `DELETE FROM project_permissions WHERE user_id = ?`, userID); err != nil {
		return err
	}

	now := nowUTC()
	seen := make(map[string]bool, len(perms))
	for _, p := range perms {
		pid := strings.TrimSpace(p.ProjectID)
		if pid == "" || seen[pid] {
			continue
		}
		seen[pid] = true

		var override any
		ov := strings.TrimSpace(p.RoleOverride)
		if ov != "" {
			if ov != RoleEditor && ov != RoleViewer {
				return fmt.Errorf("invalid roleOverride %q", ov)
			}
			override = ov
		}

		if _, err := tx.ExecContext(ctx, `
			INSERT INTO project_permissions (user_id, project_id, role_override, created_at)
			VALUES (?, ?, ?, ?)
		`, userID, pid, override, now); err != nil {
			return err
		}
	}

	return tx.Commit()
}

// GetUserProjectPermission fetches the permission row for (userID, projectID).
func (s *Store) GetUserProjectPermission(ctx context.Context, userID int64, projectID string) (*ProjectPermission, error) {
	var pid string
	var override sql.NullString
	err := s.sql.QueryRowContext(ctx, `
		SELECT project_id, role_override
		FROM project_permissions
		WHERE user_id = ? AND project_id = ?
	`, userID, projectID).Scan(&pid, &override)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	p := &ProjectPermission{ProjectID: pid}
	if override.Valid {
		p.RoleOverride = override.String
	}
	return p, nil
}

// ListProjectIDsForUser returns a map of project IDs to their role override for userID.
func (s *Store) ListProjectIDsForUser(ctx context.Context, userID int64) (map[string]string, error) {
	perms, err := s.GetUserPermissions(ctx, userID)
	if err != nil {
		return nil, err
	}
	out := make(map[string]string, len(perms))
	for _, p := range perms {
		out[p.ProjectID] = p.RoleOverride
	}
	return out, nil
}
