package projects

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

var (
	// ErrInvalidProjectID is returned when a project ID fails safety validation.
	ErrInvalidProjectID = errors.New("invalid project id")
	// ErrPathTraversal is returned when a relative path escapes its root directory.
	ErrPathTraversal = errors.New("path traversal detected")
	// ErrNotFound is returned when a project or file does not exist.
	ErrNotFound = errors.New("not found")
)

var projectIDPattern = regexp.MustCompile(`^[A-Za-z0-9._-]+$`)

// ValidateProjectID ensures id is a safe single directory name.
func ValidateProjectID(id string) error {
	if id == "" || id == "." || id == ".." {
		return ErrInvalidProjectID
	}
	if !projectIDPattern.MatchString(id) {
		return ErrInvalidProjectID
	}
	return nil
}

// SafeJoin safely joins relPath onto root, blocking null bytes, absolute paths,
// drive letters, ".." traversal, and symlinks pointing outside root.
func SafeJoin(root, relPath string) (string, error) {
	if strings.ContainsRune(root, 0) || strings.ContainsRune(relPath, 0) {
		return "", ErrPathTraversal
	}
	absRoot, err := filepath.Abs(root)
	if err != nil {
		return "", fmt.Errorf("resolve root: %w", err)
	}

	if relPath == "" {
		return absRoot, nil
	}

	// Reject Windows drive letters (cross-platform, since filepath.VolumeName is OS-specific) or absolute paths.
	if hasWindowsDrivePrefix(relPath) || filepath.VolumeName(relPath) != "" || filepath.IsAbs(relPath) || strings.HasPrefix(relPath, "/") || strings.HasPrefix(relPath, `\`) {
		return "", ErrPathTraversal
	}

	// Normalize backslashes to forward slashes and inspect every segment.
	normalized := strings.ReplaceAll(relPath, `\`, "/")
	for _, seg := range strings.Split(normalized, "/") {
		if seg == ".." {
			return "", ErrPathTraversal
		}
	}

	candidate := filepath.Join(absRoot, filepath.FromSlash(normalized))
	candidate, err = filepath.Abs(candidate)
	if err != nil {
		return "", fmt.Errorf("resolve candidate: %w", err)
	}

	if !isWithinRoot(absRoot, candidate) {
		return "", ErrPathTraversal
	}

	// Verify resolved symlinks remain inside the real root directory.
	realRoot, err := evalSymlinksDeepest(absRoot)
	if err != nil {
		return "", fmt.Errorf("resolve real root: %w", err)
	}
	realCandidate, err := evalSymlinksDeepest(candidate)
	if err != nil {
		return "", fmt.Errorf("resolve real candidate: %w", err)
	}
	if !isWithinRoot(realRoot, realCandidate) {
		return "", ErrPathTraversal
	}

	return candidate, nil
}

func hasWindowsDrivePrefix(p string) bool {
	return len(p) >= 2 && p[1] == ':' && ((p[0] >= 'A' && p[0] <= 'Z') || (p[0] >= 'a' && p[0] <= 'z'))
}

func isWithinRoot(root, target string) bool {
	rel, err := filepath.Rel(root, target)
	if err != nil {
		return false
	}
	if rel == "." {
		return true
	}
	return rel != ".." && !strings.HasPrefix(rel, ".."+string(os.PathSeparator))
}

// evalSymlinksDeepest resolves symlinks for path if it exists, or for its deepest
// existing ancestor directory combined with the remaining non-existent suffix.
func evalSymlinksDeepest(path string) (string, error) {
	resolved, err := filepath.EvalSymlinks(path)
	if err == nil {
		return resolved, nil
	}
	if !errors.Is(err, os.ErrNotExist) {
		return "", err
	}

	var tail []string
	cur := path
	for {
		parent := filepath.Dir(cur)
		if parent == cur {
			return path, nil
		}
		tail = append([]string{filepath.Base(cur)}, tail...)
		cur = parent
		resolvedParent, pErr := filepath.EvalSymlinks(cur)
		if pErr == nil {
			parts := append([]string{resolvedParent}, tail...)
			return filepath.Join(parts...), nil
		}
		if !errors.Is(pErr, os.ErrNotExist) {
			return "", pErr
		}
	}
}
