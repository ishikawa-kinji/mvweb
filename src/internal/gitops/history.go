package gitops

import (
	"context"
	"errors"
	"fmt"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"

	"mvweb/internal/projects"
)

const maxCommitDiffBytes = 256 * 1024

var (
	// ErrInvalidCommitHash is returned when a commit hash fails validation.
	ErrInvalidCommitHash = errors.New("invalid commit hash")
	// ErrNothingToRollback is returned when rollback produces no changes relative to HEAD.
	ErrNothingToRollback = errors.New("nothing to rollback")
)

var validCommitHash = regexp.MustCompile(`^[0-9a-fA-F]{4,40}$`)

// CommitInfo summarizes a Git commit entry for history listings.
type CommitInfo struct {
	Hash        string   `json:"hash"`
	ShortHash   string   `json:"shortHash"`
	AuthorName  string   `json:"authorName"`
	AuthorEmail string   `json:"authorEmail"`
	Date        string   `json:"date"`
	Subject     string   `json:"subject"`
	Files       []string `json:"files"`
}

// CommitDetail extends CommitInfo with the commit's unified patch diff.
type CommitDetail struct {
	CommitInfo
	Diff string `json:"diff"`
}

// ValidateCommitHash ensures hash is a safe hexadecimal Git SHA prefix.
func ValidateCommitHash(hash string) (string, error) {
	h := strings.TrimSpace(hash)
	if !validCommitHash.MatchString(h) {
		return "", ErrInvalidCommitHash
	}
	return h, nil
}

// Log returns recent commits for dir (optionally filtered to relPath).
func Log(ctx context.Context, dir string, limit int, relPath string) ([]CommitInfo, error) {
	if !IsRepo(ctx, dir) {
		return []CommitInfo{}, ErrNotARepo
	}
	if limit <= 0 {
		limit = 30
	}
	if limit > 200 {
		limit = 200
	}

	args := []string{
		"log",
		"-n", strconv.Itoa(limit),
		"--date=iso-strict",
		"--name-only",
		"--format=---MVWEB-COMMIT---%n%H%x1f%h%x1f%an%x1f%ae%x1f%aI%x1f%s",
	}
	if strings.TrimSpace(relPath) != "" {
		if _, err := projects.SafeJoin(dir, relPath); err != nil {
			return nil, err
		}
		cleanRel := filepath.ToSlash(filepath.Clean(relPath))
		args = append(args, "--", cleanRel)
	}

	out, stderr, err := runGit(ctx, dir, 30*time.Second, nil, args...)
	if err != nil {
		// Fresh repo with no commits yet
		if strings.Contains(stderr, "does not have any commits yet") {
			return []CommitInfo{}, nil
		}
		return nil, fmt.Errorf("git log failed: %s (%w)", strings.TrimSpace(stderr), err)
	}

	commits := []CommitInfo{}
	chunks := strings.Split(out, "---MVWEB-COMMIT---")
	for _, chunk := range chunks {
		chunk = strings.TrimSpace(chunk)
		if chunk == "" {
			continue
		}
		lines := strings.Split(chunk, "\n")
		header := strings.TrimRight(lines[0], "\r")
		parts := strings.Split(header, "\x1f")
		if len(parts) < 6 {
			continue
		}
		seen := map[string]bool{}
		files := []string{}
		for _, rawFile := range lines[1:] {
			f := unquoteGitPath(strings.TrimRight(rawFile, "\r"))
			if f == "" || seen[f] {
				continue
			}
			seen[f] = true
			files = append(files, f)
		}
		commits = append(commits, CommitInfo{
			Hash:        parts[0],
			ShortHash:   parts[1],
			AuthorName:  parts[2],
			AuthorEmail: parts[3],
			Date:        parts[4],
			Subject:     parts[5],
			Files:       files,
		})
	}
	return commits, nil
}

