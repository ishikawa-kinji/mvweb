package gitops

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"mvweb/internal/projects"
)

// ErrNotARepo is returned when a git action requires a Git repository.
var ErrNotARepo = errors.New("directory is not a git repository")

// FileStatus represents a single changed file from git status --porcelain=v1.
type FileStatus struct {
	Path      string `json:"path"`
	Index     string `json:"index"`
	Worktree  string `json:"worktree"`
	Status    string `json:"status"` // "M", "A", "D", "R", "??", etc.
	OrigPath  string `json:"origPath,omitempty"`
	Untracked bool   `json:"untracked"`
}

// RepoStatus summarizes the Git state of a project directory.
type RepoStatus struct {
	IsGitRepo bool         `json:"isGitRepo"`
	Branch    string       `json:"branch"`
	Ahead     int          `json:"ahead"`
	Behind    int          `json:"behind"`
	Clean     bool         `json:"clean"`
	Files     []FileStatus `json:"files"`
}

// CommitResult contains details about a completed commit.
type CommitResult struct {
	Hash    string `json:"hash"`
	Output  string `json:"output"`
	Message string `json:"message"`
}

// ActionResult contains output from pull/push operations.
type ActionResult struct {
	Output string `json:"output"`
}

// IsRepo reports whether dir is inside a Git working tree.
func IsRepo(ctx context.Context, dir string) bool {
	if _, err := os.Stat(filepath.Join(dir, ".git")); err == nil {
		return true
	}
	out, _, err := runGit(ctx, dir, 10*time.Second, nil, "rev-parse", "--is-inside-work-tree")
	return err == nil && strings.TrimSpace(out) == "true"
}

// Status parses `git status --porcelain=v1 -b` without stripping leading spaces on status lines.
func Status(ctx context.Context, dir string) (*RepoStatus, error) {
	if !IsRepo(ctx, dir) {
		return &RepoStatus{IsGitRepo: false, Clean: true, Files: []FileStatus{}}, nil
	}

	out, stderr, err := runGit(ctx, dir, 30*time.Second, nil, "status", "--porcelain=v1", "-b", "-uall")
	if err != nil {
		return nil, fmt.Errorf("git status failed: %s (%w)", strings.TrimSpace(stderr), err)
	}

	status := &RepoStatus{
		IsGitRepo: true,
		Files:     []FileStatus{},
	}

	lines := strings.Split(out, "\n")
	for _, raw := range lines {
		line := strings.TrimRight(raw, "\r")
		if line == "" {
			continue
		}
		if strings.HasPrefix(line, "## ") {
			parseBranchHeader(line[3:], status)
			continue
		}
		if len(line) < 4 {
			continue
		}
		idx := string(line[0])
		wt := string(line[1])
		pathPart := line[3:]

		fs := FileStatus{
			Index:    idx,
			Worktree: wt,
		}
		if idx == "?" && wt == "?" {
			fs.Status = "??"
			fs.Untracked = true
		} else if idx != " " && wt == " " {
			fs.Status = idx
		} else if idx == " " && wt != " " {
			fs.Status = wt
		} else {
			fs.Status = idx + wt
		}

		if strings.Contains(pathPart, " -> ") && (idx == "R" || idx == "C") {
			orig, dest, ok := strings.Cut(pathPart, " -> ")
			if ok {
				fs.OrigPath = unquoteGitPath(orig)
				fs.Path = unquoteGitPath(dest)
			} else {
				fs.Path = unquoteGitPath(pathPart)
			}
		} else {
			fs.Path = unquoteGitPath(pathPart)
		}

		status.Files = append(status.Files, fs)
	}
	status.Clean = len(status.Files) == 0
	return status, nil
}

