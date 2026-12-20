package api

import (
	"bytes"
	"context"
	"encoding/json"
	"image"
	"image/png"
	"io"
	"mime/multipart"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"
	"testing/fstest"

	"mvweb/internal/auth"
	"mvweb/internal/config"
	"mvweb/internal/db"
	"mvweb/internal/projects"
)

type testEnv struct {
	t         *testing.T
	ts        *httptest.Server
	store     *db.Store
	projDir   string
	proj1Path string
}

func setupTestEnv(t *testing.T) *testEnv {
	t.Helper()
	ctx := context.Background()
	tmp := t.TempDir()
	projDir := filepath.Join(tmp, "projects")
	proj1 := filepath.Join(projDir, "Project1")
	if err := os.MkdirAll(filepath.Join(proj1, "data"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(proj1, "Game.rpgproject"), []byte("RPGMV 1.6.3"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(proj1, "index.html"), []byte("<html><script src='js/rpg_core.js'></script></html>"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(proj1, "package.json"), []byte(`{"name":"secret"}`), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(proj1, "data", "System.json"), []byte(`{"gameTitle":"TestGame","locale":"de_DE"}`), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(proj1, "data", "Actors.json"), []byte("[\nnull,\n{\"id\":1,\"name\":\"Harold\",\"note\":\"\"}\n]"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(filepath.Join(proj1, "img", "system"), 0o755); err != nil {
		t.Fatal(err)
	}
	// Minimal valid 1x1 PNG bytes
	pngBytes := []byte{0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a}
	if err := os.WriteFile(filepath.Join(proj1, "img", "system", "IconSet.png"), pngBytes, 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(filepath.Join(proj1, "audio", "bgm"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(proj1, "audio", "bgm", "Battle1.ogg"), []byte("OggS"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(proj1, "audio", "bgm", "Battle1.m4a"), []byte("m4a"), 0o644); err != nil {
		t.Fatal(err)
	}

	// Initialize git repo in Project1
	mustGit(t, proj1, "init")
	mustGit(t, proj1, "config", "user.name", "Init")
	mustGit(t, proj1, "config", "user.email", "init@local")
	mustGit(t, proj1, "add", "-A")
	mustGit(t, proj1, "commit", "-m", "initial")
	t.Cleanup(func() { makeWritable(proj1) })

	store, err := db.Open(ctx, filepath.Join(tmp, "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = store.Close() })

	createUser(t, store, "admin", "Admin User", "admin@local", "adminpass123", db.RoleAdmin)
	editor := createUser(t, store, "editor", "Editor User", "editor@local", "editorpass123", db.RoleEditor)
	viewer := createUser(t, store, "viewer", "Viewer User", "viewer@local", "viewerpass123", db.RoleViewer)
	limited := createUser(t, store, "limited", "Limited Editor", "limited@local", "limitedpass123", db.RoleEditor)

	if err := store.SetUserPermissions(ctx, editor.ID, []db.ProjectPermission{{ProjectID: "Project1"}}); err != nil {
		t.Fatal(err)
	}
	if err := store.SetUserPermissions(ctx, viewer.ID, []db.ProjectPermission{{ProjectID: "Project1"}}); err != nil {
		t.Fatal(err)
	}
	// Editor downgraded to viewer on Project1
	if err := store.SetUserPermissions(ctx, limited.ID, []db.ProjectPermission{{ProjectID: "Project1", RoleOverride: db.RoleViewer}}); err != nil {
		t.Fatal(err)
	}

	cfg := config.Config{
		ProjectsDir:     projDir,
		SessionTTLHours: 24,
	}
	spa := fstest.MapFS{
		"index.html": {Data: []byte(`<!doctype html><html><body><div id="root"></div></body></html>`)},
	}
	srv := NewServer(cfg, store, projects.NewManager(projDir, ""), spa)
	ts := httptest.NewServer(srv.Router())
	t.Cleanup(ts.Close)

	return &testEnv{
		t:         t,
		ts:        ts,
		store:     store,
		projDir:   projDir,
		proj1Path: proj1,
	}
}

func (e *testEnv) newClient() *http.Client {
	jar, _ := cookiejar.New(nil)
	return &http.Client{
		Jar: jar,
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}
}

func (e *testEnv) do(c *http.Client, method, urlPath, body string, withCSRF bool) *http.Response {
	e.t.Helper()
	var rdr io.Reader
	if body != "" {
		rdr = strings.NewReader(body)
	}
	req, err := http.NewRequest(method, e.ts.URL+urlPath, rdr)
	if err != nil {
		e.t.Fatal(err)
	}
	if body != "" {
		req.Header.Set("Content-Type", "application/json")
	}
	if withCSRF {
		req.Header.Set(auth.CSRFHeaderName, auth.CSRFHeaderValue)
	}
	resp, err := c.Do(req)
	if err != nil {
		e.t.Fatal(err)
	}
	return resp
}

func (e *testEnv) login(c *http.Client, user, pass string) {
	e.t.Helper()
	b, _ := json.Marshal(map[string]string{"username": user, "password": pass})
	resp := e.do(c, http.MethodPost, "/api/v1/auth/login", string(b), true)
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		raw, _ := io.ReadAll(resp.Body)
		e.t.Fatalf("login(%s) failed: %d %s", user, resp.StatusCode, string(raw))
	}
}

func TestRBACCSRFPlaytestAndGitWorkflow(t *testing.T) {
	env := setupTestEnv(t)

	// 1. Health & SPA fallback work publicly
	anon := env.newClient()
	if r := env.do(anon, http.MethodGet, "/api/v1/health", "", false); r.StatusCode != http.StatusOK {
		t.Fatalf("health expected 200, got %d", r.StatusCode)
	}
	if r := env.do(anon, http.MethodGet, "/", "", false); r.StatusCode != http.StatusOK {
		t.Fatalf("SPA expected 200, got %d", r.StatusCode)
	}

	// 2. Protected routes return 401 when unauthenticated
	if r := env.do(anon, http.MethodGet, "/api/v1/projects", "", false); r.StatusCode != http.StatusUnauthorized {
		t.Fatalf("projects unauth expected 401, got %d", r.StatusCode)
	}
	if r := env.do(anon, http.MethodGet, "/play/Project1/", "", false); r.StatusCode != http.StatusUnauthorized {
		t.Fatalf("playtest unauth expected 401, got %d", r.StatusCode)
	}
	if r := env.do(anon, http.MethodGet, "/api/v1/projects/Project1/assets/img/system", "", false); r.StatusCode != http.StatusUnauthorized {
		t.Fatalf("assets unauth expected 401, got %d", r.StatusCode)
	}

	// 3. CSRF header enforced on mutating requests
	if r := env.do(anon, http.MethodPost, "/api/v1/auth/login", `{"username":"admin","password":"adminpass123"}`, false); r.StatusCode != http.StatusForbidden {
		t.Fatalf("missing CSRF expected 403, got %d", r.StatusCode)
	}

	// 4. Viewer can read & playtest, cannot write/commit/admin
	viewer := env.newClient()
	env.login(viewer, "viewer", "viewerpass123")
	if r := env.do(viewer, http.MethodGet, "/api/v1/projects", "", false); r.StatusCode != http.StatusOK {
		t.Fatalf("viewer list projects expected 200, got %d", r.StatusCode)
	}
	if r := env.do(viewer, http.MethodGet, "/api/v1/projects/Project1/data/Actors.json", "", false); r.StatusCode != http.StatusOK {
		t.Fatalf("viewer read data expected 200, got %d", r.StatusCode)
	}
	if r := env.do(viewer, http.MethodPut, "/api/v1/projects/Project1/data/Actors.json", `[null,{"id":1}]`, true); r.StatusCode != http.StatusForbidden {
		t.Fatalf("viewer write data expected 403, got %d", r.StatusCode)
	}
	if r := env.do(viewer, http.MethodPost, "/api/v1/projects/Project1/git/commit", `{"message":"nope"}`, true); r.StatusCode != http.StatusForbidden {
		t.Fatalf("viewer commit expected 403, got %d", r.StatusCode)
	}
	if r := env.do(viewer, http.MethodGet, "/api/v1/admin/users", "", false); r.StatusCode != http.StatusForbidden {
		t.Fatalf("viewer admin expected 403, got %d", r.StatusCode)
	}

	// 4b. Asset listing & serving for viewer (and rejection of bad categories/traversal)
	if r := env.do(viewer, http.MethodGet, "/api/v1/projects/Project1/assets/img/system", "", false); r.StatusCode != http.StatusOK {
		t.Fatalf("viewer list img assets expected 200, got %d", r.StatusCode)
	} else {
		raw, _ := io.ReadAll(r.Body)
		_ = r.Body.Close()
		if !strings.Contains(string(raw), `"IconSet"`) {
			t.Fatalf("expected IconSet in listing, got %s", string(raw))
		}
	}
	if r := env.do(viewer, http.MethodGet, "/api/v1/projects/Project1/assets/img/system/IconSet.png", "", false); r.StatusCode != http.StatusOK {
		t.Fatalf("viewer serve IconSet.png expected 200, got %d", r.StatusCode)
	} else {
		_ = r.Body.Close()
	}
	if r := env.do(viewer, http.MethodGet, "/api/v1/projects/Project1/assets/audio/bgm", "", false); r.StatusCode != http.StatusOK {
		t.Fatalf("viewer list bgm assets expected 200, got %d", r.StatusCode)
	} else {
		raw, _ := io.ReadAll(r.Body)
		_ = r.Body.Close()
		if !strings.Contains(string(raw), `"Battle1"`) || !strings.Contains(string(raw), `"ogg"`) {
			t.Fatalf("expected Battle1 ogg in audio listing, got %s", string(raw))
		}
	}
	if r := env.do(viewer, http.MethodGet, "/api/v1/projects/Project1/assets/audio/bgm/Battle1.ogg", "", false); r.StatusCode != http.StatusOK {
		t.Fatalf("viewer serve Battle1.ogg expected 200, got %d", r.StatusCode)
	} else {
		_ = r.Body.Close()
	}
	if r := env.do(viewer, http.MethodGet, "/api/v1/projects/Project1/assets/img/invalidcat", "", false); r.StatusCode != http.StatusBadRequest {
		t.Fatalf("invalid category expected 400, got %d", r.StatusCode)
	}
	if r := env.do(viewer, http.MethodGet, "/api/v1/projects/Project1/assets/img/system/..%2F..%2FGame.rpgproject", "", false); r.StatusCode != http.StatusBadRequest && r.StatusCode != http.StatusNotFound {
		t.Fatalf("asset traversal expected 400/404, got %d", r.StatusCode)
	}

	// 5. Playtest redirect & blocklist
	r := env.do(viewer, http.MethodGet, "/play/Project1", "", false)
	if r.StatusCode != http.StatusFound || r.Header.Get("Location") != "/play/Project1/" {
		t.Fatalf("playtest redirect expected 302 -> /play/Project1/, got %d %q", r.StatusCode, r.Header.Get("Location"))
	}
	r = env.do(viewer, http.MethodGet, "/play/Project1/", "", false)
	body, _ := io.ReadAll(r.Body)
	_ = r.Body.Close()
	if r.StatusCode != http.StatusOK || !strings.Contains(string(body), "rpg_core.js") {
		t.Fatalf("playtest index expected 200 with rpg_core.js, got %d %q", r.StatusCode, string(body))
	}
	for _, blocked := range []string{"/.git/HEAD", "/mvweb.json", "/Game.rpgproject", "/package.json"} {
		if br := env.do(viewer, http.MethodGet, "/play/Project1"+blocked, "", false); br.StatusCode != http.StatusNotFound {
			t.Fatalf("playtest blocked path %s expected 404, got %d", blocked, br.StatusCode)
		}
	}

	// 6. Editor with viewer override cannot write
	limited := env.newClient()
	env.login(limited, "limited", "limitedpass123")
	if r := env.do(limited, http.MethodPut, "/api/v1/projects/Project1/meta", `{"displayName":"X"}`, true); r.StatusCode != http.StatusForbidden {
		t.Fatalf("viewer-override editor write meta expected 403, got %d", r.StatusCode)
	}

	// 7. Editor saves mvweb.json and normalized Actors.json, checks diff, commits (cannot pull/push/admin)
	editor := env.newClient()
	env.login(editor, "editor", "editorpass123")
	if r := env.do(editor, http.MethodPut, "/api/v1/projects/Project1/meta", `{"displayName":"Aventurien"}`, true); r.StatusCode != http.StatusOK {
		t.Fatalf("editor save meta expected 200, got %d", r.StatusCode)
	}
	resp := env.do(editor, http.MethodPut, "/api/v1/projects/Project1/data/Actors.json", "[\n  null,\n  { \"id\": 1, \"name\": \"Harold\", \"note\": \"<Hero & Star>\" }\n]", true)
	savedActors, _ := io.ReadAll(resp.Body)
	_ = resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("editor save Actors.json expected 200, got %d %s", resp.StatusCode, string(savedActors))
	}
	wantActors := "[\nnull,\n{\"id\":1,\"name\":\"Harold\",\"note\":\"<Hero & Star>\"}\n]"
	if string(savedActors) != wantActors {
		t.Fatalf("normalized Actors mismatch:\ngot:  %q\nwant: %q", string(savedActors), wantActors)
	}

	// Git diff reflects Actors.json change
	dr := env.do(editor, http.MethodGet, "/api/v1/projects/Project1/git/diff?file=data/Actors.json", "", false)
	diffRaw, _ := io.ReadAll(dr.Body)
	_ = dr.Body.Close()
	if dr.StatusCode != http.StatusOK || !bytes.Contains(diffRaw, []byte("<Hero & Star>")) {
		t.Fatalf("expected Actors diff with notetag, got %d %s", dr.StatusCode, string(diffRaw))
	}

	// Editor cannot pull/push
	if r := env.do(editor, http.MethodPost, "/api/v1/projects/Project1/git/pull", "", true); r.StatusCode != http.StatusForbidden {
		t.Fatalf("editor pull expected 403, got %d", r.StatusCode)
	}
	if r := env.do(editor, http.MethodPost, "/api/v1/projects/Project1/git/push", "", true); r.StatusCode != http.StatusForbidden {
		t.Fatalf("editor push expected 403, got %d", r.StatusCode)
	}

	// Map DELETE security checks & lifecycle
	if r := env.do(viewer, http.MethodDelete, "/api/v1/projects/Project1/data/Map099.json", "", true); r.StatusCode != http.StatusForbidden {
		t.Fatalf("viewer delete map expected 403, got %d", r.StatusCode)
	}
	if r := env.do(editor, http.MethodDelete, "/api/v1/projects/Project1/data/System.json", "", true); r.StatusCode != http.StatusBadRequest {
		t.Fatalf("editor delete System.json expected 400, got %d", r.StatusCode)
	}
	if r := env.do(editor, http.MethodPut, "/api/v1/projects/Project1/data/Map099.json", `{"width":1,"height":1,"data":[0,0,0,0,0,0],"events":[]}`, true); r.StatusCode != http.StatusOK {
		t.Fatalf("editor create Map099.json expected 200, got %d", r.StatusCode)
	}
	if r := env.do(editor, http.MethodDelete, "/api/v1/projects/Project1/data/Map099.json", "", true); r.StatusCode != http.StatusOK {
		t.Fatalf("editor delete Map099.json expected 200, got %d", r.StatusCode)
	}

	// Phase 5: Asset upload/delete/references + RBAC
	var pngBuf bytes.Buffer
	_ = png.Encode(&pngBuf, image.NewRGBA(image.Rect(0, 0, 4, 4)))
	if r := env.upload(viewer, "/api/v1/projects/Project1/assets/img/pictures", "TestPic.png", pngBuf.Bytes()); r.StatusCode != http.StatusForbidden {
		t.Fatalf("viewer upload png expected 403, got %d", r.StatusCode)
	}
	if r := env.upload(editor, "/api/v1/projects/Project1/assets/img/pictures", "TestPic.png", pngBuf.Bytes()); r.StatusCode != http.StatusCreated {
		raw, _ := io.ReadAll(r.Body)
		t.Fatalf("editor upload png expected 201, got %d %s", r.StatusCode, string(raw))
	} else {
		_ = r.Body.Close()
	}
	if r := env.do(viewer, http.MethodDelete, "/api/v1/projects/Project1/assets/img/pictures/TestPic.png", "", true); r.StatusCode != http.StatusForbidden {
		t.Fatalf("viewer delete png expected 403, got %d", r.StatusCode)
	}
	if r := env.do(editor, http.MethodDelete, "/api/v1/projects/Project1/assets/img/pictures/TestPic.png", "", true); r.StatusCode != http.StatusOK {
		t.Fatalf("editor delete png expected 200, got %d", r.StatusCode)
	}
	if r := env.do(viewer, http.MethodGet, "/api/v1/projects/Project1/assets/references?name=Harold", "", false); r.StatusCode != http.StatusOK {
		t.Fatalf("viewer asset refs expected 200, got %d", r.StatusCode)
	} else {
		raw, _ := io.ReadAll(r.Body)
		_ = r.Body.Close()
		if !strings.Contains(string(raw), `"Actors.json"`) {
			t.Fatalf("expected Actors.json in refs, got %s", string(raw))
		}
	}

	// Phase 5: Plugin manager endpoints + RBAC
	if r := env.do(viewer, http.MethodGet, "/api/v1/projects/Project1/plugins", "", false); r.StatusCode != http.StatusOK {
		t.Fatalf("viewer list plugins expected 200, got %d", r.StatusCode)
	} else {
		_ = r.Body.Close()
	}
	if r := env.upload(viewer, "/api/v1/projects/Project1/plugins/upload", "ViewerBlocked.js", []byte("// nope")); r.StatusCode != http.StatusForbidden {
		t.Fatalf("viewer upload plugin expected 403, got %d", r.StatusCode)
	}
	if r := env.upload(editor, "/api/v1/projects/Project1/plugins/upload", "Sample.js", []byte("/*:\n * @plugindesc Sample\n */\n")); r.StatusCode != http.StatusCreated {
		raw, _ := io.ReadAll(r.Body)
		t.Fatalf("editor upload plugin expected 201, got %d %s", r.StatusCode, string(raw))
	} else {
		_ = r.Body.Close()
	}
	if r := env.do(editor, http.MethodPut, "/api/v1/projects/Project1/plugins", `{"entries":[{"name":"Sample","status":true,"description":"Sample","parameters":{}}]}`, true); r.StatusCode != http.StatusOK {
		raw, _ := io.ReadAll(r.Body)
		t.Fatalf("editor save plugins expected 200, got %d %s", r.StatusCode, string(raw))
	} else {
		_ = r.Body.Close()
	}
	if r := env.do(editor, http.MethodDelete, "/api/v1/projects/Project1/plugins/files/Sample.js", "", true); r.StatusCode != http.StatusOK {
		t.Fatalf("editor delete plugin expected 200, got %d", r.StatusCode)
	}
	if r := env.do(viewer, http.MethodPut, "/api/v1/projects/Project1/plugins", `{"entries":[]}`, true); r.StatusCode != http.StatusForbidden {
		t.Fatalf("viewer save plugins expected 403, got %d", r.StatusCode)
	}

	// Editor commits with logged-in user as author
	cr := env.do(editor, http.MethodPost, "/api/v1/projects/Project1/git/commit", `{"message":"Update hero notetag"}`, true)
	if cr.StatusCode != http.StatusOK {
		raw, _ := io.ReadAll(cr.Body)
		t.Fatalf("editor commit expected 200, got %d %s", cr.StatusCode, string(raw))
	}
	author := strings.TrimSpace(mustGit(t, env.proj1Path, "log", "-1", "--format=%an|%ae"))
	if author != "Editor User|editor@local" {
		t.Fatalf("expected commit author Editor User|editor@local, got %q", author)
	}

	// 8. Admin manages users & cannot delete last admin
	admin := env.newClient()
	env.login(admin, "admin", "adminpass123")
	if r := env.do(admin, http.MethodGet, "/api/v1/admin/users", "", false); r.StatusCode != http.StatusOK {
		t.Fatalf("admin list users expected 200, got %d", r.StatusCode)
	}
	adminUser, _ := env.store.GetUserByUsername(context.Background(), "admin")
	if r := env.do(admin, http.MethodDelete, "/api/v1/admin/users/"+itoa(adminUser.ID), "", true); r.StatusCode != http.StatusConflict {
		t.Fatalf("deleting last admin expected 409, got %d", r.StatusCode)
	}

	// 9. Phase 6: History, Auto-Commit status, Admin Rollback & RBAC, and WebSocket upgrade
	hr := env.do(viewer, http.MethodGet, "/api/v1/projects/Project1/git/history", "", false)
	hBody, _ := io.ReadAll(hr.Body)
	_ = hr.Body.Close()
	if hr.StatusCode != http.StatusOK || !strings.Contains(string(hBody), `"Update hero notetag"`) {
		t.Fatalf("git history expected 200 with commit, got %d %s", hr.StatusCode, string(hBody))
	}
	var histResp struct {
		Commits []struct {
			Hash string `json:"hash"`
		} `json:"commits"`
	}
	if err := json.Unmarshal(hBody, &histResp); err != nil || len(histResp.Commits) < 2 {
		t.Fatalf("expected >= 2 commits in history, got %s", string(hBody))
	}
	initialHash := histResp.Commits[len(histResp.Commits)-1].Hash

	if r := env.do(viewer, http.MethodGet, "/api/v1/projects/Project1/git/autocommit", "", false); r.StatusCode != http.StatusOK {
		t.Fatalf("autocommit status expected 200, got %d", r.StatusCode)
	} else {
		_ = r.Body.Close()
	}
	if r := env.do(viewer, http.MethodPost, "/api/v1/projects/Project1/git/autocommit/flush", "", true); r.StatusCode != http.StatusForbidden {
		t.Fatalf("viewer autocommit flush expected 403, got %d", r.StatusCode)
	}
	if r := env.do(editor, http.MethodPost, "/api/v1/projects/Project1/git/autocommit/flush", "", true); r.StatusCode != http.StatusOK {
		raw, _ := io.ReadAll(r.Body)
		t.Fatalf("editor autocommit flush expected 200, got %d %s", r.StatusCode, string(raw))
	} else {
		_ = r.Body.Close()
	}
	if r := env.do(editor, http.MethodPost, "/api/v1/projects/Project1/git/rollback/file", `{"hash":"`+initialHash+`","path":"data/Actors.json"}`, true); r.StatusCode != http.StatusForbidden {
		t.Fatalf("editor rollback expected 403, got %d", r.StatusCode)
	}
	if r := env.do(admin, http.MethodPost, "/api/v1/projects/Project1/git/rollback/file", `{"hash":"`+initialHash+`","path":"data/Actors.json"}`, true); r.StatusCode != http.StatusOK {
		raw, _ := io.ReadAll(r.Body)
		t.Fatalf("admin rollback file expected 200, got %d %s", r.StatusCode, string(raw))
	} else {
		_ = r.Body.Close()
	}

	// Authenticated WebSocket upgrade with admin cookie jar
	wsURL := "ws" + strings.TrimPrefix(env.ts.URL, "http") + "/api/v1/projects/Project1/ws"
	dialer := websocket.Dialer{Jar: admin.Jar}
	wsConn, _, err := dialer.Dial(wsURL, nil)
	if err != nil {
		t.Fatalf("websocket dial failed: %v", err)
	}
	defer wsConn.Close()
	_ = wsConn.SetReadDeadline(time.Now().Add(2 * time.Second))
	_, wsMsg, err := wsConn.ReadMessage()
	if err != nil || !strings.Contains(string(wsMsg), `"welcome"`) {
		t.Fatalf("expected welcome ws message, got %q (%v)", string(wsMsg), err)
	}
}

func (e *testEnv) upload(client *http.Client, path, filename string, data []byte) *http.Response {
	e.t.Helper()
	var buf bytes.Buffer
	mw := multipart.NewWriter(&buf)
	fw, err := mw.CreateFormFile("file", filename)
	if err != nil {
		e.t.Fatal(err)
	}
	if _, err := fw.Write(data); err != nil {
		e.t.Fatal(err)
	}
	if err := mw.Close(); err != nil {
		e.t.Fatal(err)
	}
	req, err := http.NewRequest(http.MethodPost, e.ts.URL+path, &buf)
	if err != nil {
		e.t.Fatal(err)
	}
	req.Header.Set("Content-Type", mw.FormDataContentType())
	req.Header.Set("X-Requested-With", "mvweb")
	resp, err := client.Do(req)
	if err != nil {
		e.t.Fatal(err)
	}
	return resp
}

func createUser(t *testing.T, s *db.Store, username, display, email, pass, role string) *db.User {
	t.Helper()
	hash, err := auth.HashPassword(pass)
	if err != nil {
		t.Fatal(err)
	}
	u, err := s.CreateUser(context.Background(), db.CreateUserParams{
		Username:     username,
		DisplayName:  display,
		Email:        email,
		PasswordHash: hash,
		Role:         role,
		IsActive:     true,
	})
	if err != nil {
		t.Fatal(err)
	}
	return u
}

func mustGit(t *testing.T, dir string, args ...string) string {
	t.Helper()
	cmd := exec.Command("git", args...)
	cmd.Dir = dir
	out, err := cmd.CombinedOutput()
	if err != nil {
		t.Fatalf("git %v failed: %v\n%s", args, err, string(out))
	}
	return string(out)
}

func itoa(n int64) string {
	var buf [20]byte
	i := len(buf)
	if n == 0 {
		return "0"
	}
	for n > 0 {
		i--
		buf[i] = byte('0' + n%10)
		n /= 10
	}
	return string(buf[i:])
}

func makeWritable(root string) {
	_ = filepath.WalkDir(root, func(p string, d os.DirEntry, err error) error {
		if err == nil && !d.IsDir() {
			_ = os.Chmod(p, 0o666)
		}
		return nil
	})
}
