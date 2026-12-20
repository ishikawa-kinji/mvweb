package gitops

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
)

func TestGitLifecycle(t *testing.T) {
	ctx := context.Background()
	dir := t.TempDir()
	t.Cleanup(func() { makeWritable(dir) })

	// Non-repo directory
	st, err := Status(ctx, dir)
	if err != nil {
		t.Fatalf("Status non-repo: %v", err)
	}
	if st.IsGitRepo {
		t.Fatalf("expected IsGitRepo=false")
	}

	// Init git repo
	runCmd(t, dir, "git", "init")
	runCmd(t, dir, "git", "config", "user.name", "Init")
	runCmd(t, dir, "git", "config", "user.email", "init@local")

	dataDir := filepath.Join(dir, "data")
	if err := os.MkdirAll(dataDir, 0o755); err != nil {
		t.Fatal(err)
	}
	sysFile := filepath.Join(dataDir, "System.json")
	if err := os.WriteFile(sysFile, []byte(`{"gameTitle":"One"}`), 0o644); err != nil {
		t.Fatal(err)
	}
	runCmd(t, dir, "git", "add", "-A")
	runCmd(t, dir, "git", "commit", "-m", "initial")

	// Modify unstaged file -> leading space in porcelain output (" M data/System.json")
	if err := os.WriteFile(sysFile, []byte(`{"gameTitle":"Two"}`), 0o644); err != nil {
		t.Fatal(err)
	}
	// Add untracked file
	if err := os.WriteFile(filepath.Join(dir, "mvweb.json"), []byte(`{"schemaVersion":1}`), 0o644); err != nil {
		t.Fatal(err)
	}

	st, err = Status(ctx, dir)
	if err != nil {
		t.Fatalf("Status: %v", err)
	}
	if !st.IsGitRepo || st.Clean || len(st.Files) != 2 {
		t.Fatalf("unexpected status: %+v", st)
	}
	foundMod := false
	foundUntracked := false
	for _, f := range st.Files {
		if f.Path == "data/System.json" && f.Status == "M" {
			foundMod = true
		}
		if f.Path == "mvweb.json" && f.Untracked {
			foundUntracked = true
		}
	}
	if !foundMod || !foundUntracked {
		t.Fatalf("expected modified System.json and untracked mvweb.json, got %+v", st.Files)
	}

	// Diff check
	diff, err := Diff(ctx, dir, "data/System.json")
	if err != nil {
		t.Fatalf("Diff: %v", err)
	}
	if !strings.Contains(diff, "One") || !strings.Contains(diff, "Two") {
		t.Fatalf("unexpected diff: %s", diff)
	}

	// Traversal rejection in Diff
	if _, err := Diff(ctx, dir, "../outside"); err == nil {
		t.Fatalf("expected traversal error in Diff")
	}

	// Commit with explicit author
	res, err := Commit(ctx, dir, "Update title", "Alice Editor", "alice@example.local", nil)
	if err != nil {
		t.Fatalf("Commit: %v", err)
	}
	if res.Hash == "" {
		t.Fatalf("expected non-empty commit hash")
	}

	authorOut := strings.TrimSpace(runCmd(t, dir, "git", "log", "-1", "--format=%an|%ae"))
	if authorOut != "Alice Editor|alice@example.local" {
		t.Fatalf("expected author Alice Editor|alice@example.local, got %q", authorOut)
	}

	st, err = Status(ctx, dir)
	if err != nil || !st.Clean {
		t.Fatalf("expected clean repo after commit, got %+v (%v)", st, err)
	}
}

func runCmd(t *testing.T, dir, name string, args ...string) string {
	t.Helper()
	cmd := exec.Command(name, args...)
	cmd.Dir = dir
	out, err := cmd.CombinedOutput()
	if err != nil {
		t.Fatalf("command %s %v failed: %v\n%s", name, args, err, string(out))
	}
	return string(out)
}

func makeWritable(root string) {
	_ = filepath.WalkDir(root, func(p string, d os.DirEntry, err error) error {
		if err == nil && !d.IsDir() {
			_ = os.Chmod(p, 0o666)
		}
		return nil
	})
}
