package config

import (
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
)

// Config holds runtime configuration for the mvweb server.
type Config struct {
	Addr                   string `json:"addr"`
	ProjectsDir            string `json:"projectsDir"`
	DBPath                 string `json:"dbPath"`
	SessionSecret          string `json:"sessionSecret"`
	SessionTTLHours        int    `json:"sessionTTLHours"`
	CookieSecure           bool   `json:"cookieSecure"`
	CodeServerURLTemplate  string `json:"codeServerUrlTemplate"`
	BootstrapAdminUser     string `json:"bootstrapAdminUser"`
	BootstrapAdminPassword string `json:"bootstrapAdminPassword"`
}

// Defaults returns a Config populated with default values.
func Defaults() Config {
	return Config{
		Addr:            ":8080",
		ProjectsDir:     "../projects",
		DBPath:          "./mvweb.db",
		SessionTTLHours: 168,
		CookieSecure:    false,
	}
}

// Load parses configuration with precedence:
// CLI flags > Environment variables > optional JSON config file (-config) > Defaults.
func Load(args []string) (Config, error) {
	fs := flag.NewFlagSet("serve", flag.ContinueOnError)

	configFile := fs.String("config", "", "Path to optional JSON configuration file")
	addrFlag := fs.String("addr", "", "HTTP listen address (env: MVWEB_ADDR)")
	projectsDirFlag := fs.String("projects-dir", "", "Path to RPG Maker MV projects directory (env: MVWEB_PROJECTS_DIR)")
	dbPathFlag := fs.String("db", "", "Path to SQLite database file (env: MVWEB_DB_PATH)")
	cookieSecureFlag := fs.String("cookie-secure", "", "Set Secure flag on session cookies: true/false (env: MVWEB_COOKIE_SECURE)")
	codeServerFlag := fs.String("code-server-url-template", "", "Optional code-server URL template (env: MVWEB_CODE_SERVER_URL_TEMPLATE)")
	ttlFlag := fs.Int("session-ttl-hours", 0, "Session lifetime in hours (env: MVWEB_SESSION_TTL_HOURS)")

	if err := fs.Parse(args); err != nil {
		return Config{}, err
	}

	cfg := Defaults()

	// 1. Optional JSON config file
	cfgPath := *configFile
	if cfgPath == "" {
		cfgPath = os.Getenv("MVWEB_CONFIG")
	}
	if cfgPath != "" {
		if err := loadJSONFile(cfgPath, &cfg); err != nil {
			return Config{}, fmt.Errorf("load config file %q: %w", cfgPath, err)
		}
	}

	// 2. Environment variables
	if v := os.Getenv("MVWEB_ADDR"); v != "" {
		cfg.Addr = v
	}
	if v := os.Getenv("MVWEB_PROJECTS_DIR"); v != "" {
		cfg.ProjectsDir = v
	}
	if v := os.Getenv("MVWEB_DB_PATH"); v != "" {
		cfg.DBPath = v
	}
	if v := os.Getenv("MVWEB_SESSION_SECRET"); v != "" {
		cfg.SessionSecret = v
	}
	if v := os.Getenv("MVWEB_SESSION_TTL_HOURS"); v != "" {
		n, err := strconv.Atoi(v)
		if err != nil || n <= 0 {
			return Config{}, fmt.Errorf("invalid MVWEB_SESSION_TTL_HOURS %q", v)
		}
		cfg.SessionTTLHours = n
	}
	if v := os.Getenv("MVWEB_COOKIE_SECURE"); v != "" {
		b, err := strconv.ParseBool(v)
		if err != nil {
			return Config{}, fmt.Errorf("invalid MVWEB_COOKIE_SECURE %q", v)
		}
		cfg.CookieSecure = b
	}
	if v := os.Getenv("MVWEB_CODE_SERVER_URL_TEMPLATE"); v != "" {
		cfg.CodeServerURLTemplate = v
	}
	if v := os.Getenv("MVWEB_BOOTSTRAP_ADMIN_USER"); v != "" {
		cfg.BootstrapAdminUser = v
	}
	if v := os.Getenv("MVWEB_BOOTSTRAP_ADMIN_PASSWORD"); v != "" {
		cfg.BootstrapAdminPassword = v
	}

	// 3. CLI flags (highest precedence)
	setFlags := make(map[string]bool)
	fs.Visit(func(f *flag.Flag) {
		setFlags[f.Name] = true
	})

	if setFlags["addr"] {
		cfg.Addr = *addrFlag
	}
	if setFlags["projects-dir"] {
		cfg.ProjectsDir = *projectsDirFlag
	}
	if setFlags["db"] {
		cfg.DBPath = *dbPathFlag
	}
	if setFlags["cookie-secure"] {
		b, err := strconv.ParseBool(strings.TrimSpace(*cookieSecureFlag))
		if err != nil {
			return Config{}, fmt.Errorf("invalid -cookie-secure %q", *cookieSecureFlag)
		}
		cfg.CookieSecure = b
	}
	if setFlags["code-server-url-template"] {
		cfg.CodeServerURLTemplate = *codeServerFlag
	}
	if setFlags["session-ttl-hours"] {
		if *ttlFlag <= 0 {
			return Config{}, fmt.Errorf("invalid -session-ttl-hours %d", *ttlFlag)
		}
		cfg.SessionTTLHours = *ttlFlag
	}

	if cfg.SessionTTLHours <= 0 {
		cfg.SessionTTLHours = 168
	}

	absProjects, err := filepath.Abs(cfg.ProjectsDir)
	if err != nil {
		return Config{}, fmt.Errorf("resolve projects dir %q: %w", cfg.ProjectsDir, err)
	}
	cfg.ProjectsDir = absProjects

	absDB, err := filepath.Abs(cfg.DBPath)
	if err != nil {
		return Config{}, fmt.Errorf("resolve db path %q: %w", cfg.DBPath, err)
	}
	cfg.DBPath = absDB

	return cfg, nil
}

func loadJSONFile(path string, cfg *Config) error {
	data, err := os.ReadFile(path)
	if err != nil {
		return err
	}
	if err := json.Unmarshal(data, cfg); err != nil {
		return err
	}
	return nil
}
