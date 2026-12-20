package projects

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestSafeJoinBlocksTraversal(t *testing.T) {
	root := t.TempDir()
	badPaths := []string{
		"../secret",
		`..\secret`,
		"data/../../secret",
		"/etc/passwd",
		`\Windows\System32`,
		"foo\x00bar",
		`C:\Windows`,
		"d:/secret",
	}
	for _, p := range badPaths {
		if _, err := SafeJoin(root, p); err == nil {
			t.Errorf("expected SafeJoin(%q) to fail", p)
		}
	}

	good, err := SafeJoin(root, "data/System.json")
	if err != nil {
		t.Fatalf("expected valid path, got error: %v", err)
	}
	if !strings.HasSuffix(good, filepath.Join("data", "System.json")) {
		t.Fatalf("unexpected joined path: %s", good)
	}
}

func TestValidateProjectID(t *testing.T) {
	for _, bad := range []string{"", ".", "..", "a/b", `a\b`, "bad name", "a:b"} {
		if err := ValidateProjectID(bad); err == nil {
			t.Errorf("expected ValidateProjectID(%q) to fail", bad)
		}
	}
	for _, good := range []string{"Project1", "my-game_2.0"} {
		if err := ValidateProjectID(good); err != nil {
			t.Errorf("expected ValidateProjectID(%q) to succeed: %v", good, err)
		}
	}
}

func TestScannerAndMeta(t *testing.T) {
	root := t.TempDir()
	// Valid project
	p1 := filepath.Join(root, "ValidGame")
	if err := os.MkdirAll(filepath.Join(p1, "data"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(p1, "Game.rpgproject"), []byte("RPGMV 1.6.3"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(p1, "data", "System.json"), []byte(`{"gameTitle":"Test Game","locale":"de_DE"}`), 0o644); err != nil {
		t.Fatal(err)
	}
	// Invalid directory (missing System.json)
	p2 := filepath.Join(root, "Incomplete")
	if err := os.MkdirAll(p2, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(p2, "Game.rpgproject"), []byte("RPGMV 1.6.3"), 0o644); err != nil {
		t.Fatal(err)
	}

	mgr := NewManager(root, "https://code.global/{{projectId}}/{{filename}}")
	list, err := mgr.ListProjects()
	if err != nil {
		t.Fatalf("ListProjects: %v", err)
	}
	if len(list) != 1 || list[0].ID != "ValidGame" {
		t.Fatalf("expected only ValidGame, got %+v", list)
	}
	if list[0].EffectiveCodeServerURLTemplate != "https://code.global/{{projectId}}/{{filename}}" {
		t.Fatalf("expected fallback code server template, got %q", list[0].EffectiveCodeServerURLTemplate)
	}

	meta := DefaultMeta()
	meta.DisplayName = "Aventurien"
	meta.ExternalEditors.PluginCodeURLTemplate = "https://code.proj/{{filename}}"
	if _, err := SaveMeta(p1, meta); err != nil {
		t.Fatalf("SaveMeta: %v", err)
	}
	loaded, exists, err := LoadMeta(p1)
	if err != nil || !exists || loaded.DisplayName != "Aventurien" {
		t.Fatalf("LoadMeta mismatch: exists=%v err=%v meta=%+v", exists, err, loaded)
	}
}

func TestWriteDataFileNormalizes(t *testing.T) {
	root := t.TempDir()
	p := filepath.Join(root, "Game")
	if err := os.MkdirAll(filepath.Join(p, "data"), 0o755); err != nil {
		t.Fatal(err)
	}
	_ = os.WriteFile(filepath.Join(p, "Game.rpgproject"), []byte("RPGMV 1.6.3"), 0o644)
	_ = os.WriteFile(filepath.Join(p, "data", "System.json"), []byte(`{"gameTitle":"G"}`), 0o644)

	mgr := NewManager(root, "")
	written, err := mgr.WriteDataFile("Game", "Actors.json", []byte("[\n  null,\n  { \"id\": 1, \"note\": \"<HP+10>\" }\n]\n"))
	if err != nil {
		t.Fatalf("WriteDataFile: %v", err)
	}
	want := "[\nnull,\n{\"id\":1,\"note\":\"<HP+10>\"}\n]"
	if string(written) != want {
		t.Fatalf("unexpected normalized output:\ngot:  %q\nwant: %q", string(written), want)
	}
}
