package projects

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"

	"mvweb/internal/mvjson"
)

var mapDeletePattern = regexp.MustCompile(`^Map\d{3}\.json$`)

// ProjectInfo describes a valid RPG Maker MV project discovered in PROJECTS_DIR.
type ProjectInfo struct {
	ID                            string      `json:"id"`
	MVVersion                     string      `json:"mvVersion"`
	GameTitle                     string      `json:"gameTitle"`
	Locale                        string      `json:"locale"`
	HasMetaFile                   bool        `json:"hasMetaFile"`
	Meta                          ProjectMeta `json:"meta"`
	EffectiveCodeServerURLTemplate string     `json:"effectiveCodeServerUrlTemplate,omitempty"`
}

// DataFileInfo describes a JSON file directly inside a project's data/ directory.
type DataFileInfo struct {
	Name string `json:"name"`
	Size int64  `json:"size"`
}

// Manager handles project discovery, metadata, and safe data file I/O.
type Manager struct {
	projectsDir           string
	codeServerURLTemplate string
}

// NewManager creates a project Manager rooted at projectsDir.
func NewManager(projectsDir, codeServerURLTemplate string) *Manager {
	abs, err := filepath.Abs(projectsDir)
	if err == nil {
		projectsDir = abs
	}
	return &Manager{
		projectsDir:           projectsDir,
		codeServerURLTemplate: codeServerURLTemplate,
	}
}

// ProjectsDir returns the configured root directory containing MV projects.
func (m *Manager) ProjectsDir() string {
	return m.projectsDir
}

// ProjectRoot validates id and verifies it is a valid RPG Maker MV project directory.
func (m *Manager) ProjectRoot(id string) (string, error) {
	if err := ValidateProjectID(id); err != nil {
		return "", err
	}
	root, err := SafeJoin(m.projectsDir, id)
	if err != nil {
		return "", err
	}
	if !isValidMVProject(root) {
		return "", ErrNotFound
	}
	return root, nil
}

// ListProjects scans direct subdirectories of ProjectsDir for valid MV projects.
func (m *Manager) ListProjects() ([]ProjectInfo, error) {
	entries, err := os.ReadDir(m.projectsDir)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return []ProjectInfo{}, nil
		}
		return nil, fmt.Errorf("read projects dir: %w", err)
	}

	list := []ProjectInfo{}
	for _, e := range entries {
		if !e.IsDir() {
			continue
		}
		id := e.Name()
		if err := ValidateProjectID(id); err != nil {
			continue
		}
		root, err := SafeJoin(m.projectsDir, id)
		if err != nil {
			continue
		}
		if !isValidMVProject(root) {
			continue
		}
		info, err := m.loadProjectInfo(id, root)
		if err != nil {
			continue
		}
		list = append(list, *info)
	}
	sort.Slice(list, func(i, j int) bool {
		return strings.ToLower(list[i].ID) < strings.ToLower(list[j].ID)
	})
	return list, nil
}

// GetProject returns ProjectInfo and its absolute root path for id.
func (m *Manager) GetProject(id string) (*ProjectInfo, string, error) {
	root, err := m.ProjectRoot(id)
	if err != nil {
		return nil, "", err
	}
	info, err := m.loadProjectInfo(id, root)
	if err != nil {
		return nil, "", err
	}
	return info, root, nil
}

// ListDataFiles returns all *.json files directly inside data/ sorted by name.
func (m *Manager) ListDataFiles(id string) ([]DataFileInfo, error) {
	root, err := m.ProjectRoot(id)
	if err != nil {
		return nil, err
	}
	dataDir, err := SafeJoin(root, "data")
	if err != nil {
		return nil, err
	}
	entries, err := os.ReadDir(dataDir)
	if err != nil {
		return nil, fmt.Errorf("read data dir: %w", err)
	}
	files := []DataFileInfo{}
	for _, e := range entries {
		if e.IsDir() || !strings.HasSuffix(e.Name(), ".json") {
			continue
		}
		fi, err := e.Info()
		if err != nil {
			continue
		}
		files = append(files, DataFileInfo{
			Name: e.Name(),
			Size: fi.Size(),
		})
	}
	sort.Slice(files, func(i, j int) bool {
		return strings.ToLower(files[i].Name) < strings.ToLower(files[j].Name)
	})
	return files, nil
}