// Diff returns the unified diff for relPath (or the whole repository if relPath is empty).
func Diff(ctx context.Context, dir, relPath string) (string, error) {
	if !IsRepo(ctx, dir) {
		return "", ErrNotARepo
	}

	if relPath != "" {
		if _, err := projects.SafeJoin(dir, relPath); err != nil {
			return "", err
		}
		cleanRel := filepath.ToSlash(filepath.Clean(relPath))

		// Check if untracked.
		st, err := Status(ctx, dir)
		if err == nil {
			for _, f := range st.Files {
				if f.Path == cleanRel && f.Untracked {
					full, err := projects.SafeJoin(dir, cleanRel)
					if err != nil {
						return "", err
					}
					content, err := os.ReadFile(full)
					if err != nil {
						return "", err
					}
					if len(content) > 64*1024 {
						content = content[:64*1024]
					}
					return buildUntrackedPreview(cleanRel, content), nil
				}
			}
		}

		unstaged, _, _ := runGit(ctx, dir, 30*time.Second, nil, "diff", "--no-color", "--", cleanRel)
		staged, _, _ := runGit(ctx, dir, 30*time.Second, nil, "diff", "--cached", "--no-color", "--", cleanRel)
		return combineDiffs(staged, unstaged), nil
	}

	unstaged, _, err := runGit(ctx, dir, 30*time.Second, nil, "diff", "--no-color")
	if err != nil {
		return "", err
	}
	staged, _, err := runGit(ctx, dir, 30*time.Second, nil, "diff", "--cached", "--no-color")
	if err != nil {
		return "", err
	}
	return combineDiffs(staged, unstaged), nil
}

// Commit stages specified paths (or all changes if paths is empty) and creates a commit
// authored by authorName <authorEmail>.
func Commit(ctx context.Context, dir, message, authorName, authorEmail string, paths []string) (*CommitResult, error) {
	if !IsRepo(ctx, dir) {
		return nil, ErrNotARepo
	}
	msg := strings.TrimSpace(message)
	if msg == "" {
		return nil, errors.New("commit message must not be empty")
	}
	authorName = strings.TrimSpace(authorName)
	if authorName == "" {
		authorName = "mvweb"
	}
	authorEmail = strings.TrimSpace(authorEmail)
	if authorEmail == "" {
		authorEmail = "mvweb@local"
	}

	if len(paths) > 0 {
		cleanPaths := make([]string, 0, len(paths))
		for _, p := range paths {
			if _, err := projects.SafeJoin(dir, p); err != nil {
				return nil, err
			}
			cleanPaths = append(cleanPaths, filepath.ToSlash(filepath.Clean(p)))
		}
		args := append([]string{"add", "--"}, cleanPaths...)
		if _, stderr, err := runGit(ctx, dir, 30*time.Second, nil, args...); err != nil {
			return nil, fmt.Errorf("git add failed: %s (%w)", strings.TrimSpace(stderr), err)
		}
	} else {
		if _, stderr, err := runGit(ctx, dir, 30*time.Second, nil, "add", "-A"); err != nil {
			return nil, fmt.Errorf("git add -A failed: %s (%w)", strings.TrimSpace(stderr), err)
		}
	}

	env := []string{
		"GIT_AUTHOR_NAME=" + authorName,
		"GIT_AUTHOR_EMAIL=" + authorEmail,
		"GIT_COMMITTER_NAME=" + authorName,
		"GIT_COMMITTER_EMAIL=" + authorEmail,
	}
	stdout, stderr, err := runGit(ctx, dir, 30*time.Second, env,
		"-c", "user.name="+authorName,
		"-c", "user.email="+authorEmail,
		"commit", "-m", msg,
	)
	if err != nil {
		combined := strings.TrimSpace(stdout + "\n" + stderr)
		return nil, fmt.Errorf("git commit failed: %s", combined)
	}

	hashOut, _, _ := runGit(ctx, dir, 10*time.Second, nil, "rev-parse", "--short", "HEAD")
	return &CommitResult{
		Hash:    strings.TrimSpace(hashOut),
		Output:  strings.TrimSpace(stdout),
		Message: msg,
	}, nil
}

