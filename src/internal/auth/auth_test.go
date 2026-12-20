package auth

import (
	"strings"
	"testing"

	"mvweb/internal/db"
)

func TestHashAndVerifyPassword(t *testing.T) {
	hash, err := HashPassword("s3cr3t-pass!")
	if err != nil {
		t.Fatalf("HashPassword: %v", err)
	}
	if !strings.HasPrefix(hash, "$argon2id$v=19$") {
		t.Fatalf("unexpected PHC prefix: %s", hash)
	}
	ok, err := VerifyPassword("s3cr3t-pass!", hash)
	if err != nil || !ok {
		t.Fatalf("expected valid password verification, ok=%v err=%v", ok, err)
	}
	ok, err = VerifyPassword("wrong-pass", hash)
	if err != nil || ok {
		t.Fatalf("expected invalid password verification, ok=%v err=%v", ok, err)
	}
}

func TestEffectiveRoleNeverEscalatesViewer(t *testing.T) {
	viewer := &db.User{ID: 1, Role: db.RoleViewer}
	perms := map[string]string{
		"Project1": db.RoleEditor,
	}
	if got := EffectiveRoleFromMap(viewer, perms, "Project1"); got != db.RoleViewer {
		t.Fatalf("expected viewer capped at viewer, got %q", got)
	}

	editor := &db.User{ID: 2, Role: db.RoleEditor}
	permsEditor := map[string]string{
		"Project1": db.RoleViewer,
		"Project2": "",
	}
	if got := EffectiveRoleFromMap(editor, permsEditor, "Project1"); got != db.RoleViewer {
		t.Fatalf("expected editor downgraded to viewer, got %q", got)
	}
	if got := EffectiveRoleFromMap(editor, permsEditor, "Project2"); got != db.RoleEditor {
		t.Fatalf("expected editor retained on Project2, got %q", got)
	}
	if got := EffectiveRoleFromMap(editor, permsEditor, "Project3"); got != "" {
		t.Fatalf("expected no access on Project3, got %q", got)
	}

	admin := &db.User{ID: 3, Role: db.RoleAdmin}
	if got := EffectiveRoleFromMap(admin, map[string]string{}, "AnyProject"); got != db.RoleAdmin {
		t.Fatalf("expected admin access everywhere, got %q", got)
	}
}
