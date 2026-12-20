package projects

import (
	"bytes"
	"encoding/json"
	"errors"
	"image/png"
	"os"
	"path/filepath"
	"sort"
	"strings"
)

const (
	// MaxImageUploadBytes limits uploaded PNG images to 10 MiB.
	MaxImageUploadBytes = 10 << 20
	// MaxAudioUploadBytes limits uploaded OGG/M4A audio files to 25 MiB.
	MaxAudioUploadBytes = 25 << 20
)

var (
	// ErrInvalidCategory is returned when an asset category is not in the strict whitelist.
	ErrInvalidCategory = errors.New("invalid asset category")
	// ErrInvalidAssetType is returned when an uploaded file has an unsupported format or corrupt header.
	ErrInvalidAssetType = errors.New("invalid asset file type or corrupt header")
	// ErrAssetTooLarge is returned when an uploaded file exceeds the configured size limit.
	ErrAssetTooLarge = errors.New("asset file exceeds size limit")
	// ErrInvalidFilename is returned when an uploaded filename contains disallowed characters.
	ErrInvalidFilename = errors.New("invalid filename")
)

var pngMagic = []byte{0x89, 'P', 'N', 'G', '\r', '\n', 0x1a, '\n'}

// AllowedImageCategories defines the exact RPG Maker MV img/ subdirectories exposed by the API.
var AllowedImageCategories = map[string]bool{
	"animations":   true,
	"battlebacks1": true,
	"battlebacks2": true,
	"characters":   true,
	"enemies":      true,
	"faces":        true,
	"parallaxes":   true,
	"pictures":     true,
	"sv_actors":    true,
	"sv_enemies":   true,
	"system":       true,
	"tilesets":     true,
	"titles1":      true,
	"titles2":      true,
}

// AllowedAudioCategories defines the exact RPG Maker MV audio/ subdirectories exposed by the API.
var AllowedAudioCategories = map[string]bool{
	"bgm": true,
	"bgs": true,
	"me":  true,
	"se":  true,
}

// ImageAssetInfo describes a single PNG image inside img/<category>/.
type ImageAssetInfo struct {
	Name   string `json:"name"`
	File   string `json:"file"`
	Size   int64  `json:"size"`
	Width  int    `json:"width,omitempty"`
	Height int    `json:"height,omitempty"`
}

// AudioAssetInfo describes an audio asset grouped by base name across .m4a and .ogg files.
type AudioAssetInfo struct {
	Name    string           `json:"name"`
	Formats []string         `json:"formats"`
	Sizes   map[string]int64 `json:"sizes,omitempty"`
}

// AssetReference reports a data/*.json file referencing an asset name.
type AssetReference struct {
	File  string `json:"file"`
	Count int    `json:"count"`
}

// ListImageAssets returns all *.png assets inside img/<category>/ sorted case-insensitively.
func (m *Manager) ListImageAssets(projectID, category string) ([]ImageAssetInfo, error) {
	if !AllowedImageCategories[category] {
		return nil, ErrInvalidCategory
	}
	root, err := m.ProjectRoot(projectID)
	if err != nil {
		return nil, err
	}
	dir, err := SafeJoin(root, filepath.Join("img", category))
	if err != nil {
		return nil, err
	}
	entries, err := os.ReadDir(dir)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return []ImageAssetInfo{}, nil
		}
		return nil, err
	}

	items := []ImageAssetInfo{}
	for _, e := range entries {
		if e.IsDir() {
			continue
		}
		file := e.Name()
		ext := strings.ToLower(filepath.Ext(file))
		if ext != ".png" {
			continue
		}
		fi, err := e.Info()
		if err != nil || !fi.Mode().IsRegular() {
			continue
		}
		name := file[:len(file)-len(ext)]
		w, h := readPNGDimensions(filepath.Join(dir, file))
		items = append(items, ImageAssetInfo{
			Name:   name,
			File:   file,
			Size:   fi.Size(),
			Width:  w,
			Height: h,
		})
	}
	sort.Slice(items, func(i, j int) bool {
		return strings.ToLower(items[i].Name) < strings.ToLower(items[j].Name)
	})
	return items, nil
}

func readPNGDimensions(path string) (int, int) {
	f, err := os.Open(path)
	if err != nil {
		return 0, 0
	}
	defer f.Close()
	cfg, err := png.DecodeConfig(f)
	if err != nil {
		return 0, 0
	}
	return cfg.Width, cfg.Height
}

// ResolveImageAsset validates and resolves img/<category>/<filename> to a safe local path.
func (m *Manager) ResolveImageAsset(projectID, category, filename string) (string, error) {
	if !AllowedImageCategories[category] {
		return "", ErrInvalidCategory
	}
	if !isSafeAssetFilename(filename, ".png") {
		return "", ErrPathTraversal
	}
	root, err := m.ProjectRoot(projectID)
	if err != nil {
		return "", err
	}
	target, err := SafeJoin(root, filepath.Join("img", category, filename))
	if err != nil {
		return "", err
	}
	if !isRegularFile(target) {
		return "", ErrNotFound
	}
	return target, nil
}