// Pull runs `git pull` in dir.
func Pull(ctx context.Context, dir string) (*ActionResult, error) {
	if !IsRepo(ctx, dir) {
		return nil, ErrNotARepo
	}
	stdout, stderr, err := runGit(ctx, dir, 60*time.Second, nil, "pull")
	combined := strings.TrimSpace(stdout + "\n" + stderr)
	if err != nil {
		return &ActionResult{Output: combined}, fmt.Errorf("git pull failed: %s", combined)
	}
	return &ActionResult{Output: combined}, nil
}

// Push runs `git push` in dir.
func Push(ctx context.Context, dir string) (*ActionResult, error) {
	if !IsRepo(ctx, dir) {
		return nil, ErrNotARepo
	}
	stdout, stderr, err := runGit(ctx, dir, 60*time.Second, nil, "push")
	combined := strings.TrimSpace(stdout + "\n" + stderr)
	if err != nil {
		return &ActionResult{Output: combined}, fmt.Errorf("git push failed: %s", combined)
	}
	return &ActionResult{Output: combined}, nil
}

func runGit(ctx context.Context, dir string, timeout time.Duration, extraEnv []string, args ...string) (string, string, error) {
	cctx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()

	cmd := exec.CommandContext(cctx, "git", args...)
	cmd.Dir = dir
	if len(extraEnv) > 0 {
		cmd.Env = append(os.Environ(), extraEnv...)
	}
	var stdout, stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr
	err := cmd.Run()
	return stdout.String(), stderr.String(), err
}

func parseBranchHeader(header string, status *RepoStatus) {
	// Examples:
	// "main...origin/main [ahead 1, behind 2]"
	// "No commits yet on main"
	// "HEAD (no branch)"
	if strings.HasPrefix(header, "No commits yet on ") {
		status.Branch = strings.TrimPrefix(header, "No commits yet on ")
		return
	}
	branchPart := header
	if idx := strings.Index(header, " ["); idx != -1 {
		bracket := strings.TrimSuffix(header[idx+2:], "]")
		branchPart = header[:idx]
		for _, tok := range strings.Split(bracket, ",") {
			tok = strings.TrimSpace(tok)
			if strings.HasPrefix(tok, "ahead ") {
				status.Ahead, _ = strconv.Atoi(strings.TrimPrefix(tok, "ahead "))
			} else if strings.HasPrefix(tok, "behind ") {
				status.Behind, _ = strconv.Atoi(strings.TrimPrefix(tok, "behind "))
			}
		}
	}
	if b, _, ok := strings.Cut(branchPart, "..."); ok {
		status.Branch = b
	} else {
		status.Branch = branchPart
	}
}

func unquoteGitPath(p string) string {
	p = strings.TrimSpace(p)
	if len(p) >= 2 && p[0] == '"' && p[len(p)-1] == '"' {
		if u, err := strconv.Unquote(p); err == nil {
			return u
		}
	}
	return p
}

func combineDiffs(staged, unstaged string) string {
	s := strings.TrimRight(staged, "\r\n")
	u := strings.TrimRight(unstaged, "\r\n")
	switch {
	case s != "" && u != "":
		return s + "\n" + u + "\n"
	case s != "":
		return s + "\n"
	case u != "":
		return u + "\n"
	default:
		return ""
	}
}

func buildUntrackedPreview(relPath string, content []byte) string {
	var b strings.Builder
	b.WriteString("diff --git a/" + relPath + " b/" + relPath + "\n")
	b.WriteString("new file mode 100644\n")
	b.WriteString("--- /dev/null\n")
	b.WriteString("+++ b/" + relPath + "\n")
	if bytes.IndexByte(content, 0) != -1 {
		b.WriteString("Binary file\n")
		return b.String()
	}
	lines := strings.Split(string(content), "\n")
	for i, ln := range lines {
		if i == len(lines)-1 && ln == "" {
			continue
		}
		b.WriteString("+" + strings.TrimRight(ln, "\r") + "\n")
	}
	return b.String()
}
