package api

import (
	"context"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"

	"mvweb/internal/auth"
	"mvweb/internal/db"
	"mvweb/internal/gitops"
	"mvweb/internal/projects"
)

func (s *Server) handleProjectWS(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	if _, err := s.projects.ProjectRoot(projectID); err != nil {
		handleProjectErr(w, err)
		return
	}
	u := auth.UserFromContext(r.Context())
	effRole := auth.EffectiveRoleFromContext(r.Context())
	if u == nil {
		writeError(w, http.StatusUnauthorized, "unauthorized", "Authentication required")
		return
	}
	_ = s.hub.ServeWS(w, r, projectID, u, effRole)
}

func (s *Server) handleGitHistory(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	root, err := s.projects.ProjectRoot(projectID)
	if err != nil {
		handleProjectErr(w, err)
		return
	}
	limit := 30
	if lStr := r.URL.Query().Get("limit"); lStr != "" {
		if parsed, pErr := strconv.Atoi(lStr); pErr == nil {
			limit = parsed
		}
	}
	relFile := r.URL.Query().Get("file")
	commits, err := gitops.Log(r.Context(), root, limit, relFile)
	if err != nil {
		if errors.Is(err, gitops.ErrNotARepo) {
			writeJSON(w, http.StatusOK, map[string]any{"isGitRepo": false, "commits": []gitops.CommitInfo{}})
			return
		}
		if errors.Is(err, projects.ErrPathTraversal) {
			writeError(w, http.StatusBadRequest, "invalid_path", err.Error())
			return
		}
		writeError(w, http.StatusInternalServerError, "git_error", err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"isGitRepo": true, "commits": commits})
}

func (s *Server) handleGitCommitDetail(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	hash := chi.URLParam(r, "hash")
	root, err := s.projects.ProjectRoot(projectID)
	if err != nil {
		handleProjectErr(w, err)
		return
	}
	detail, err := gitops.ShowCommit(r.Context(), root, hash)
	if err != nil {
		if errors.Is(err, gitops.ErrInvalidCommitHash) {
			writeError(w, http.StatusBadRequest, "invalid_hash", err.Error())
			return
		}
		if errors.Is(err, gitops.ErrNotARepo) {
			writeError(w, http.StatusBadRequest, "not_a_git_repo", err.Error())
			return
		}
		writeError(w, http.StatusInternalServerError, "git_error", err.Error())
		return
	}
	writeJSON(w, http.StatusOK, detail)
}

func (s *Server) handleGitRollbackFile(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	root, err := s.projects.ProjectRoot(projectID)
	if err != nil {
		handleProjectErr(w, err)
		return
	}
	var req struct {
		Hash string `json:"hash"`
		Path string `json:"path"`
	}
	if err := decodeJSON(w, r, maxAuthBodySize, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_request", "Invalid rollback request")
		return
	}

	u := auth.UserFromContext(r.Context())
	authorName, authorEmail := userGitAuthor(u)

	s.markSelfWrite(projectID, req.Path)
	res, err := gitops.RollbackFile(r.Context(), root, req.Hash, req.Path, authorName, authorEmail)
	if err != nil {
		if errors.Is(err, gitops.ErrInvalidCommitHash) {
			writeError(w, http.StatusBadRequest, "invalid_hash", err.Error())
			return
		}
		if errors.Is(err, projects.ErrPathTraversal) {
			writeError(w, http.StatusBadRequest, "invalid_path", err.Error())
			return
		}
		if errors.Is(err, gitops.ErrNothingToRollback) {
			writeError(w, http.StatusConflict, "nothing_to_rollback", err.Error())
			return
		}
		writeError(w, http.StatusBadRequest, "rollback_failed", err.Error())
		return
	}
	s.autoCommit.Cancel(projectID)
	s.hub.NotifyExternalChange(projectID, []string{req.Path})
	writeJSON(w, http.StatusOK, res)
}

func (s *Server) handleGitRollbackProject(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	root, err := s.projects.ProjectRoot(projectID)
	if err != nil {
		handleProjectErr(w, err)
		return
	}
	var req struct {
		Hash string `json:"hash"`
	}
	if err := decodeJSON(w, r, maxAuthBodySize, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_request", "Invalid rollback request")
		return
	}

	u := auth.UserFromContext(r.Context())
	authorName, authorEmail := userGitAuthor(u)

	s.markProjectSelfWrite(projectID)
	res, err := gitops.RollbackProject(r.Context(), root, req.Hash, authorName, authorEmail)
	if err != nil {
		if errors.Is(err, gitops.ErrInvalidCommitHash) {
			writeError(w, http.StatusBadRequest, "invalid_hash", err.Error())
			return
		}
		if errors.Is(err, gitops.ErrNothingToRollback) {
			writeError(w, http.StatusConflict, "nothing_to_rollback", err.Error())
			return
		}
		writeError(w, http.StatusBadRequest, "rollback_failed", err.Error())
		return
	}
	s.autoCommit.Cancel(projectID)
	s.hub.NotifyExternalChange(projectID, []string{"*"})
	writeJSON(w, http.StatusOK, res)
}

func (s *Server) handleAutoCommitStatus(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	if _, err := s.projects.ProjectRoot(projectID); err != nil {
		handleProjectErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, s.autoCommit.Status(projectID))
}

func (s *Server) handleAutoCommitFlush(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	if _, err := s.projects.ProjectRoot(projectID); err != nil {
		handleProjectErr(w, err)
		return
	}
	res, err := s.autoCommit.FlushNow(r.Context(), projectID)
	if err != nil {
		writeError(w, http.StatusBadRequest, "autocommit_failed", err.Error())
		return
	}
	if res == nil {
		writeJSON(w, http.StatusOK, map[string]any{"committed": false})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"committed": true, "commit": res})
}

func userGitAuthor(u *db.User) (name, email string) {
	if u == nil {
		return "mvweb", "mvweb@local"
	}
	name = strings.TrimSpace(u.DisplayName)
	if name == "" {
		name = u.Username
	}
	email = strings.TrimSpace(u.Email)
	if email == "" {
		email = u.Username + "@mvweb.local"
	}
	return name, email
}

func (s *Server) markSelfWrite(projectID, relPath string) {
	if s.watcher == nil {
		return
	}
	if root, err := s.projects.ProjectRoot(projectID); err == nil {
		s.watcher.MarkSelfWrite(root, relPath)
	}
}

func (s *Server) markProjectSelfWrite(projectID string) {
	if s.watcher == nil {
		return
	}
	if root, err := s.projects.ProjectRoot(projectID); err == nil {
		s.watcher.MarkProjectSelfWrite(root)
	}
}

func (s *Server) onProjectMutation(projectID, relPath string, u *db.User, notifySaved bool) {
	authorName, authorEmail := userGitAuthor(u)
	if notifySaved && s.hub != nil {
		s.hub.NotifyFileSaved(projectID, relPath, authorName)
	}
	if s.autoCommit != nil {
		s.autoCommit.MarkDirty(projectID, authorName, authorEmail, relPath)
	}
}

func (s *Server) onProjectEmpty(projectID string) {
	if s.autoCommit == nil {
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	_, _ = s.autoCommit.FlushNow(ctx, projectID)
}
