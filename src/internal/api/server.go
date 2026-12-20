package api

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"io/fs"
	"net/http"
	"path"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"

	"mvweb/internal/auth"
	"mvweb/internal/collab"
	"mvweb/internal/config"
	"mvweb/internal/db"
	"mvweb/internal/gitops"
	"mvweb/internal/playtest"
	"mvweb/internal/projects"
	"mvweb/internal/watcher"
)

// Version is the current semantic release version of mvweb.
// Overridden at build time via -ldflags "-X mvweb/internal/api.Version=<version>".
var Version = "1.0.0"

const (
	maxAuthBodySize = 1 << 20  // 1 MiB
	maxDataBodySize = 16 << 20 // 16 MiB
)

// Server wires all HTTP routes, middlewares, WebSocket hub, watcher, and services together.
type Server struct {
	cfg        config.Config
	store      *db.Store
	projects   *projects.Manager
	authMW     *auth.Middleware
	play       *playtest.Handler
	spaFS      fs.FS
	hub        *collab.Hub
	autoCommit *collab.AutoCommitter
	watcher    *watcher.Watcher
}

// NewServer constructs a configured Server instance.
func NewServer(cfg config.Config, store *db.Store, proj *projects.Manager, spaFS fs.FS) *Server {
	s := &Server{
		cfg:      cfg,
		store:    store,
		projects: proj,
		authMW:   &auth.Middleware{Store: store},
		play:     &playtest.Handler{Projects: proj},
		spaFS:    spaFS,
	}
	s.hub = collab.NewHub(s.onProjectEmpty)
	s.autoCommit = collab.NewAutoCommitter(proj, func(projectID string, res *gitops.CommitResult, _ []string) {
		if res != nil && s.hub != nil {
			s.hub.NotifyAutoCommit(projectID, res.Hash, res.Message)
		}
	})
	if w, err := watcher.New(proj, func(projectID string, relPaths []string) {
		if s.hub != nil {
			s.hub.NotifyExternalChange(projectID, relPaths)
		}
	}); err == nil {
		s.watcher = w
	}
	return s
}

// StartBackground launches the fsnotify file watcher until ctx is cancelled.
func (s *Server) StartBackground(ctx context.Context) error {
	if s.watcher != nil {
		return s.watcher.Start(ctx)
	}
	return nil
}

// Close shuts down WebSocket connections, auto-commit timers, and the file watcher.
func (s *Server) Close() {
	if s.autoCommit != nil {
		s.autoCommit.Close()
	}
	if s.watcher != nil {
		_ = s.watcher.Close()
	}
	if s.hub != nil {
		s.hub.Close()
	}
}

