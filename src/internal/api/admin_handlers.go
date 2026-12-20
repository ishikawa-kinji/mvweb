package api

import (
	"errors"
	"net/http"
	"strconv"
	"strings"

	"github.com/go-chi/chi/v5"

	"mvweb/internal/auth"
	"mvweb/internal/db"
	"mvweb/internal/projects"
)

func (s *Server) handleAdminListUsers(w http.ResponseWriter, r *http.Request) {
	users, err := s.store.ListUsers(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Failed to list users")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"users": users})
}

func (s *Server) handleAdminCreateUser(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Username    string `json:"username"`
		DisplayName string `json:"displayName"`
		Email       string `json:"email"`
		Password    string `json:"password"`
		Role        string `json:"role"`
		IsActive    *bool  `json:"isActive"`
	}
	if err := decodeJSON(w, r, maxAuthBodySize, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_request", "Invalid user payload")
		return
	}
	username := strings.TrimSpace(req.Username)
	if username == "" {
		writeError(w, http.StatusBadRequest, "invalid_request", "Username is required")
		return
	}
	if len(req.Password) < 8 {
		writeError(w, http.StatusBadRequest, "weak_password", "Password must be at least 8 characters long")
		return
	}
	if !db.IsValidRole(req.Role) {
		writeError(w, http.StatusBadRequest, "invalid_role", "Role must be admin, editor, or viewer")
		return
	}
	isActive := true
	if req.IsActive != nil {
		isActive = *req.IsActive
	}

	hash, err := auth.HashPassword(req.Password)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Failed to hash password")
		return
	}
	u, err := s.store.CreateUser(r.Context(), db.CreateUserParams{
		Username:     username,
		DisplayName:  req.DisplayName,
		Email:        req.Email,
		PasswordHash: hash,
		Role:         req.Role,
		IsActive:     isActive,
	})
	if err != nil {
		if errors.Is(err, db.ErrConflict) {
			writeError(w, http.StatusConflict, "username_exists", "Username already exists")
			return
		}
		writeError(w, http.StatusInternalServerError, "internal_error", "Failed to create user")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"user": u})
}

func (s *Server) handleAdminUpdateUser(w http.ResponseWriter, r *http.Request) {
	id, err := parseUserID(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_id", "Invalid user ID")
		return
	}
	existing, err := s.store.GetUserByID(r.Context(), id)
	if err != nil {
		handleDBErr(w, err)
		return
	}

	var req struct {
		DisplayName *string `json:"displayName"`
		Email       *string `json:"email"`
		Role        *string `json:"role"`
		IsActive    *bool   `json:"isActive"`
	}
	if err := decodeJSON(w, r, maxAuthBodySize, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_request", "Invalid update payload")
		return
	}

	params := db.UpdateUserParams{
		DisplayName: existing.DisplayName,
		Email:       existing.Email,
		Role:        existing.Role,
		IsActive:    existing.IsActive,
	}
	if req.DisplayName != nil {
		params.DisplayName = *req.DisplayName
	}
	if req.Email != nil {
		params.Email = *req.Email
	}
	if req.Role != nil {
		if !db.IsValidRole(*req.Role) {
			writeError(w, http.StatusBadRequest, "invalid_role", "Role must be admin, editor, or viewer")
			return
		}
		params.Role = *req.Role
	}
	if req.IsActive != nil {
		params.IsActive = *req.IsActive
	}

	updated, err := s.store.UpdateUser(r.Context(), id, params)
	if err != nil {
		handleDBErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"user": updated})
}

func (s *Server) handleAdminResetPassword(w http.ResponseWriter, r *http.Request) {
	id, err := parseUserID(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_id", "Invalid user ID")
		return
	}
	var req struct {
		Password string `json:"password"`
	}
	if err := decodeJSON(w, r, maxAuthBodySize, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_request", "Invalid request body")
		return
	}
	if len(req.Password) < 8 {
		writeError(w, http.StatusBadRequest, "weak_password", "Password must be at least 8 characters long")
		return
	}

	hash, err := auth.HashPassword(req.Password)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Failed to hash password")
		return
	}
	if err := s.store.UpdateUserPassword(r.Context(), id, hash); err != nil {
		handleDBErr(w, err)
		return
	}
	// Invalidate existing sessions after admin password reset.
	_ = s.store.DeleteSessionsByUserID(r.Context(), id)
	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func (s *Server) handleAdminDeleteUser(w http.ResponseWriter, r *http.Request) {
	id, err := parseUserID(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_id", "Invalid user ID")
		return
	}
	if err := s.store.DeleteUser(r.Context(), id); err != nil {
		handleDBErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func (s *Server) handleAdminGetPermissions(w http.ResponseWriter, r *http.Request) {
	id, err := parseUserID(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_id", "Invalid user ID")
		return
	}
	if _, err := s.store.GetUserByID(r.Context(), id); err != nil {
		handleDBErr(w, err)
		return
	}
	perms, err := s.store.GetUserPermissions(r.Context(), id)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Failed to load permissions")
		return
	}
	allProjects, err := s.projects.ListProjects()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Failed to list projects")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"permissions": perms,
		"projects":    allProjects,
	})
}

func (s *Server) handleAdminSetPermissions(w http.ResponseWriter, r *http.Request) {
	id, err := parseUserID(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_id", "Invalid user ID")
		return
	}
	var req struct {
		Permissions []db.ProjectPermission `json:"permissions"`
	}
	if err := decodeJSON(w, r, maxAuthBodySize, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_request", "Invalid permissions payload")
		return
	}
	for _, p := range req.Permissions {
		if err := projects.ValidateProjectID(p.ProjectID); err != nil {
			writeError(w, http.StatusBadRequest, "invalid_project", "Invalid project ID: "+p.ProjectID)
			return
		}
		if p.RoleOverride != "" && p.RoleOverride != db.RoleEditor && p.RoleOverride != db.RoleViewer {
			writeError(w, http.StatusBadRequest, "invalid_role", "Invalid roleOverride: "+p.RoleOverride)
			return
		}
	}
	if err := s.store.SetUserPermissions(r.Context(), id, req.Permissions); err != nil {
		handleDBErr(w, err)
		return
	}
	updated, err := s.store.GetUserPermissions(r.Context(), id)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Failed to reload permissions")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"permissions": updated})
}

func parseUserID(raw string) (int64, error) {
	return strconv.ParseInt(raw, 10, 64)
}

func handleDBErr(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, db.ErrNotFound):
		writeError(w, http.StatusNotFound, "not_found", "User not found")
	case errors.Is(err, db.ErrLastAdmin):
		writeError(w, http.StatusConflict, "last_admin", err.Error())
	case errors.Is(err, db.ErrConflict):
		writeError(w, http.StatusConflict, "conflict", err.Error())
	default:
		writeError(w, http.StatusInternalServerError, "internal_error", "Database operation failed")
	}
}