// ShowCommit returns metadata and unified patch diff for a single commit hash.
func ShowCommit(ctx context.Context, dir, hash string) (*CommitDetail, error) {
	if !IsRepo(ctx, dir) {
		return nil, ErrNotARepo
	}
	cleanHash, err := ValidateCommitHash(hash)
	if err != nil {
		return nil, err
	}

	out, stderr, err := runGit(ctx, dir, 30*time.Second, nil,
		"show", "--no-color", "--name-only", "--format=%H%x1f%h%x1f%an%x1f%ae%x1f%aI%x1f%s", cleanHash,
	)
	if err != nil {
		return nil, fmt.Errorf("git show failed: %s (%w)", strings.TrimSpace(stderr), err)
	}
	lines := strings.Split(out, "\n")
	if len(lines) == 0 {
		return nil, fmt.Errorf("empty git show output for %s", cleanHash)
	}
	parts := strings.Split(strings.TrimRight(lines[0], "\r"), "\x1f")
	if len(parts) < 6 {
		return nil, fmt.Errorf("unexpected git show header for %s", cleanHash)
	}
	seen := map[string]bool{}
	files := []string{}
	for _, rawFile := range lines[1:] {
		f := unquoteGitPath(strings.TrimRight(rawFile, "\r"))
		if f == "" || seen[f] {
			continue
		}
		seen[f] = true
		files = append(files, f)
	}

	diffOut, _, err := runGit(ctx, dir, 30*time.Second, nil,
		"show", "--no-color", "--stat", "--patch", "--format=", cleanHash,
	)
	if err != nil {
		diffOut = ""
	}
	if len(diffOut) > maxCommitDiffBytes {
		diffOut = diffOut[:maxCommitDiffBytes] + "\n... [diff truncated at 256 KiB]\n"
	}

	return &CommitDetail{
		CommitInfo: CommitInfo{
			Hash:        parts[0],
			ShortHash:   parts[1],
			AuthorName:  parts[2],
			AuthorEmail: parts[3],
			Date:        parts[4],
			Subject:     parts[5],
			Files:       files,
		},
		Diff: diffOut,
	}, nil
}

// RollbackFile restores relPath to its state at commit hash and creates a new commit (non-destructive).
func RollbackFile(ctx context.Context, dir, hash, relPath, authorName, authorEmail string) (*CommitResult, error) {
	if !IsRepo(ctx, dir) {
		return nil, ErrNotARepo
	}
	cleanHash, err := ValidateCommitHash(hash)
	if err != nil {
		return nil, err
	}
	if strings.TrimSpace(relPath) == "" {
		return nil, errors.New("file path must not be empty")
	}
	if _, err := projects.SafeJoin(dir, relPath); err != nil {
		return nil, err
	}
	cleanRel := filepath.ToSlash(filepath.Clean(relPath))
	if cleanRel == ".git" || strings.HasPrefix(cleanRel, ".git/") {
		return nil, projects.ErrPathTraversal
	}

	shortOut, stderr, err := runGit(ctx, dir, 15*time.Second, nil, "rev-parse", "--short", cleanHash+"^{commit}")
	if err != nil {
		return nil, fmt.Errorf("commit not found: %s (%w)", strings.TrimSpace(stderr), err)
	}
	shortHash := strings.TrimSpace(shortOut)

	// Check if file existed at the target commit.
	_, _, catErr := runGit(ctx, dir, 15*time.Second, nil, "cat-file", "-e", cleanHash+":"+cleanRel)
	if catErr == nil {
		if _, coErrStr, coErr := runGit(ctx, dir, 30*time.Second, nil, "checkout", cleanHash, "--", cleanRel); coErr != nil {
			return nil, fmt.Errorf("git checkout failed: %s (%w)", strings.TrimSpace(coErrStr), coErr)
		}
	} else {
		if _, rmErrStr, rmErr := runGit(ctx, dir, 30*time.Second, nil, "rm", "-f", "--ignore-unmatch", "--", cleanRel); rmErr != nil {
			return nil, fmt.Errorf("git rm failed: %s (%w)", strings.TrimSpace(rmErrStr), rmErr)
		}
	}

	st, err := Status(ctx, dir)
	if err != nil {
		return nil, err
	}
	changed := false
	for _, f := range st.Files {
		if f.Path == cleanRel {
			changed = true
			break
		}
	}
	if !changed {
		return nil, ErrNothingToRollback
	}

	msg := fmt.Sprintf("Rollback %s to %s", cleanRel, shortHash)
	if catErr == nil {
		return Commit(ctx, dir, msg, authorName, authorEmail, []string{cleanRel})
	}
	// File deletion is already staged by `git rm -f`; commit directly without re-running `git add`.
	authorName = strings.TrimSpace(authorName)
	if authorName == "" {
		authorName = "mvweb"
	}
	authorEmail = strings.TrimSpace(authorEmail)
	if authorEmail == "" {
		authorEmail = "mvweb@local"
	}
	env := []string{
		"GIT_AUTHOR_NAME=" + authorName,
		"GIT_AUTHOR_EMAIL=" + authorEmail,
		"GIT_COMMITTER_NAME=" + authorName,
		"GIT_COMMITTER_EMAIL=" + authorEmail,
	}
	stdout, cStderr, err := runGit(ctx, dir, 30*time.Second, env,
		"-c", "user.name="+authorName,
		"-c", "user.email="+authorEmail,
		"commit", "-m", msg,
	)
	if err != nil {
		return nil, fmt.Errorf("git commit failed: %s", strings.TrimSpace(stdout+"\n"+cStderr))
	}
	newHash, _, _ := runGit(ctx, dir, 10*time.Second, nil, "rev-parse", "--short", "HEAD")
	return &CommitResult{
		Hash:    strings.TrimSpace(newHash),
		Output:  strings.TrimSpace(stdout),
		Message: msg,
	}, nil
}