// Router builds the chi HTTP handler tree.
func (s *Server) Router() http.Handler {
	r := chi.NewRouter()
	r.Use(middleware.RealIP)
	r.Use(middleware.Recoverer)
	r.Use(middleware.Compress(5))
	r.Use(securityHeaders)
	r.Use(s.authMW.Authenticate)

	// REST API v1
	r.Route("/api/v1", func(r chi.Router) {
		r.Use(auth.RequireCSRFHeader)

		r.Get("/health", func(w http.ResponseWriter, r *http.Request) {
			writeJSON(w, http.StatusOK, map[string]string{"status": "ok", "version": Version})
		})

		// Auth routes
		r.Post("/auth/login", s.handleLogin)
		r.Group(func(r chi.Router) {
			r.Use(s.authMW.RequireAuth)
			r.Post("/auth/logout", s.handleLogout)
			r.Get("/auth/me", s.handleMe)
			r.Post("/auth/password", s.handleChangeOwnPassword)
		})

		// Project routes (behind auth + per-project RBAC)
		r.Group(func(r chi.Router) {
			r.Use(s.authMW.RequireAuth)

			r.Get("/projects", s.handleListProjects)

			r.Route("/projects/{projectId}", func(r chi.Router) {
				r.With(s.authMW.RequireProjectAccess(db.RoleViewer)).Get("/", s.handleGetProject)
				r.With(s.authMW.RequireProjectAccess(db.RoleEditor)).Put("/meta", s.handleSaveProjectMeta)

				r.With(s.authMW.RequireProjectAccess(db.RoleViewer)).Get("/data", s.handleListDataFiles)
				r.With(s.authMW.RequireProjectAccess(db.RoleViewer)).Get("/data/{filename}", s.handleReadDataFile)
				r.With(s.authMW.RequireProjectAccess(db.RoleEditor)).Put("/data/{filename}", s.handleWriteDataFile)
				r.With(s.authMW.RequireProjectAccess(db.RoleEditor)).Delete("/data/{filename}", s.handleDeleteDataFile)

				r.With(s.authMW.RequireProjectAccess(db.RoleViewer)).Get("/assets/img/{category}", s.handleListImageAssets)
				r.With(s.authMW.RequireProjectAccess(db.RoleViewer)).Get("/assets/img/{category}/{filename}", s.handleServeImageAsset)
				r.With(s.authMW.RequireProjectAccess(db.RoleEditor)).Post("/assets/img/{category}", s.handleUploadImageAsset)
				r.With(s.authMW.RequireProjectAccess(db.RoleEditor)).Delete("/assets/img/{category}/{filename}", s.handleDeleteImageAsset)
				r.With(s.authMW.RequireProjectAccess(db.RoleViewer)).Get("/assets/audio/{category}", s.handleListAudioAssets)
				r.With(s.authMW.RequireProjectAccess(db.RoleViewer)).Get("/assets/audio/{category}/{filename}", s.handleServeAudioAsset)
				r.With(s.authMW.RequireProjectAccess(db.RoleEditor)).Post("/assets/audio/{category}", s.handleUploadAudioAsset)
				r.With(s.authMW.RequireProjectAccess(db.RoleEditor)).Delete("/assets/audio/{category}/{filename}", s.handleDeleteAudioAsset)
				r.With(s.authMW.RequireProjectAccess(db.RoleViewer)).Get("/assets/references", s.handleAssetReferences)

				r.With(s.authMW.RequireProjectAccess(db.RoleViewer)).Get("/plugins", s.handleListPlugins)
				r.With(s.authMW.RequireProjectAccess(db.RoleEditor)).Put("/plugins", s.handleSavePlugins)
				r.With(s.authMW.RequireProjectAccess(db.RoleEditor)).Post("/plugins/upload", s.handleUploadPlugin)
				r.With(s.authMW.RequireProjectAccess(db.RoleEditor)).Delete("/plugins/files/{filename}", s.handleDeletePluginFile)

				r.With(s.authMW.RequireProjectAccess(db.RoleViewer)).Get("/git/status", s.handleGitStatus)
				r.With(s.authMW.RequireProjectAccess(db.RoleViewer)).Get("/git/diff", s.handleGitDiff)
				r.With(s.authMW.RequireProjectAccess(db.RoleViewer)).Get("/git/history", s.handleGitHistory)
				r.With(s.authMW.RequireProjectAccess(db.RoleViewer)).Get("/git/commits/{hash}", s.handleGitCommitDetail)
				r.With(s.authMW.RequireProjectAccess(db.RoleViewer)).Get("/git/autocommit", s.handleAutoCommitStatus)
				r.With(s.authMW.RequireProjectAccess(db.RoleEditor)).Post("/git/autocommit/flush", s.handleAutoCommitFlush)
				r.With(s.authMW.RequireProjectAccess(db.RoleEditor)).Post("/git/commit", s.handleGitCommit)
				r.With(s.authMW.RequireRole(db.RoleAdmin)).Post("/git/pull", s.handleGitPull)
				r.With(s.authMW.RequireRole(db.RoleAdmin)).Post("/git/push", s.handleGitPush)
				r.With(s.authMW.RequireRole(db.RoleAdmin)).Post("/git/rollback/file", s.handleGitRollbackFile)
				r.With(s.authMW.RequireRole(db.RoleAdmin)).Post("/git/rollback/project", s.handleGitRollbackProject)

				r.With(s.authMW.RequireProjectAccess(db.RoleViewer)).Get("/ws", s.handleProjectWS)
			})
		})

		// Admin routes
		r.Route("/admin", func(r chi.Router) {
			r.Use(s.authMW.RequireAuth)
			r.Use(s.authMW.RequireRole(db.RoleAdmin))

			r.Get("/users", s.handleAdminListUsers)
			r.Post("/users", s.handleAdminCreateUser)
			r.Patch("/users/{id}", s.handleAdminUpdateUser)
			r.Post("/users/{id}/password", s.handleAdminResetPassword)
			r.Delete("/users/{id}", s.handleAdminDeleteUser)
			r.Get("/users/{id}/permissions", s.handleAdminGetPermissions)
			r.Put("/users/{id}/permissions", s.handleAdminSetPermissions)
		})
	})

	// Playtest hosting (auth + viewer access required)
	r.Group(func(r chi.Router) {
		r.Use(s.authMW.RequireAuth)
		r.With(s.authMW.RequireProjectAccess(db.RoleViewer)).Get("/play/{projectId}", s.play.RedirectTrailingSlash)
		r.With(s.authMW.RequireProjectAccess(db.RoleViewer)).Get("/play/{projectId}/*", s.play.ServeFile)
	})

	// Embedded SPA static files + index.html fallback
	if s.spaFS != nil {
		r.Get("/*", s.handleSPA)
	}

	return r
}

