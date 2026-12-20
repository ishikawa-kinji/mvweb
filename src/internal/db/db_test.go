package db

import (
	"context"
	"errors"
	"path/filepath"
	"testing"
	"time"
)

func TestStoreUsersPermissionsAndLastAdmin(t *testing.T) {
	ctx := context.Background()
	dbPath := filepath.Join(t.TempDir(), "test.db")
	s, err := Open(ctx, dbPath)
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	defer s.Close()

	admin, err := s.CreateUser(ctx, CreateUserParams{
		Username:     "admin",
		DisplayName:  "Admin",
		Email:        "admin@local",
		PasswordHash: "hash1",
		Role:         RoleAdmin,
		IsActive:     true,
	})
	if err != nil {
		t.Fatalf("CreateUser admin: %v", err)
	}

	// Duplicate username should return ErrConflict.
	if _, err := s.CreateUser(ctx, CreateUserParams{
		Username:     "admin",
		PasswordHash: "hash2",
		Role:         RoleViewer,
		IsActive:     true,
	}); !errors.Is(err, ErrConflict) {
		t.Fatalf("expected ErrConflict, got %v", err)
	}

	// Cannot delete/demote/deactivate last active admin.
	if err := s.DeleteUser(ctx, admin.ID); !errors.Is(err, ErrLastAdmin) {
		t.Fatalf("expected ErrLastAdmin on delete, got %v", err)
	}
	if _, err := s.UpdateUser(ctx, admin.ID, UpdateUserParams{
		DisplayName: "Admin",
		Role:        RoleEditor,
		IsActive:    true,
	}); !errors.Is(err, ErrLastAdmin) {
		t.Fatalf("expected ErrLastAdmin on demote, got %v", err)
	}
	if _, err := s.UpdateUser(ctx, admin.ID, UpdateUserParams{
		DisplayName: "Admin",
		Role:        RoleAdmin,
		IsActive:    false,
	}); !errors.Is(err, ErrLastAdmin) {
		t.Fatalf("expected ErrLastAdmin on deactivate, got %v", err)
	}

	// Create editor and assign project permissions.
	editor, err := s.CreateUser(ctx, CreateUserParams{
		Username:     "editor",
		DisplayName:  "Editor",
		PasswordHash: "hash3",
		Role:         RoleEditor,
		IsActive:     true,
	})
	if err != nil {
		t.Fatalf("CreateUser editor: %v", err)
	}
	if err := s.SetUserPermissions(ctx, editor.ID, []ProjectPermission{
		{ProjectID: "Project1", RoleOverride: RoleViewer},
		{ProjectID: "Project2"},
	}); err != nil {
		t.Fatalf("SetUserPermissions: %v", err)
	}
	perms, err := s.GetUserPermissions(ctx, editor.ID)
	if err != nil || len(perms) != 2 {
		t.Fatalf("expected 2 permissions, got %v (%v)", perms, err)
	}

	// Session expiry check.
	if err := s.CreateSession(ctx, "tok-valid", editor.ID, time.Now().Add(time.Hour)); err != nil {
		t.Fatalf("CreateSession valid: %v", err)
	}
	if err := s.CreateSession(ctx, "tok-expired", editor.ID, time.Now().Add(-time.Hour)); err != nil {
		t.Fatalf("CreateSession expired: %v", err)
	}
	if _, _, err := s.GetSessionWithUserByTokenHash(ctx, "tok-expired"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("expected expired session ErrNotFound, got %v", err)
	}
	_, u, err := s.GetSessionWithUserByTokenHash(ctx, "tok-valid")
	if err != nil || u.Username != "editor" {
		t.Fatalf("expected valid session for editor, got %v (%v)", u, err)
	}

	// Settings upsert.
	if err := s.SetSetting(ctx, "session_secret", "abc123"); err != nil {
		t.Fatalf("SetSetting: %v", err)
	}
	val, err := s.GetSetting(ctx, "session_secret")
	if err != nil || val != "abc123" {
		t.Fatalf("expected abc123, got %q (%v)", val, err)
	}
}
