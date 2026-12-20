package api

import (
	"errors"
	"io"
	"net/http"

	"github.com/go-chi/chi/v5"

	"mvweb/internal/auth"
	"mvweb/internal/gitops"
	"mvweb/internal/projects"
)

type projectListItem struct {
	projects.ProjectInfo
	EffectiveRole string             `json:"effectiveRole"`
	Git           *gitops.RepoStatus `json:"git"`
}

func (s *Server) handleListProjects(w http.ResponseWriter, r *http.Request) {
	u := auth.UserFromContext(r.Context())
	all, err := s.projects.ListProjects()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Failed to scan projects")
		return
	}

	permMap, err := s.store.ListProjectIDsForUser(r.Context(), u.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Failed to load project permissions")
		return
	}

	items := []projectListItem{}
	for _, info := range all {
		eff := auth.EffectiveRoleFromMap(u, permMap, info.ID)
		if eff == "" {
			continue
		}
		var gitStatus *gitops.RepoStatus
		if root, err := s.projects.ProjectRoot(info.ID); err == nil {
			if st, err := gitops.Status(r.Context(), root); err == nil {
				gitStatus = st
			}
		}
		items = append(items, projectListItem{
			ProjectInfo:   info,
			EffectiveRole: eff,
			Git:           gitStatus,
		})
	}

	writeJSON(w, http.StatusOK, map[string]any{"projects": items})
}

func (s *Server) handleGetProject(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	info, root, err := s.projects.GetProject(projectID)
	if err != nil {
		handleProjectErr(w, err)
		return
	}
	gitStatus, err := gitops.Status(r.Context(), root)
	if err != nil {
		gitStatus = &gitops.RepoStatus{IsGitRepo: false, Clean: true, Files: []gitops.FileStatus{}}
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"project":       info,
		"effectiveRole": auth.EffectiveRoleFromContext(r.Context()),
		"git":           gitStatus,
	})
}

func (s *Server) handleSaveProjectMeta(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	_, root, err := s.projects.GetProject(projectID)
	if err != nil {
		handleProjectErr(w, err)
		return
	}

	var meta projects.ProjectMeta
	if err := decodeJSON(w, r, maxAuthBodySize, &meta); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_request", "Invalid mvweb.json payload")
		return
	}

	s.markSelfWrite(projectID, projects.MetaFilename)
	saved, err := projects.SaveMeta(root, meta)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Failed to save mvweb.json")
		return
	}
	s.onProjectMutation(projectID, projects.MetaFilename, auth.UserFromContext(r.Context()), false)
	effectiveTpl := ""
	if updatedInfo, _, infoErr := s.projects.GetProject(projectID); infoErr == nil {
		effectiveTpl = updatedInfo.EffectiveCodeServerURLTemplate
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"meta":                           saved,
		"effectiveCodeServerUrlTemplate": effectiveTpl,
	})
}

func (s *Server) handleListDataFiles(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	files, err := s.projects.ListDataFiles(projectID)
	if err != nil {
		handleProjectErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"files": files})
}

func (s *Server) handleReadDataFile(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	filename := chi.URLParam(r, "filename")
	raw, err := s.projects.ReadDataFile(projectID, filename)
	if err != nil {
		handleProjectErr(w, err)
		return
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-cache")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(raw)
}

func (s *Server) handleWriteDataFile(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	filename := chi.URLParam(r, "filename")

	r.Body = http.MaxBytesReader(w, r.Body, maxDataBodySize)
	raw, err := io.ReadAll(r.Body)
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_request", "Failed to read request body")
		return
	}

	relPath := "data/" + filename
	s.markSelfWrite(projectID, relPath)
	normalized, err := s.projects.WriteDataFile(projectID, filename, raw)
	if err != nil {
		if errors.Is(err, projects.ErrNotFound) || errors.Is(err, projects.ErrInvalidProjectID) || errors.Is(err, projects.ErrPathTraversal) {
			handleProjectErr(w, err)
			return
		}
		writeError(w, http.StatusBadRequest, "invalid_mv_json", err.Error())
		return
	}
	s.onProjectMutation(projectID, relPath, auth.UserFromContext(r.Context()), true)

	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(normalized)
}

