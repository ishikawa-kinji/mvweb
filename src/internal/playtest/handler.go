package playtest

import (
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"github.com/go-chi/chi/v5"

	"mvweb/internal/projects"
)

var blockedExactFiles = map[string]bool{
	"mvweb.json":      true,
	"game.rpgproject": true,
	"package.json":    true,
}

// Handler serves RPG Maker MV playtest files behind auth/RBAC middleware.
type Handler struct {
	Projects *projects.Manager
}

// RedirectTrailingSlash redirects /play/{projectId} to /play/{projectId}/
// so relative asset URLs in index.html resolve properly.
func (h *Handler) RedirectTrailingSlash(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	if err := projects.ValidateProjectID(projectID); err != nil {
		http.NotFound(w, r)
		return
	}
	target := "/play/" + projectID + "/"
	if r.URL.RawQuery != "" {
		target += "?" + r.URL.RawQuery
	}
	http.Redirect(w, r, target, http.StatusFound)
}

// ServeFile serves a single asset inside /play/{projectId}/*.
func (h *Handler) ServeFile(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	root, err := h.Projects.ProjectRoot(projectID)
	if err != nil {
		if errors.Is(err, projects.ErrNotFound) || errors.Is(err, projects.ErrInvalidProjectID) {
			http.NotFound(w, r)
			return
		}
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}

	prefix := "/play/" + projectID + "/"
	rel := strings.TrimPrefix(r.URL.Path, prefix)
	if rel == "" || strings.HasSuffix(rel, "/") {
		rel = rel + "index.html"
	}

	normalized := strings.ReplaceAll(rel, `\`, "/")
	segments := strings.Split(normalized, "/")
	for _, seg := range segments {
		if strings.HasPrefix(seg, ".") {
			http.NotFound(w, r)
			return
		}
	}

	cleanLower := strings.ToLower(strings.TrimPrefix(normalized, "./"))
	if blockedExactFiles[cleanLower] {
		http.NotFound(w, r)
		return
	}

	target, err := projects.SafeJoin(root, filepath.FromSlash(normalized))
	if err != nil {
		http.NotFound(w, r)
		return
	}

	fi, err := os.Stat(target)
	if err != nil || !fi.Mode().IsRegular() {
		http.NotFound(w, r)
		return
	}

	w.Header().Set("Cache-Control", "no-cache")
	http.ServeFile(w, r, target)
}
