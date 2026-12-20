package api

import (
	"errors"
	"net/http"

	"github.com/go-chi/chi/v5"

	"mvweb/internal/auth"
	"mvweb/internal/projects"
)

func (s *Server) handleListPlugins(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	locale := r.URL.Query().Get("locale")
	payload, err := s.projects.ListPlugins(projectID, locale)
	if err != nil {
		handlePluginErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, payload)
}

func (s *Server) handleSavePlugins(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	var req struct {
		Entries []projects.PluginEntry `json:"entries"`
	}
	if err := decodeJSON(w, r, maxDataBodySize, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_request", "Invalid plugins payload")
		return
	}
	s.markSelfWrite(projectID, "js/plugins.js")
	saved, err := s.projects.SavePluginsConfig(projectID, req.Entries)
	if err != nil {
		handlePluginErr(w, err)
		return
	}
	s.onProjectMutation(projectID, "js/plugins.js", auth.UserFromContext(r.Context()), false)
	writeJSON(w, http.StatusOK, map[string]any{"entries": saved})
}

func (s *Server) handleUploadPlugin(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	locale := r.URL.Query().Get("locale")
	filename, data, err := readUploadedFile(w, r, projects.MaxPluginUploadBytes)
	if err != nil {
		handlePluginErr(w, err)
		return
	}
	relPath := "js/plugins/" + filename
	s.markSelfWrite(projectID, relPath)
	info, err := s.projects.UploadPluginFile(projectID, filename, data, locale)
	if err != nil {
		handlePluginErr(w, err)
		return
	}
	s.onProjectMutation(projectID, relPath, auth.UserFromContext(r.Context()), false)
	writeJSON(w, http.StatusCreated, map[string]any{"plugin": info})
}

func (s *Server) handleDeletePluginFile(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	filename := chi.URLParam(r, "filename")
	relPath := "js/plugins/" + filename
	s.markSelfWrite(projectID, relPath)
	if err := s.projects.DeletePluginFile(projectID, filename); err != nil {
		handlePluginErr(w, err)
		return
	}
	s.onProjectMutation(projectID, relPath, auth.UserFromContext(r.Context()), false)
	writeJSON(w, http.StatusOK, map[string]any{"deleted": filename})
}

func handlePluginErr(w http.ResponseWriter, err error) {
	if errors.Is(err, projects.ErrInvalidPluginConfig) {
		writeError(w, http.StatusBadRequest, "invalid_plugin_config", err.Error())
		return
	}
	handleAssetErr(w, err)
}
