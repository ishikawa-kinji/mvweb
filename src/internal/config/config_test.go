package config

import (
	"os"
	"path/filepath"
	"testing"
)

func TestLoadPrecedence(t *testing.T) {
	tmp := t.TempDir()
	cfgFile := filepath.Join(tmp, "config.json")
	content := `{
		"addr": ":9001",
		"projectsDir": "` + filepath.ToSlash(filepath.Join(tmp, "file-projects")) + `",
		"dbPath": "` + filepath.ToSlash(filepath.Join(tmp, "file.db")) + `",
		"sessionTTLHours": 24,
		"cookieSecure": true,
		"codeServerUrlTemplate": "https://code.file/{{filename}}"
	}`
	if err := os.WriteFile(cfgFile, []byte(content), 0o600); err != nil {
		t.Fatalf("write config file: %v", err)
	}

	t.Setenv("MVWEB_ADDR", ":9002")
	t.Setenv("MVWEB_COOKIE_SECURE", "false")
	t.Setenv("MVWEB_SESSION_TTL_HOURS", "48")

	cfg, err := Load([]string{"-config", cfgFile, "-addr", ":9003"})
	if err != nil {
		t.Fatalf("Load failed: %v", err)
	}

	if cfg.Addr != ":9003" {
		t.Fatalf("expected flag addr :9003, got %s", cfg.Addr)
	}
	if cfg.CookieSecure {
		t.Fatalf("expected env cookieSecure false, got true")
	}
	if cfg.SessionTTLHours != 48 {
		t.Fatalf("expected env ttl 48, got %d", cfg.SessionTTLHours)
	}
	if cfg.CodeServerURLTemplate != "https://code.file/{{filename}}" {
		t.Fatalf("expected file codeServerUrlTemplate, got %s", cfg.CodeServerURLTemplate)
	}
	if !filepath.IsAbs(cfg.ProjectsDir) {
		t.Fatalf("expected absolute ProjectsDir, got %s", cfg.ProjectsDir)
	}
}