// SaveImageAsset validates a PNG image and writes it atomically into img/<category>/<filename>.
func (m *Manager) SaveImageAsset(projectID, category, filename string, data []byte) (*ImageAssetInfo, error) {
	if !AllowedImageCategories[category] {
		return nil, ErrInvalidCategory
	}
	if !isSafeAssetFilename(filename, ".png") {
		return nil, ErrInvalidFilename
	}
	if len(data) == 0 {
		return nil, ErrInvalidAssetType
	}
	if len(data) > MaxImageUploadBytes {
		return nil, ErrAssetTooLarge
	}
	if !bytes.HasPrefix(data, pngMagic) {
		return nil, ErrInvalidAssetType
	}
	cfg, err := png.DecodeConfig(bytes.NewReader(data))
	if err != nil || cfg.Width <= 0 || cfg.Height <= 0 {
		return nil, ErrInvalidAssetType
	}

	root, err := m.ProjectRoot(projectID)
	if err != nil {
		return nil, err
	}
	dir, err := SafeJoin(root, filepath.Join("img", category))
	if err != nil {
		return nil, err
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return nil, err
	}
	target, err := SafeJoin(root, filepath.Join("img", category, filename))
	if err != nil {
		return nil, err
	}
	if err := writeFileAtomic(target, data, 0o644); err != nil {
		return nil, err
	}

	ext := filepath.Ext(filename)
	return &ImageAssetInfo{
		Name:   filename[:len(filename)-len(ext)],
		File:   filename,
		Size:   int64(len(data)),
		Width:  cfg.Width,
		Height: cfg.Height,
	}, nil
}

// DeleteImageAsset removes a validated PNG file from img/<category>/.
func (m *Manager) DeleteImageAsset(projectID, category, filename string) error {
	target, err := m.ResolveImageAsset(projectID, category, filename)
	if err != nil {
		return err
	}
	return os.Remove(target)
}

// ListAudioAssets scans audio/<category>/ for .ogg and .m4a files, grouped by base name.
func (m *Manager) ListAudioAssets(projectID, category string) ([]AudioAssetInfo, error) {
	if !AllowedAudioCategories[category] {
		return nil, ErrInvalidCategory
	}
	root, err := m.ProjectRoot(projectID)
	if err != nil {
		return nil, err
	}
	dir, err := SafeJoin(root, filepath.Join("audio", category))
	if err != nil {
		return nil, err
	}
	entries, err := os.ReadDir(dir)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return []AudioAssetInfo{}, nil
		}
		return nil, err
	}

	grouped := make(map[string]map[string]int64)
	for _, e := range entries {
		if e.IsDir() {
			continue
		}
		file := e.Name()
		ext := strings.ToLower(filepath.Ext(file))
		if ext != ".ogg" && ext != ".m4a" {
			continue
		}
		fi, err := e.Info()
		if err != nil || !fi.Mode().IsRegular() {
			continue
		}
		name := file[:len(file)-len(ext)]
		format := strings.TrimPrefix(ext, ".")
		if grouped[name] == nil {
			grouped[name] = make(map[string]int64)
		}
		grouped[name][format] = fi.Size()
	}

	items := make([]AudioAssetInfo, 0, len(grouped))
	for name, fmtMap := range grouped {
		fmts := make([]string, 0, len(fmtMap))
		for f := range fmtMap {
			fmts = append(fmts, f)
		}
		sort.Strings(fmts)
		items = append(items, AudioAssetInfo{
			Name:    name,
			Formats: fmts,
			Sizes:   fmtMap,
		})
	}
	sort.Slice(items, func(i, j int) bool {
		return strings.ToLower(items[i].Name) < strings.ToLower(items[j].Name)
	})
	return items, nil
}

// ResolveAudioAsset validates and resolves audio/<category>/<filename> to a safe local path.
func (m *Manager) ResolveAudioAsset(projectID, category, filename string) (string, error) {
	if !AllowedAudioCategories[category] {
		return "", ErrInvalidCategory
	}
	if !isSafeAssetFilename(filename, ".ogg", ".m4a") {
		return "", ErrPathTraversal
	}
	root, err := m.ProjectRoot(projectID)
	if err != nil {
		return "", err
	}
	target, err := SafeJoin(root, filepath.Join("audio", category, filename))
	if err != nil {
		return "", err
	}
	if !isRegularFile(target) {
		return "", ErrNotFound
	}
	return target, nil
}

