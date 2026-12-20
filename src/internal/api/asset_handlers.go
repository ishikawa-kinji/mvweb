package api

import (
	"errors"
	"io"
	"net/http"
	"path/filepath"
	"strings"

	"github.com/go-chi/chi/v5"

	"mvweb/internal/auth"
	"mvweb/internal/projects"
)

func (s *Server) handleListImageAssets(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	category := chi.URLParam(r, "category")
	files, err := s.projects.ListImageAssets(projectID, category)
	if err != nil {
		handleAssetErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"category": category,
		"files":    files,
	})
}

func (s *Server) handleServeImageAsset(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	category := chi.URLParam(r, "category")
	filename := chi.URLParam(r, "filename")
	target, err := s.projects.ResolveImageAsset(projectID, category, filename)
	if err != nil {
		handleAssetErr(w, err)
		return
	}
	w.Header().Set("Cache-Control", "no-cache")
	http.ServeFile(w, r, target)
}

func (s *Server) handleUploadImageAsset(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	category := chi.URLParam(r, "category")

	filename, data, err := readUploadedFile(w, r, projects.MaxImageUploadBytes)
	if err != nil {
		handleAssetErr(w, err)
		return
	}
	relPath := "img/" + category + "/" + filename
	s.markSelfWrite(projectID, relPath)
	info, err := s.projects.SaveImageAsset(projectID, category, filename, data)
	if err != nil {
		handleAssetErr(w, err)
		return
	}
	s.onProjectMutation(projectID, relPath, auth.UserFromContext(r.Context()), false)
	writeJSON(w, http.StatusCreated, map[string]any{"asset": info})
}

func (s *Server) handleDeleteImageAsset(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	category := chi.URLParam(r, "category")
	filename := chi.URLParam(r, "filename")
	relPath := "img/" + category + "/" + filename
	s.markSelfWrite(projectID, relPath)
	if err := s.projects.DeleteImageAsset(projectID, category, filename); err != nil {
		handleAssetErr(w, err)
		return
	}
	s.onProjectMutation(projectID, relPath, auth.UserFromContext(r.Context()), false)
	writeJSON(w, http.StatusOK, map[string]any{"deleted": filename})
}

func (s *Server) handleListAudioAssets(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	category := chi.URLParam(r, "category")
	files, err := s.projects.ListAudioAssets(projectID, category)
	if err != nil {
		handleAssetErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"category": category,
		"files":    files,
	})
}

func (s *Server) handleServeAudioAsset(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	category := chi.URLParam(r, "category")
	filename := chi.URLParam(r, "filename")
	target, err := s.projects.ResolveAudioAsset(projectID, category, filename)
	if err != nil {
		handleAssetErr(w, err)
		return
	}
	w.Header().Set("Cache-Control", "no-cache")
	http.ServeFile(w, r, target)
}

func (s *Server) handleUploadAudioAsset(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	category := chi.URLParam(r, "category")

	filename, data, err := readUploadedFile(w, r, projects.MaxAudioUploadBytes)
	if err != nil {
		handleAssetErr(w, err)
		return
	}
	relPath := "audio/" + category + "/" + filename
	s.markSelfWrite(projectID, relPath)
	info, err := s.projects.SaveAudioAsset(projectID, category, filename, data)
	if err != nil {
		handleAssetErr(w, err)
		return
	}
	s.onProjectMutation(projectID, relPath, auth.UserFromContext(r.Context()), false)
	writeJSON(w, http.StatusCreated, map[string]any{"asset": info})
}

func (s *Server) handleDeleteAudioAsset(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	category := chi.URLParam(r, "category")
	filename := chi.URLParam(r, "filename")
	relPath := "audio/" + category + "/" + filename
	s.markSelfWrite(projectID, relPath)
	if err := s.projects.DeleteAudioAsset(projectID, category, filename); err != nil {
		handleAssetErr(w, err)
		return
	}
	s.onProjectMutation(projectID, relPath, auth.UserFromContext(r.Context()), false)
	writeJSON(w, http.StatusOK, map[string]any{"deleted": filename})
}

func (s *Server) handleAssetReferences(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "projectId")
	rawName := strings.TrimSpace(r.URL.Query().Get("name"))
	if rawName == "" {
		writeError(w, http.StatusBadRequest, "invalid_request", "Query parameter 'name' is required")
		return
	}
	refs, err := s.projects.FindAssetReferences(projectID, rawName)
	if err != nil {
		handleAssetErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"name":       projects.NormalizeAssetBaseName(rawName),
		"references": refs,
	})
}

func readUploadedFile(w http.ResponseWriter, r *http.Request, maxBytes int64) (string, []byte, error) {
	r.Body = http.MaxBytesReader(w, r.Body, maxBytes+(1<<20))
	if err := r.ParseMultipartForm(maxBytes); err != nil {
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) {
			return "", nil, projects.ErrAssetTooLarge
		}
		return "", nil, projects.ErrInvalidAssetType
	}
	defer func() {
		if r.MultipartForm != nil {
			_ = r.MultipartForm.RemoveAll()
		}
	}()

	file, header, err := r.FormFile("file")
	if err != nil {
		return "", nil, projects.ErrInvalidFilename
	}
	defer file.Close()

	data, err := io.ReadAll(io.LimitReader(file, maxBytes+1))
	if err != nil {
		return "", nil, projects.ErrInvalidAssetType
	}
	if int64(len(data)) > maxBytes {
		return "", nil, projects.ErrAssetTooLarge
	}

	filename := header.Filename
	if strings.ContainsAny(filename, `/\`) {
		filename = filepath.Base(strings.ReplaceAll(filename, `\`, "/"))
	}
	return filename, data, nil
}

func handleAssetErr(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, projects.ErrInvalidCategory):
		writeError(w, http.StatusBadRequest, "invalid_category", err.Error())
	case errors.Is(err, projects.ErrInvalidFilename):
		writeError(w, http.StatusBadRequest, "invalid_filename", err.Error())
	case errors.Is(err, projects.ErrInvalidAssetType):
		writeError(w, http.StatusBadRequest, "invalid_asset_type", err.Error())
	case errors.Is(err, projects.ErrAssetTooLarge):
		writeError(w, http.StatusRequestEntityTooLarge, "asset_too_large", err.Error())
	default:
		handleProjectErr(w, err)
	}
}
