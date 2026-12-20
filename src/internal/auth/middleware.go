package auth

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"

	"mvweb/internal/db"
)

type ctxKey string

const (
	ctxUserKey          ctxKey = "mvweb_user"
	ctxTokenHashKey     ctxKey = "mvweb_token_hash"
	ctxEffectiveRoleKey ctxKey = "mvweb_effective_role"
)

// UserFromContext returns the authenticated user stored in ctx, or nil.
func UserFromContext(ctx context.Context) *db.User {
	u, _ := ctx.Value(ctxUserKey).(*db.User)
	return u
}

// TokenHashFromContext returns the hashed session token stored in ctx.
func TokenHashFromContext(ctx context.Context) string {
	h, _ := ctx.Value(ctxTokenHashKey).(string)
	return h
}

// EffectiveRoleFromContext returns the effective project role stored in ctx.
func EffectiveRoleFromContext(ctx context.Context) string {
	r, _ := ctx.Value(ctxEffectiveRoleKey).(string)
	return r
}

// RoleRank maps roles to a numeric privilege rank for comparison.
func RoleRank(role string) int {
	switch role {
	case db.RoleAdmin:
		return 3
	case db.RoleEditor:
		return 2
	case db.RoleViewer:
		return 1
	default:
		return 0
	}
}

// EffectiveProjectRole resolves a user's effective role on projectID.
// Global admins always get 'admin'. Other users must have a project_permissions row.
// A role_override can restrict an editor to viewer, but never escalate a viewer to editor.
func EffectiveProjectRole(ctx context.Context, store *db.Store, user *db.User, projectID string) (string, error) {
	if user == nil {
		return "", nil
	}
	if user.Role == db.RoleAdmin {
		return db.RoleAdmin, nil
	}
	perm, err := store.GetUserProjectPermission(ctx, user.ID, projectID)
	if err != nil {
		if errors.Is(err, db.ErrNotFound) {
			return "", nil
		}
		return "", err
	}
	effective := user.Role
	if perm.RoleOverride != "" && RoleRank(perm.RoleOverride) < RoleRank(effective) {
		effective = perm.RoleOverride
	}
	return effective, nil
}

// EffectiveRoleFromMap computes the effective project role using a preloaded map.
func EffectiveRoleFromMap(user *db.User, perms map[string]string, projectID string) string {
	if user == nil {
		return ""
	}
	if user.Role == db.RoleAdmin {
		return db.RoleAdmin
	}
	override, ok := perms[projectID]
	if !ok {
		return ""
	}
	effective := user.Role
	if override != "" && RoleRank(override) < RoleRank(effective) {
		effective = override
	}
	return effective
}

// Middleware encapsulates auth and RBAC HTTP middlewares.
type Middleware struct {
	Store *db.Store
}

// Authenticate reads the session cookie and attaches the user (if valid) to context.
func (m *Middleware) Authenticate(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		c, err := r.Cookie(SessionCookieName)
		if err != nil || c.Value == "" {
			next.ServeHTTP(w, r)
			return
		}
		tokenHash := HashToken(c.Value)
		sess, user, err := m.Store.GetSessionWithUserByTokenHash(r.Context(), tokenHash)
		if err != nil {
			next.ServeHTTP(w, r)
			return
		}
		// Avoid writing on every asset request: touch at most every 5 minutes.
		if time.Since(sess.LastSeenAt) > 5*time.Minute {
			_ = m.Store.TouchSession(r.Context(), tokenHash)
		}
		ctx := context.WithValue(r.Context(), ctxUserKey, user)
		ctx = context.WithValue(ctx, ctxTokenHashKey, tokenHash)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

// RequireAuth ensures a valid authenticated user is present in the request context.
func (m *Middleware) RequireAuth(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if UserFromContext(r.Context()) == nil {
			writeAuthError(w, http.StatusUnauthorized, "unauthorized", "Authentication required")
			return
		}
		next.ServeHTTP(w, r)
	})
}

// RequireRole ensures the authenticated user has one of the specified global roles.
func (m *Middleware) RequireRole(roles ...string) func(http.Handler) http.Handler {
	allowed := make(map[string]bool, len(roles))
	for _, role := range roles {
		allowed[role] = true
	}
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			u := UserFromContext(r.Context())
			if u == nil {
				writeAuthError(w, http.StatusUnauthorized, "unauthorized", "Authentication required")
				return
			}
			if !allowed[u.Role] {
				writeAuthError(w, http.StatusForbidden, "forbidden", "Insufficient permissions")
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

// RequireProjectAccess verifies the authenticated user has at least minRole on chi URL param "projectId".
func (m *Middleware) RequireProjectAccess(minRole string) func(http.Handler) http.Handler {
	minRank := RoleRank(minRole)
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			u := UserFromContext(r.Context())
			if u == nil {
				writeAuthError(w, http.StatusUnauthorized, "unauthorized", "Authentication required")
				return
			}
			projectID := chi.URLParam(r, "projectId")
			if projectID == "" {
				writeAuthError(w, http.StatusBadRequest, "invalid_project", "Missing project ID")
				return
			}
			eff, err := EffectiveProjectRole(r.Context(), m.Store, u, projectID)
			if err != nil {
				writeAuthError(w, http.StatusInternalServerError, "internal_error", "Failed to verify permissions")
				return
			}
			if RoleRank(eff) < minRank {
				writeAuthError(w, http.StatusForbidden, "forbidden", "Insufficient project permissions")
				return
			}
			ctx := context.WithValue(r.Context(), ctxEffectiveRoleKey, eff)
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

// RequireCSRFHeader enforces X-Requested-With: mvweb on mutating HTTP methods.
func RequireCSRFHeader(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.Method {
		case http.MethodPost, http.MethodPut, http.MethodPatch, http.MethodDelete:
			if r.Header.Get(CSRFHeaderName) != CSRFHeaderValue {
				writeAuthError(w, http.StatusForbidden, "csrf_failed", "Missing or invalid X-Requested-With header")
				return
			}
		}
		next.ServeHTTP(w, r)
	})
}

func writeAuthError(w http.ResponseWriter, status int, code, message string) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]any{
		"error": map[string]string{
			"code":    code,
			"message": message,
		},
	})
}
