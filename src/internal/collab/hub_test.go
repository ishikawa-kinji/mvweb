package collab

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/gorilla/websocket"

	"mvweb/internal/db"
	"mvweb/internal/gitops"
	"mvweb/internal/projects"
)

func TestHubPresenceYjsAndViewerRBAC(t *testing.T) {
	var emptyCalls int32
	hub := NewHub(func(projectID string) {
		if projectID == "Project1" {
			atomic.AddInt32(&emptyCalls, 1)
		}
	})
	defer hub.Close()

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		user := &db.User{
			ID:          int64(len(r.URL.Query().Get("u"))),
			Username:    r.URL.Query().Get("u"),
			DisplayName: r.URL.Query().Get("u"),
			Role:        r.URL.Query().Get("role"),
		}
		_ = hub.ServeWS(w, r, "Project1", user, user.Role)
	}))
	defer srv.Close()

	wsBase := "ws" + strings.TrimPrefix(srv.URL, "http")

	dial := func(name, role string) *websocket.Conn {
		conn, _, err := websocket.DefaultDialer.Dial(wsBase+"?u="+name+"&role="+role, nil)
		if err != nil {
			t.Fatalf("dial %s: %v", name, err)
		}
		return conn
	}
	readMsg := func(c *websocket.Conn, timeout time.Duration) WireMessage {
		_ = c.SetReadDeadline(time.Now().Add(timeout))
		_, data, err := c.ReadMessage()
		if err != nil {
			t.Fatalf("readMsg: %v", err)
		}
		var m WireMessage
		if err := json.Unmarshal(data, &m); err != nil {
			t.Fatalf("unmarshal: %v", err)
		}
		return m
	}

	c1 := dial("alice", db.RoleEditor)
	w1 := readMsg(c1, 2*time.Second)
	if w1.Type != "welcome" || len(w1.Users) != 1 {
		t.Fatalf("expected welcome with 1 user, got %+v", w1)
	}

	// Alice joins Yjs room as first member (seeder)
	_ = c1.WriteJSON(WireMessage{Type: "yjs_join", DocKey: "data/Map001.json"})
	s1 := readMsg(c1, 2*time.Second)
	if s1.Type != "yjs_sync" || !s1.IsSeeder || len(s1.Updates) != 0 {
		t.Fatalf("expected seeder yjs_sync, got %+v", s1)
	}

	// Alice sends a valid base64 Yjs update
	upd := base64.StdEncoding.EncodeToString([]byte{1, 2, 3, 4})
	_ = c1.WriteJSON(WireMessage{Type: "yjs_update", DocKey: "data/Map001.json", Update: upd})
	time.Sleep(30 * time.Millisecond)

	// Bob (viewer) connects and sees both users
	c2 := dial("bob", db.RoleViewer)
	_ = readMsg(c1, 2*time.Second) // presence update for bob
	w2 := readMsg(c2, 2*time.Second)
	if w2.Type != "welcome" || len(w2.Users) != 2 {
		t.Fatalf("expected welcome with 2 users, got %+v", w2)
	}

	// Bob joins room and receives Alice's accumulated update
	_ = c2.WriteJSON(WireMessage{Type: "yjs_join", DocKey: "data/Map001.json"})
	s2 := readMsg(c2, 2*time.Second)
	if s2.Type != "yjs_sync" || s2.IsSeeder || len(s2.Updates) != 1 || s2.Updates[0] != upd {
		t.Fatalf("expected replay update %q, got %+v", upd, s2)
	}

	// Bob (viewer) tries to mutate CRDT -> must be dropped by server RBAC!
	viewerUpd := base64.StdEncoding.EncodeToString([]byte{9, 9, 9})
	_ = c2.WriteJSON(WireMessage{Type: "yjs_update", DocKey: "data/Map001.json", Update: viewerUpd})

	// Cursor broadcast works even for viewer
	_ = c2.WriteJSON(WireMessage{Type: "cursor", Cursor: &CursorPos{File: "data/Map001.json", X: 3, Y: 4}})
	gotCur := readMsg(c1, 2*time.Second)
	if gotCur.Type != "cursor" || gotCur.Cursor == nil || gotCur.Cursor.X != 3 || gotCur.Cursor.Y != 4 {
		t.Fatalf("expected cursor (3,4) and NOT viewer yjs_update, got %+v", gotCur)
	}

	_ = c1.Close()
	_ = c2.Close()

	deadline := time.Now().Add(2 * time.Second)
	for atomic.LoadInt32(&emptyCalls) == 0 && time.Now().Before(deadline) {
		time.Sleep(20 * time.Millisecond)
	}
	if atomic.LoadInt32(&emptyCalls) != 1 {
		t.Fatalf("expected onProjectEmpty to fire once, got %d", atomic.LoadInt32(&emptyCalls))
	}
}

func TestAutoCommitterDebounceAndFlush(t *testing.T) {
	root := t.TempDir()
	proj := filepath.Join(root, "Game1")
	_ = os.MkdirAll(filepath.Join(proj, "data"), 0o755)
	_ = os.WriteFile(filepath.Join(proj, "Game.rpgproject"), []byte("RPGMV 1.6.3"), 0o644)
	_ = os.WriteFile(filepath.Join(proj, "data", "System.json"), []byte(`{"gameTitle":"G"}`), 0o644)
	_ = os.WriteFile(filepath.Join(proj, "mvweb.json"), []byte(`{"schemaVersion":1,"git":{"autoCommit":true,"autoCommitIntervalMinutes":1}}`), 0o644)

	run := func(args ...string) {
		cmd := exec.Command("git", args...)
		cmd.Dir = proj
		if out, err := cmd.CombinedOutput(); err != nil {
			t.Fatalf("git %v: %v %s", args, err, string(out))
		}
	}
	run("init")
	run("config", "user.name", "Init")
	run("config", "user.email", "init@local")
	run("add", "-A")
	run("commit", "-m", "init")
	t.Cleanup(func() {
		_ = filepath.WalkDir(proj, func(p string, d os.DirEntry, err error) error {
			if err == nil && !d.IsDir() {
				_ = os.Chmod(p, 0o666)
			}
			return nil
		})
	})

	mgr := projects.NewManager(root, "")
	committedCh := make(chan *gitops.CommitResult, 2)
	ac := NewAutoCommitter(mgr, func(_ string, res *gitops.CommitResult, _ []string) {
		committedCh <- res
	})
	defer ac.Close()
	ac.SetTestDelay(80 * time.Millisecond)

	// Edit a file and mark dirty
	_ = os.WriteFile(filepath.Join(proj, "data", "Actors.json"), []byte("[\nnull\n]"), 0o644)
	ac.MarkDirty("Game1", "Alice", "alice@local", "data/Actors.json")

	st := ac.Status("Game1")
	if !st.Enabled || !st.Pending || len(st.PendingFiles) != 1 {
		t.Fatalf("unexpected auto-commit status: %+v", st)
	}

	select {
	case res := <-committedCh:
		if !strings.Contains(res.Message, "data/Actors.json") {
			t.Fatalf("unexpected auto-commit message: %+v", res)
		}
	case <-time.After(3 * time.Second):
		t.Fatal("timed out waiting for debounced auto-commit")
	}

	gitSt, err := gitops.Status(context.Background(), proj)
	if err != nil || !gitSt.Clean {
		t.Fatalf("expected clean repo after auto-commit, got %+v (%v)", gitSt, err)
	}
}
