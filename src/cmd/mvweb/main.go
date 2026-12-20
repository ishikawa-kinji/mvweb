package main

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"flag"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"mvweb/internal/api"
	"mvweb/internal/auth"
	"mvweb/internal/config"
	"mvweb/internal/db"
	"mvweb/internal/projects"
	"mvweb/internal/webui"
)

func main() {
	if len(os.Args) > 1 {
		switch os.Args[1] {
		case "serve":
			runServe(os.Args[2:])
			return
		case "admin-init":
			runAdminInit(os.Args[2:])
			return
		case "version", "-v", "--version":
			fmt.Println("mvweb " + api.Version)
			return
		case "help", "-h", "--help":
			printUsage()
			return
		}
		// If the first argument starts with "-", treat as flags for `serve`.
		if !strings.HasPrefix(os.Args[1], "-") {
			fmt.Fprintf(os.Stderr, "Unknown subcommand: %s\n\n", os.Args[1])
			printUsage()
			os.Exit(1)
		}
	}
	runServe(os.Args[1:])
}

func printUsage() {
	fmt.Println("mvweb - Self-Hosted RPG Maker MV Web Editor")
	fmt.Println("")
	fmt.Println("Usage:")
	fmt.Println("  mvweb [serve] [flags]        Start the HTTP server (default)")
	fmt.Println("  mvweb admin-init [flags]     Create or reset the initial admin account")
	fmt.Println("  mvweb version                Print the mvweb version")
}

func runServe(args []string) {
	cfg, err := config.Load(args)
	if err != nil {
		log.Fatalf("configuration error: %v", err)
	}

	ctx, cancel := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer cancel()

	store, err := db.Open(ctx, cfg.DBPath)
	if err != nil {
		log.Fatalf("database init failed: %v", err)
	}
	defer store.Close()

	if err := ensureSessionSecret(ctx, store, cfg.SessionSecret); err != nil {
		log.Fatalf("session secret init failed: %v", err)
	}

	if err := maybeBootstrapAdmin(ctx, store, cfg); err != nil {
		log.Fatalf("bootstrap admin failed: %v", err)
	}

	spaFS, err := webui.FS()
	if err != nil {
		log.Fatalf("embedded frontend init failed: %v", err)
	}

	projMgr := projects.NewManager(cfg.ProjectsDir, cfg.CodeServerURLTemplate)
	srv := api.NewServer(cfg, store, projMgr, spaFS)
	defer srv.Close()
	if err := srv.StartBackground(ctx); err != nil {
		log.Printf("file watcher init warning: %v", err)
	}

	httpServer := &http.Server{
		Addr:              cfg.Addr,
		Handler:           srv.Router(),
		ReadHeaderTimeout: 10 * time.Second,
	}

	// Periodic cleanup of expired sessions.
	go func() {
		ticker := time.NewTicker(1 * time.Hour)
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				_, _ = store.DeleteExpiredSessions(ctx)
			}
		}
	}()

	errCh := make(chan error, 1)
	go func() {
		log.Printf("mvweb listening on %s (projects: %s, db: %s)", cfg.Addr, cfg.ProjectsDir, cfg.DBPath)
		errCh <- httpServer.ListenAndServe()
	}()

	select {
	case err := <-errCh:
		if err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("server error: %v", err)
		}
	case <-ctx.Done():
		log.Printf("shutting down gracefully...")
		shutdownCtx, shutdownCancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer shutdownCancel()
		if err := httpServer.Shutdown(shutdownCtx); err != nil {
			log.Printf("shutdown error: %v", err)
		}
	}
}

func runAdminInit(args []string) {
	fs := flag.NewFlagSet("admin-init", flag.ExitOnError)
	dbPath := fs.String("db", envOrDefault("MVWEB_DB_PATH", "./mvweb.db"), "Path to SQLite database file")
	username := fs.String("username", "", "Admin username (required)")
	password := fs.String("password", "", "Admin password (min 8 chars, required)")
	displayName := fs.String("display-name", "Administrator", "Display name")
	email := fs.String("email", "", "Email address")
	reset := fs.Bool("reset", false, "Reset password and promote to admin if user already exists")
	_ = fs.Parse(args)

	if strings.TrimSpace(*username) == "" {
		log.Fatal("--username is required")
	}
	if len(*password) < 8 {
		log.Fatal("--password must be at least 8 characters long")
	}

	ctx := context.Background()
	store, err := db.Open(ctx, *dbPath)
	if err != nil {
		log.Fatalf("open db: %v", err)
	}
	defer store.Close()

	hash, err := auth.HashPassword(*password)
	if err != nil {
		log.Fatalf("hash password: %v", err)
	}

	existing, err := store.GetUserByUsername(ctx, *username)
	if err == nil {
		if !*reset {
			log.Fatalf("user %q already exists (use --reset to update password/role)", *username)
		}
		if err := store.UpdateUserPassword(ctx, existing.ID, hash); err != nil {
			log.Fatalf("update password: %v", err)
		}
		if _, err := store.UpdateUser(ctx, existing.ID, db.UpdateUserParams{
			DisplayName: existing.DisplayName,
			Email:       existing.Email,
			Role:        db.RoleAdmin,
			IsActive:    true,
		}); err != nil {
			log.Fatalf("promote user: %v", err)
		}
		_ = store.DeleteSessionsByUserID(ctx, existing.ID)
		log.Printf("admin user %q updated successfully", *username)
		return
	}
	if !errors.Is(err, db.ErrNotFound) {
		log.Fatalf("lookup user: %v", err)
	}

	u, err := store.CreateUser(ctx, db.CreateUserParams{
		Username:     *username,
		DisplayName:  *displayName,
		Email:        *email,
		PasswordHash: hash,
		Role:         db.RoleAdmin,
		IsActive:     true,
	})
	if err != nil {
		log.Fatalf("create admin user: %v", err)
	}
	log.Printf("created admin user %q (id=%d)", u.Username, u.ID)
}

func ensureSessionSecret(ctx context.Context, store *db.Store, fromConfig string) error {
	if strings.TrimSpace(fromConfig) != "" {
		return nil
	}
	_, err := store.GetSetting(ctx, "session_secret")
	if err == nil {
		return nil
	}
	if !errors.Is(err, db.ErrNotFound) {
		return err
	}
	buf := make([]byte, 32)
	if _, err := rand.Read(buf); err != nil {
		return err
	}
	return store.SetSetting(ctx, "session_secret", hex.EncodeToString(buf))
}

func maybeBootstrapAdmin(ctx context.Context, store *db.Store, cfg config.Config) error {
	if cfg.BootstrapAdminUser == "" || cfg.BootstrapAdminPassword == "" {
		return nil
	}
	count, err := store.CountActiveAdmins(ctx)
	if err != nil {
		return err
	}
	if count > 0 {
		return nil
	}
	if len(cfg.BootstrapAdminPassword) < 8 {
		return errors.New("MVWEB_BOOTSTRAP_ADMIN_PASSWORD must be at least 8 characters long")
	}
	hash, err := auth.HashPassword(cfg.BootstrapAdminPassword)
	if err != nil {
		return err
	}
	u, err := store.CreateUser(ctx, db.CreateUserParams{
		Username:     cfg.BootstrapAdminUser,
		DisplayName:  cfg.BootstrapAdminUser,
		PasswordHash: hash,
		Role:         db.RoleAdmin,
		IsActive:     true,
	})
	if err != nil {
		return err
	}
	log.Printf("bootstrapped initial admin user %q (id=%d)", u.Username, u.ID)
	return nil
}

func envOrDefault(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
