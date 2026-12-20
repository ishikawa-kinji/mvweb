package watcher

import (
	"context"
	"os"
	"path/filepath"
	"testing"
	"time"

	"mvweb/internal/projects"
)

func TestWatcherExternalChangeAndSelfWriteSuppression(t *testing.T) {
	root := t.TempDir()
	proj := filepath.Join(root, "Game1")
	_ = os.MkdirAll(filepath.Join(proj, "data"), 0o755)
	_ = os.WriteFile(filepath.Join(proj, "Game.rpgproject"), []byte("RPGMV 1.6.3"), 0o644)
	_ = os.WriteFile(filepath.Join(proj, "data", "System.json"), []byte(`{"gameTitle":"G"}`), 0o644)

	mgr := projects.NewManager(root, "")
	events := make(chan []string, 4)
	w, err := New(mgr, func(_ string, files []string) {
		events <- files
	})
	if err != nil {
		t.Fatalf("watcher.New: %v", err)
	}
	w.debounceWindow = 80 * time.Millisecond
	w.suppressWindow = 400 * time.Millisecond

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	if err := w.Start(ctx); err != nil {
		t.Fatalf("watcher.Start: %v", err)
	}
	time.Sleep(80 * time.Millisecond)

	// Self-write should be suppressed
	w.MarkSelfWrite(proj, "data/System.json")
	if err := os.WriteFile(filepath.Join(proj, "data", "System.json"), []byte(`{"gameTitle":"Internal"}`), 0o644); err != nil {
		t.Fatal(err)
	}
	select {
	case got := <-events:
		t.Fatalf("expected self-write to be suppressed, got %v", got)
	case <-time.After(220 * time.Millisecond):
	}

	// External edit should trigger notification
	if err := os.WriteFile(filepath.Join(proj, "data", "Actors.json"), []byte(`[null]`), 0o644); err != nil {
		t.Fatal(err)
	}
	select {
	case got := <-events:
		if len(got) != 1 || got[0] != "data/Actors.json" {
			t.Fatalf("expected [data/Actors.json], got %v", got)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("timed out waiting for external change event")
	}
}
