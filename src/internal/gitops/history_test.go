package gitops

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestHistoryAndRollbacks(t *testing.T) {
	ctx := context.Background()
	dir := t.TempDir()
	t.Cleanup(func() { makeWritable(dir) })

	runCmd(t, dir, "git", "init")
	runCmd(t, dir, "git", "config", "user.name", "Init")
	runCmd(t, dir, "git", "config", "user.email", "init@local")

	aPath := filepath.Join(dir, "a.txt")
	if err := os.WriteFile(aPath, []byte("v1\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	c1, err := Commit(ctx, dir, "Initial v1", "Alice", "alice@local", nil)
	if err != nil {
		t.Fatalf("commit 1: %v", err)
	}

	if err := os.WriteFile(aPath, []byte("v2\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	bPath := filepath.Join(dir, "b.txt")
	if err := os.WriteFile(bPath, []byte("added in v2\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	c2, err := Commit(ctx, dir, "Second v2", "Bob", "bob@local", nil)
	if err != nil {
		t.Fatalf("commit 2: %v", err)
	}

	commits, err := Log(ctx, dir, 10, "")
	if err != nil {
		t.Fatalf("Log: %v", err)
	}
	if len(commits) != 2 || commits[0].ShortHash != c2.Hash || commits[1].ShortHash != c1.Hash {
		t.Fatalf("unexpected log: %+v", commits)
	}

	detail, err := ShowCommit(ctx, dir, commits[0].Hash)
	if err != nil {
		t.Fatalf("ShowCommit: %v", err)
	}
	if !strings.Contains(detail.Diff, "+v2") || len(detail.Files) != 2 {
		t.Fatalf("unexpected commit detail: %+v", detail)
	}

	// Invalid hash rejected
	if _, err := ShowCommit(ctx, dir, "not-a-hash;rm"); err != ErrInvalidCommitHash {
		t.Fatalf("expected ErrInvalidCommitHash, got %v", err)
	}

	// Rollback single modified file a.txt back to v1
	if _, err := RollbackFile(ctx, dir, c1.Hash, "a.txt", "Admin", "admin@local"); err != nil {
		t.Fatalf("RollbackFile a.txt: %v", err)
	}
	gotA, _ := os.ReadFile(aPath)
	if string(gotA) != "v1\n" {
		t.Fatalf("expected a.txt v1, got %q", string(gotA))
	}

	// Rollback newly added file b.txt back to c1 (should remove b.txt!)
	if _, err := RollbackFile(ctx, dir, c1.Hash, "b.txt", "Admin", "admin@local"); err != nil {
		t.Fatalf("RollbackFile b.txt: %v", err)
	}
	if _, statErr := os.Stat(bPath); !os.IsNotExist(statErr) {
		t.Fatalf("expected b.txt to be removed by rollback")
	}

	// Add v3 changes, then full RollbackProject back to c2 (restores v2 & b.txt)
	if err := os.WriteFile(aPath, []byte("v3\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	if _, err := Commit(ctx, dir, "Third v3", "Carol", "carol@local", nil); err != nil {
		t.Fatalf("commit 3: %v", err)
	}
	if _, err := RollbackProject(ctx, dir, c2.Hash, "Admin", "admin@local"); err != nil {
		t.Fatalf("RollbackProject: %v", err)
	}
	gotA2, _ := os.ReadFile(aPath)
	gotB2, _ := os.ReadFile(bPath)
	if string(gotA2) != "v2\n" || string(gotB2) != "added in v2\n" {
		t.Fatalf("expected project restored to c2, got a=%q b=%q", string(gotA2), string(gotB2))
	}
}