func (s *Server) handleDeleteDataFile(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	filename := chi.URLParam(r, "filename")
	relPath := "data/" + filename
	s.markSelfWrite(projectID, relPath)
	if err := s.projects.DeleteMapFile(projectID, filename); err != nil {
		handleProjectErr(w, err)
		return
	}
	s.onProjectMutation(projectID, relPath, auth.UserFromContext(r.Context()), true)
	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func (s *Server) handleGitStatus(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	root, err := s.projects.ProjectRoot(projectID)
	if err != nil {
		handleProjectErr(w, err)
		return
	}
	st, err := gitops.Status(r.Context(), root)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "git_error", err.Error())
		return
	}
	writeJSON(w, http.StatusOK, st)
}

func (s *Server) handleGitDiff(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	root, err := s.projects.ProjectRoot(projectID)
	if err != nil {
		handleProjectErr(w, err)
		return
	}
	relFile := r.URL.Query().Get("file")
	diff, err := gitops.Diff(r.Context(), root, relFile)
	if err != nil {
		if errors.Is(err, gitops.ErrNotARepo) {
			writeError(w, http.StatusBadRequest, "not_a_git_repo", err.Error())
			return
		}
		if errors.Is(err, projects.ErrPathTraversal) {
			writeError(w, http.StatusBadRequest, "invalid_path", err.Error())
			return
		}
		writeError(w, http.StatusInternalServerError, "git_error", err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{
		"file": relFile,
		"diff": diff,
	})
}

func (s *Server) handleGitCommit(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	root, err := s.projects.ProjectRoot(projectID)
	if err != nil {
		handleProjectErr(w, err)
		return
	}
	var req struct {
		Message string   `json:"message"`
		Paths   []string `json:"paths"`
	}
	if err := decodeJSON(w, r, maxAuthBodySize, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_request", "Invalid commit request")
		return
	}

	u := auth.UserFromContext(r.Context())
	authorName := u.DisplayName
	if authorName == "" {
		authorName = u.Username
	}
	authorEmail := u.Email
	if authorEmail == "" {
		authorEmail = u.Username + "@mvweb.local"
	}

	res, err := gitops.Commit(r.Context(), root, req.Message, authorName, authorEmail, req.Paths)
	if err != nil {
		if errors.Is(err, gitops.ErrNotARepo) {
			writeError(w, http.StatusBadRequest, "not_a_git_repo", err.Error())
			return
		}
		if errors.Is(err, projects.ErrPathTraversal) {
			writeError(w, http.StatusBadRequest, "invalid_path", err.Error())
			return
		}
		writeError(w, http.StatusBadRequest, "git_commit_failed", err.Error())
		return
	}
	s.autoCommit.Cancel(projectID)
	writeJSON(w, http.StatusOK, res)
}

func (s *Server) handleGitPull(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	root, err := s.projects.ProjectRoot(projectID)
	if err != nil {
		handleProjectErr(w, err)
		return
	}
	s.markProjectSelfWrite(projectID)
	res, err := gitops.Pull(r.Context(), root)
	if err != nil {
		if errors.Is(err, gitops.ErrNotARepo) {
			writeError(w, http.StatusBadRequest, "not_a_git_repo", err.Error())
			return
		}
		writeError(w, http.StatusBadGateway, "git_pull_failed", err.Error())
		return
	}
	s.hub.NotifyExternalChange(projectID, []string{"*"})
	writeJSON(w, http.StatusOK, res)
}

func (s *Server) handleGitPush(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	root, err := s.projects.ProjectRoot(projectID)
	if err != nil {
		handleProjectErr(w, err)
		return
	}
	res, err := gitops.Push(r.Context(), root)
	if err != nil {
		if errors.Is(err, gitops.ErrNotARepo) {
			writeError(w, http.StatusBadRequest, "not_a_git_repo", err.Error())
			return
		}
		writeError(w, http.StatusBadGateway, "git_push_failed", err.Error())
		return
	}
	writeJSON(w, http.StatusOK, res)
}

func handleProjectErr(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, projects.ErrInvalidProjectID), errors.Is(err, projects.ErrPathTraversal):
		writeError(w, http.StatusBadRequest, "invalid_path", err.Error())
	case errors.Is(err, projects.ErrNotFound):
		writeError(w, http.StatusNotFound, "not_found", "Project or file not found")
	default:
		writeError(w, http.StatusInternalServerError, "internal_error", "Operation failed")
	}
}
