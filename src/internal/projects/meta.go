package projects

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
)

// MetaFilename is the web-editor metadata file stored in a project root.
const MetaFilename = "mvweb.json"

// GitSettings stores project-level Git preferences in mvweb.json.
type GitSettings struct {
	AutoCommit                bool `json:"autoCommit"`
	AutoCommitIntervalMinutes int  `json:"autoCommitIntervalMinutes"`
}

// ExternalEditorConfig stores external web editor URL templates.
type ExternalEditorConfig struct {
	PluginCodeURLTemplate string `json:"pluginCodeUrlTemplate"`
}

// ProjectMeta represents the schema v1 structure of mvweb.json.
type ProjectMeta struct {
	SchemaVersion   int                  `json:"schemaVersion"`
	DisplayName     string               `json:"displayName"`
	Description     string               `json:"description,omitempty"`
	Git             GitSettings          `json:"git"`
	ExternalEditors ExternalEditorConfig `json:"externalEditors"`
	EditorPlugins   []string             `json:"editorPlugins"`
	Banner          string               `json:"banner,omitempty"`
}

// DefaultMeta returns default mvweb.json metadata.
func DefaultMeta() ProjectMeta {
	return ProjectMeta{
		SchemaVersion: 1,
		Git: GitSettings{
			AutoCommit:                false,
			AutoCommitIntervalMinutes: 5,
		},
		EditorPlugins: []string{},
	}
}

// LoadMeta reads mvweb.json from projectRoot.
// If the file does not exist, DefaultMeta() and exists=false are returned without error.
func LoadMeta(projectRoot string) (ProjectMeta, bool, error) {
	path, err := SafeJoin(projectRoot, MetaFilename)
	if err != nil {
		return ProjectMeta{}, false, err
	}
	data, err := os.ReadFile(path)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return DefaultMeta(), false, nil
		}
		return ProjectMeta{}, false, fmt.Errorf("read %s: %w", MetaFilename, err)
	}
	meta := DefaultMeta()
	if err := json.Unmarshal(data, &meta); err != nil {
		return ProjectMeta{}, true, fmt.Errorf("parse %s: %w", MetaFilename, err)
	}
	if meta.SchemaVersion == 0 {
		meta.SchemaVersion = 1
	}
	if meta.Git.AutoCommitIntervalMinutes <= 0 {
		meta.Git.AutoCommitIntervalMinutes = 5
	}
	if meta.EditorPlugins == nil {
		meta.EditorPlugins = []string{}
	}
	return meta, true, nil
}

// SaveMeta writes mvweb.json atomically with 2-space indentation and no HTML escaping.
func SaveMeta(projectRoot string, meta ProjectMeta) (ProjectMeta, error) {
	meta.SchemaVersion = 1
	if meta.Git.AutoCommitIntervalMinutes <= 0 {
		meta.Git.AutoCommitIntervalMinutes = 5
	}
	if meta.EditorPlugins == nil {
		meta.EditorPlugins = []string{}
	}

	var buf bytes.Buffer
	enc := json.NewEncoder(&buf)
	enc.SetEscapeHTML(false)
	enc.SetIndent("", "  ")
	if err := enc.Encode(meta); err != nil {
		return ProjectMeta{}, fmt.Errorf("encode %s: %w", MetaFilename, err)
	}

	target, err := SafeJoin(projectRoot, MetaFilename)
	if err != nil {
		return ProjectMeta{}, err
	}
	if err := writeFileAtomic(target, buf.Bytes(), 0o644); err != nil {
		return ProjectMeta{}, fmt.Errorf("write %s: %w", MetaFilename, err)
	}
	return meta, nil
}

func writeFileAtomic(target string, data []byte, perm os.FileMode) error {
	dir := filepath.Dir(target)
	tmp, err := os.CreateTemp(dir, ".mvweb-tmp-*")
	if err != nil {
		return err
	}
	tmpPath := tmp.Name()
	cleanup := true
	defer func() {
		if cleanup {
			_ = os.Remove(tmpPath)
		}
	}()

	if _, err := tmp.Write(data); err != nil {
		_ = tmp.Close()
		return err
	}
	if err := tmp.Chmod(perm); err != nil {
		_ = tmp.Close()
		return err
	}
	if err := tmp.Close(); err != nil {
		return err
	}
	if err := os.Rename(tmpPath, target); err != nil {
		return err
	}
	cleanup = false
	return nil
}