// SaveAudioAsset validates an .ogg or .m4a audio file and writes it atomically into audio/<category>/.
func (m *Manager) SaveAudioAsset(projectID, category, filename string, data []byte) (*AudioAssetInfo, error) {
	if !AllowedAudioCategories[category] {
		return nil, ErrInvalidCategory
	}
	if !isSafeAssetFilename(filename, ".ogg", ".m4a") {
		return nil, ErrInvalidFilename
	}
	if len(data) == 0 {
		return nil, ErrInvalidAssetType
	}
	if len(data) > MaxAudioUploadBytes {
		return nil, ErrAssetTooLarge
	}

	ext := strings.ToLower(filepath.Ext(filename))
	switch ext {
	case ".ogg":
		if len(data) < 4 || string(data[:4]) != "OggS" {
			return nil, ErrInvalidAssetType
		}
	case ".m4a":
		if len(data) < 8 || string(data[4:8]) != "ftyp" {
			return nil, ErrInvalidAssetType
		}
	default:
		return nil, ErrInvalidAssetType
	}

	root, err := m.ProjectRoot(projectID)
	if err != nil {
		return nil, err
	}
	dir, err := SafeJoin(root, filepath.Join("audio", category))
	if err != nil {
		return nil, err
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return nil, err
	}
	target, err := SafeJoin(root, filepath.Join("audio", category, filename))
	if err != nil {
		return nil, err
	}
	if err := writeFileAtomic(target, data, 0o644); err != nil {
		return nil, err
	}

	baseName := filename[:len(filename)-len(filepath.Ext(filename))]
	info := &AudioAssetInfo{
		Name:    baseName,
		Formats: []string{},
		Sizes:   map[string]int64{},
	}
	for _, f := range []string{"m4a", "ogg"} {
		cand := filepath.Join(dir, baseName+"."+f)
		if fi, statErr := os.Stat(cand); statErr == nil && fi.Mode().IsRegular() {
			info.Formats = append(info.Formats, f)
			info.Sizes[f] = fi.Size()
		}
	}
	return info, nil
}

// DeleteAudioAsset removes a validated .ogg or .m4a file from audio/<category>/.
func (m *Manager) DeleteAudioAsset(projectID, category, filename string) error {
	target, err := m.ResolveAudioAsset(projectID, category, filename)
	if err != nil {
		return err
	}
	return os.Remove(target)
}

// NormalizeAssetBaseName strips known MV media extensions (.png, .ogg, .m4a).
func NormalizeAssetBaseName(assetName string) string {
	trimmed := strings.TrimSpace(assetName)
	ext := strings.ToLower(filepath.Ext(trimmed))
	if ext == ".png" || ext == ".ogg" || ext == ".m4a" {
		return trimmed[:len(trimmed)-len(ext)]
	}
	return trimmed
}

// FindAssetReferences scans all data/*.json files for exact string occurrences of assetName.
func (m *Manager) FindAssetReferences(projectID, assetName string) ([]AssetReference, error) {
	baseName := NormalizeAssetBaseName(assetName)
	if baseName == "" {
		return []AssetReference{}, nil
	}
	files, err := m.ListDataFiles(projectID)
	if err != nil {
		return nil, err
	}
	root, err := m.ProjectRoot(projectID)
	if err != nil {
		return nil, err
	}

	refs := []AssetReference{}
	for _, f := range files {
		target, err := SafeJoin(root, filepath.Join("data", f.Name))
		if err != nil {
			continue
		}
		raw, err := os.ReadFile(target)
		if err != nil {
			continue
		}
		var doc any
		if err := json.Unmarshal(raw, &doc); err != nil {
			continue
		}
		count := countExactStringMatches(doc, baseName)
		if count > 0 {
			refs = append(refs, AssetReference{File: f.Name, Count: count})
		}
	}
	sort.Slice(refs, func(i, j int) bool {
		return strings.ToLower(refs[i].File) < strings.ToLower(refs[j].File)
	})
	return refs, nil
}

func countExactStringMatches(v any, target string) int {
	switch node := v.(type) {
	case string:
		if node == target {
			return 1
		}
		return 0
	case []any:
		total := 0
		for _, item := range node {
			total += countExactStringMatches(item, target)
		}
		return total
	case map[string]any:
		total := 0
		for _, item := range node {
			total += countExactStringMatches(item, target)
		}
		return total
	default:
		return 0
	}
}

func isSafeAssetFilename(filename string, allowedExts ...string) bool {
	if filename == "" || filename == "." || filename == ".." || strings.HasPrefix(filename, ".") {
		return false
	}
	if strings.ContainsAny(filename, `/\:*?"<>|`) {
		return false
	}
	for _, r := range filename {
		if r < 0x20 || r == 0x7f {
			return false
		}
	}
	if filepath.Base(filename) != filename {
		return false
	}
	ext := strings.ToLower(filepath.Ext(filename))
	base := filename[:len(filename)-len(ext)]
	if base == "" {
		return false
	}
	for _, ok := range allowedExts {
		if ext == ok {
			return true
		}
	}
	return false
}
