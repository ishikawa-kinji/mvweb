package collab

import (
	"context"
	"fmt"
	"sort"
	"strings"
	"sync"
	"time"

	"mvweb/internal/gitops"
	"mvweb/internal/projects"
)

// AutoCommitStatus describes the current auto-commit configuration and pending state for a project.
type AutoCommitStatus struct {
	Enabled         bool     `json:"enabled"`
	IntervalMinutes int      `json:"intervalMinutes"`
	Pending         bool     `json:"pending"`
	PendingFiles    []string `json:"pendingFiles"`
	NextCommitAt    string   `json:"nextCommitAt,omitempty"`
}

type pendingCommit struct {
	timer        *time.Timer
	authorName   string
	authorEmail  string
	files        map[string]bool
	nextCommitAt time.Time
}

// AutoCommitter schedules debounced Git auto-commits per project based on mvweb.json settings.
type AutoCommitter struct {
	projects      *projects.Manager
	onCommitted   func(projectID string, res *gitops.CommitResult, files []string)
	minDelay      time.Duration
	overrideDelay time.Duration

	mu      sync.Mutex
	pending map[string]*pendingCommit
	closed  bool
}

// NewAutoCommitter creates an AutoCommitter with safe minimum debounce defaults.
func NewAutoCommitter(
	projMgr *projects.Manager,
	onCommitted func(projectID string, res *gitops.CommitResult, files []string),
) *AutoCommitter {
	return &AutoCommitter{
		projects:    projMgr,
		onCommitted: onCommitted,
		minDelay:    5 * time.Second,
		pending:     map[string]*pendingCommit{},
	}
}

// SetTestDelay overrides the debounce delay (intended for unit tests).
func (a *AutoCommitter) SetTestDelay(d time.Duration) {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.overrideDelay = d
}

// MarkDirty records a file change for projectID and resets its debounced auto-commit timer
// if mvweb.json enables git.autoCommit.
func (a *AutoCommitter) MarkDirty(projectID, authorName, authorEmail, relPath string) {
	info, _, err := a.projects.GetProject(projectID)
	if err != nil {
		return
	}
	if !info.Meta.Git.AutoCommit {
		a.Cancel(projectID)
		return
	}

	delay := time.Duration(info.Meta.Git.AutoCommitIntervalMinutes) * time.Minute
	if delay < a.minDelay {
		delay = a.minDelay
	}

	a.mu.Lock()
	defer a.mu.Unlock()
	if a.closed {
		return
	}
	if a.overrideDelay > 0 {
		delay = a.overrideDelay
	}

	entry, ok := a.pending[projectID]
	if !ok {
		entry = &pendingCommit{
			files: map[string]bool{},
		}
		a.pending[projectID] = entry
	}
	if strings.TrimSpace(authorName) != "" {
		entry.authorName = strings.TrimSpace(authorName)
	}
	if strings.TrimSpace(authorEmail) != "" {
		entry.authorEmail = strings.TrimSpace(authorEmail)
	}
	if strings.TrimSpace(relPath) != "" {
		entry.files[strings.TrimPrefix(strings.ReplaceAll(relPath, `\`, "/"), "/")] = true
	}
	entry.nextCommitAt = time.Now().UTC().Add(delay)

	if entry.timer != nil {
		entry.timer.Stop()
	}
	entry.timer = time.AfterFunc(delay, func() {
		ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
		defer cancel()
		_, _ = a.FlushNow(ctx, projectID)
	})
}

// Cancel stops any pending auto-commit timer for projectID (e.g. after manual commit/rollback).
func (a *AutoCommitter) Cancel(projectID string) {
	a.mu.Lock()
	defer a.mu.Unlock()
	if entry, ok := a.pending[projectID]; ok {
		if entry.timer != nil {
			entry.timer.Stop()
		}
		delete(a.pending, projectID)
	}
}

// Status returns auto-commit configuration and pending state for projectID.
func (a *AutoCommitter) Status(projectID string) AutoCommitStatus {
	st := AutoCommitStatus{
		IntervalMinutes: 5,
		PendingFiles:    []string{},
	}
	if info, _, err := a.projects.GetProject(projectID); err == nil {
		st.Enabled = info.Meta.Git.AutoCommit
		if info.Meta.Git.AutoCommitIntervalMinutes > 0 {
			st.IntervalMinutes = info.Meta.Git.AutoCommitIntervalMinutes
		}
	}

	a.mu.Lock()
	defer a.mu.Unlock()
	if entry, ok := a.pending[projectID]; ok {
		st.Pending = true
		for f := range entry.files {
			st.PendingFiles = append(st.PendingFiles, f)
		}
		sort.Strings(st.PendingFiles)
		st.NextCommitAt = entry.nextCommitAt.Format(time.RFC3339)
	}
	return st
}

// FlushNow immediately commits pending changes for projectID when auto-commit is enabled.
func (a *AutoCommitter) FlushNow(ctx context.Context, projectID string) (*gitops.CommitResult, error) {
	a.mu.Lock()
	entry, hasPending := a.pending[projectID]
	if hasPending {
		if entry.timer != nil {
			entry.timer.Stop()
		}
		delete(a.pending, projectID)
	}
	a.mu.Unlock()

	info, root, err := a.projects.GetProject(projectID)
	if err != nil {
		return nil, err
	}
	if !info.Meta.Git.AutoCommit {
		return nil, nil
	}
	st, err := gitops.Status(ctx, root)
	if err != nil || !st.IsGitRepo || st.Clean {
		return nil, err
	}

	files := []string{}
	authorName := "mvweb Auto-Commit"
	authorEmail := "autocommit@mvweb.local"
	if hasPending {
		for f := range entry.files {
			files = append(files, f)
		}
		sort.Strings(files)
		if entry.authorName != "" {
			authorName = entry.authorName
		}
		if entry.authorEmail != "" {
			authorEmail = entry.authorEmail
		}
	}

	var msg string
	switch len(files) {
	case 0:
		msg = "Auto-commit: project changes"
	case 1:
		msg = fmt.Sprintf("Auto-commit: %s", files[0])
	case 2:
		msg = fmt.Sprintf("Auto-commit: %s, %s", files[0], files[1])
	default:
		msg = fmt.Sprintf("Auto-commit: %s, %s (+%d more)", files[0], files[1], len(files)-2)
	}

	res, err := gitops.Commit(ctx, root, msg, authorName, authorEmail, nil)
	if err != nil {
		return nil, err
	}
	if a.onCommitted != nil {
		a.onCommitted(projectID, res, files)
	}
	return res, nil
}

// Close cancels all pending auto-commit timers without committing.
func (a *AutoCommitter) Close() {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.closed = true
	for id, entry := range a.pending {
		if entry.timer != nil {
			entry.timer.Stop()
		}
		delete(a.pending, id)
	}
}