func (s *Server) handleSPA(w http.ResponseWriter, r *http.Request) {
	if strings.HasPrefix(r.URL.Path, "/api/") || strings.HasPrefix(r.URL.Path, "/play/") {
		writeError(w, http.StatusNotFound, "not_found", "Resource not found")
		return
	}

	clean := strings.TrimPrefix(path.Clean("/"+r.URL.Path), "/")
	if clean != "" {
		if f, err := s.spaFS.Open(clean); err == nil {
			fi, statErr := f.Stat()
			_ = f.Close()
			if statErr == nil && !fi.IsDir() {
				http.FileServer(http.FS(s.spaFS)).ServeHTTP(w, r)
				return
			}
		}
	}

	indexBytes, err := fs.ReadFile(s.spaFS, "index.html")
	if err != nil {
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte("mvweb frontend is not built yet. Run `bun run build` in src/web/."))
		return
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Header().Set("Cache-Control", "no-cache")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(indexBytes)
}

func securityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Referrer-Policy", "same-origin")
		// Allow framing from same origin (needed for embedded Playtest iframe).
		w.Header().Set("X-Frame-Options", "SAMEORIGIN")
		next.ServeHTTP(w, r)
	})
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	enc := json.NewEncoder(w)
	enc.SetEscapeHTML(false)
	_ = enc.Encode(payload)
}

func writeError(w http.ResponseWriter, status int, code, message string) {
	writeJSON(w, status, map[string]any{
		"error": map[string]string{
			"code":    code,
			"message": message,
		},
	})
}

func decodeJSON(w http.ResponseWriter, r *http.Request, maxBytes int64, dst any) error {
	r.Body = http.MaxBytesReader(w, r.Body, maxBytes)
	dec := json.NewDecoder(r.Body)
	if err := dec.Decode(dst); err != nil {
		return err
	}
	if err := dec.Decode(&struct{}{}); err != io.EOF {
		return errors.New("request body must contain a single JSON object")
	}
	return nil
}

func (s *Server) sessionExpiry() time.Time {
	return time.Now().UTC().Add(time.Duration(s.cfg.SessionTTLHours) * time.Hour)
}