// RollbackProject restores the tracked project tree to commit hash and creates a new commit on HEAD.
func RollbackProject(ctx context.Context, dir, hash, authorName, authorEmail string) (*CommitResult, error) {
	if !IsRepo(ctx, dir) {
		return nil, ErrNotARepo
	}
	cleanHash, err := ValidateCommitHash(hash)
	if err != nil {
		return nil, err
	}
	shortOut, stderr, err := runGit(ctx, dir, 15*time.Second, nil, "rev-parse", "--short", cleanHash+"^{commit}")
	if err != nil {
		return nil, fmt.Errorf("commit not found: %s (%w)", strings.TrimSpace(stderr), err)
	}
	shortHash := strings.TrimSpace(shortOut)

	if _, rtErrStr, rtErr := runGit(ctx, dir, 60*time.Second, nil, "read-tree", "--reset", "-u", cleanHash); rtErr != nil {
		return nil, fmt.Errorf("git read-tree failed: %s (%w)", strings.TrimSpace(rtErrStr), rtErr)
	}

	// Check if index differs from HEAD.
	if _, _, diffErr := runGit(ctx, dir, 15*time.Second, nil, "diff", "--cached", "--quiet"); diffErr == nil {
		return nil, ErrNothingToRollback
	}

	authorName = strings.TrimSpace(authorName)
	if authorName == "" {
		authorName = "mvweb"
	}
	authorEmail = strings.TrimSpace(authorEmail)
	if authorEmail == "" {
		authorEmail = "mvweb@local"
	}
	msg := fmt.Sprintf("Rollback project to %s", shortHash)
	env := []string{
		"GIT_AUTHOR_NAME=" + authorName,
		"GIT_AUTHOR_EMAIL=" + authorEmail,
		"GIT_COMMITTER_NAME=" + authorName,
		"GIT_COMMITTER_EMAIL=" + authorEmail,
	}
	stdout, cStderr, err := runGit(ctx, dir, 30*time.Second, env,
		"-c", "user.name="+authorName,
		"-c", "user.email="+authorEmail,
		"commit", "-m", msg,
	)
	if err != nil {
		return nil, fmt.Errorf("git commit failed: %s", strings.TrimSpace(stdout+"\n"+cStderr))
	}
	newHash, _, _ := runGit(ctx, dir, 10*time.Second, nil, "rev-parse", "--short", "HEAD")
	return &CommitResult{
		Hash:    strings.TrimSpace(newHash),
		Output:  strings.TrimSpace(stdout),
		Message: msg,
	}, nil
}