// ReadDataFile reads a single JSON file directly inside the project's data/ directory.
func (m *Manager) ReadDataFile(id, filename string) ([]byte, error) {
	if !mvjson.IsValidDataFilename(filename) {
		return nil, ErrPathTraversal
	}
	root, err := m.ProjectRoot(id)
	if err != nil {
		return nil, err
	}
	target, err := SafeJoin(root, filepath.Join("data", filename))
	if err != nil {
		return nil, err
	}
	data, err := os.ReadFile(target)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return data, nil
}

// WriteDataFile validates, deterministically normalizes in MV format, and atomically writes data/<filename>.
func (m *Manager) WriteDataFile(id, filename string, raw []byte) ([]byte, error) {
	if !mvjson.IsValidDataFilename(filename) {
		return nil, ErrPathTraversal
	}
	root, err := m.ProjectRoot(id)
	if err != nil {
		return nil, err
	}
	normalized, err := mvjson.Normalize(filename, raw)
	if err != nil {
		return nil, err
	}
	target, err := SafeJoin(root, filepath.Join("data", filename))
	if err != nil {
		return nil, err
	}
	if err := writeFileAtomic(target, normalized, 0o644); err != nil {
		return nil, err
	}
	return normalized, nil
}

// DeleteMapFile removes a map JSON file (strictly ^Map\d{3}\.json$) from data/.
func (m *Manager) DeleteMapFile(id, filename string) error {
	if !mapDeletePattern.MatchString(filename) || !mvjson.IsValidDataFilename(filename) {
		return ErrPathTraversal
	}
	root, err := m.ProjectRoot(id)
	if err != nil {
		return err
	}
	target, err := SafeJoin(root, filepath.Join("data", filename))
	if err != nil {
		return err
	}
	if !isRegularFile(target) {
		return ErrNotFound
	}
	if err := os.Remove(target); err != nil {
		return err
	}
	return nil
}

func (m *Manager) loadProjectInfo(id, root string) (*ProjectInfo, error) {
	verBytes, err := os.ReadFile(filepath.Join(root, "Game.rpgproject"))
	if err != nil {
		return nil, err
	}
	sysBytes, err := os.ReadFile(filepath.Join(root, "data", "System.json"))
	if err != nil {
		return nil, err
	}

	var sysSummary struct {
		GameTitle string `json:"gameTitle"`
		Locale    string `json:"locale"`
	}
	_ = json.Unmarshal(sysBytes, &sysSummary)

	meta, hasMeta, err := LoadMeta(root)
	if err != nil {
		return nil, err
	}

	tpl := strings.TrimSpace(meta.ExternalEditors.PluginCodeURLTemplate)
	if tpl == "" {
		tpl = m.codeServerURLTemplate
	}

	return &ProjectInfo{
		ID:                             id,
		MVVersion:                      strings.TrimSpace(string(verBytes)),
		GameTitle:                      sysSummary.GameTitle,
		Locale:                         sysSummary.Locale,
		HasMetaFile:                    hasMeta,
		Meta:                           meta,
		EffectiveCodeServerURLTemplate: tpl,
	}, nil
}

func isValidMVProject(root string) bool {
	marker, err := SafeJoin(root, "Game.rpgproject")
	if err != nil {
		return false
	}
	sysPath, err := SafeJoin(root, filepath.Join("data", "System.json"))
	if err != nil {
		return false
	}
	return isRegularFile(marker) && isRegularFile(sysPath)
}

func isRegularFile(path string) bool {
	fi, err := os.Stat(path)
	if err != nil {
		return false
	}
	return fi.Mode().IsRegular()
}
